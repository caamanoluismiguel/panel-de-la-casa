/** La app nueva, por trozos, desde la carpeta de Drive. */
const { casa } = require('./arnes.js');
const crypto = require('node:crypto');
const test = require('node:test'), assert = require('node:assert/strict');

const CARPETA = 'Panel de la casa (app)', TROZO = 393216, ANA = 'a'.repeat(64);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
/** o: {tam, version: cambios a version.json, red: 'trozos' (Drive da el pedazo) o nada (hay que cargar el archivo)} */
function nueva(o) {
  o = Object.assign({ tam: 2 * TROZO + 1234 }, o);
  const c = casa({ CLAVES: JSON.stringify({ [ANA]: 'Ana' }) }, { ahora: '2026-12-22T10:00' });
  c.pone = (codigo, tam, cambios) => {
    c.apk = crypto.randomBytes(tam);
    const f = c.subir(CARPETA, 'panel.apk', c.apk);
    c.subir(CARPETA, 'version.json', JSON.stringify(Object.assign({ codigo: codigo, nombre: 'v' + codigo, tam: tam, sha256: sha(c.apk) }, cambios)));
    return f;
  };
  c.archivo = c.pone(7, o.tam, o.version);
  c.bajados = 0;
  if (o.red) c.red = (url, op) => {
    const m = op.headers.Range.match(/^bytes=(\d+)-(\d+)$/), b = c.apk.subarray(+m[1], +m[2] + 1);
    assert.ok(url.includes(c.archivo.getId())); assert.ok(op.headers.Authorization);
    c.bajados += b.length;
    return { getResponseCode: () => 206, getContent: () => Array.from(new Int8Array(b)) };
  };
  return c;
}
const baja = c => {
  const v = c.pide('version'), partes = [];
  for (let n = 0; n < v.partes; n++) { const r = c.pide('app_parte', { codigo: v.codigo, n: n }); assert.equal(r.n, n); partes.push(Buffer.from(r.datos, 'base64')); }
  return Buffer.concat(partes);
};

for (const red of ['trozos', '']) for (const tam of [2 * TROZO + 1234, 2 * TROZO, 1]) {
  test('los trozos arman el archivo exacto (' + tam + ' bytes, ' + (red ? 'pedidos a Drive' : 'cortando el archivo') + ')', () => {
    const c = nueva({ red: red, tam: tam }), v = c.pide('version');
    assert.deepEqual(v, { codigo: 7, nombre: 'v7', tam: tam, sha256: sha(c.apk), partes: Math.ceil(tam / TROZO), trozo: TROZO });
    const b = baja(c);
    assert.equal(b.length, v.tam); assert.equal(sha(b), v.sha256);
    if (red) assert.equal(c.bajados, tam, 'solo se baja lo que se entrega');
  });
}

test('solo con la clave de la tablet', () => {
  const c = nueva();
  for (const a of ['version', 'app_parte']) assert.deepEqual(c.pide(a, { codigo: 7, n: 0 }, ANA), { error: 'clave' });
  c.props.CLAVES = JSON.stringify({ [ANA]: 'Panel' });
  assert.deepEqual(c.pide('version', {}, ANA), { error: 'clave' }, 'ni un reloj de alguien que se llame Panel');
});

test('parámetros raros', () => {
  const c = nueva();
  for (const b of [{}, { codigo: 7 }, { codigo: 7, n: -1 }, { codigo: 7, n: '1.5' }, { codigo: 7, n: 3 }, { codigo: 7, n: '99999' }, { codigo: 'x', n: 0 }, { codigo: '7e0', n: 0 }])
    assert.deepEqual(c.pide('app_parte', b), { ok: false, motivo: 'datos' }, JSON.stringify(b));
  assert.deepEqual(c.pide('app_parte', { codigo: 6, n: 0 }), { ok: false, motivo: 'cambio' });
});

test('suben otra versión a mitad de la descarga: "cambio", y después la nueva sale completa', () => {
  const c = nueva();
  assert.ok(c.pide('app_parte', { codigo: 7, n: 0 }).datos);
  c.ahora += 60000;
  c.archivo.papelera = true; c.archivo = c.pone(8, TROZO + 5);
  assert.deepEqual(c.pide('app_parte', { codigo: 7, n: 1 }), { ok: false, motivo: 'cambio' });
  assert.equal(c.pide('version').codigo, 8); assert.equal(sha(baja(c)), sha(c.apk));
});

test('reemplazan los dos archivos en el mismo sitio (Drive conserva el id): también es "cambio"', () => {
  const c = nueva();
  assert.ok(c.pide('app_parte', { codigo: 7, n: 0 }).datos);
  c.ahora += 60000;
  const viejos = Object.values(c.archivos), ids = viejos.map(f => f.getId());
  c.pone(8, 2 * TROZO + 1234);
  Object.keys(c.archivos).filter(id => !ids.includes(id)).forEach((id, i) => { const f = c.archivos[id]; delete c.archivos[id]; f.getId = () => ids[i]; c.archivos[ids[i]] = f; });
  assert.deepEqual(c.pide('app_parte', { codigo: 7, n: 1 }), { ok: false, motivo: 'cambio' });
  assert.equal(sha(baja(c)), sha(c.apk));
});

test('no hay versión: sin carpeta, a medio subir, version.json dañado o carpeta ajena', () => {
  const vacia = casa({}, {});
  assert.deepEqual(vacia.pide('version'), { codigo: 0 }); assert.deepEqual(vacia.carpetas, {}, 'consultar no crea nada');
  assert.deepEqual(vacia.pide('app_parte', { codigo: 1, n: 0 }), { ok: false, motivo: 'cambio' });
  for (const v of [{ tam: 5 }, { sha256: 'abc' }, { codigo: '7' }, { codigo: 0 }, { tam: 60 * 1024 * 1024 }, { sha256: undefined }])
    assert.deepEqual(nueva({ version: v }).pide('version'), { codigo: 0 }, JSON.stringify(v));
  const ajena = nueva(); ajena.carpetas['carpeta-' + CARPETA].k.dueno = 'extrano@example.com';
  assert.deepEqual(ajena.pide('version'), { codigo: 0 });
  const rota = nueva(); rota.ahora += 1000; rota.subir(CARPETA, 'version.json', '{"codigo": 8, ');
  assert.deepEqual(rota.pide('version'), { codigo: 0 });
});

test('revisarApp: crea la carpeta, compara el sha256, avisa si está compartida y no escribe claves', () => {
  const vacia = casa({}, {});
  assert.equal(vacia.correr('revisarApp()'), false); assert.ok(vacia.carpetas['carpeta-' + CARPETA]);
  const c = nueva();
  assert.equal(c.correr('revisarApp()'), true); assert.deepEqual(c.avisos, []); assert.match(c.registro.join(), /Bien: .*v7/);
  c.archivo.acceso = 'ANYONE_WITH_LINK';
  c.correr('revisarApp()'); assert.match(c.avisos.join(), /enlace/);
  const otra = nueva({ version: { sha256: '0'.repeat(64) } });
  assert.equal(otra.correr('revisarApp()'), false); assert.match(otra.avisos.join(), /NO es/);
  for (const x of [c, otra]) assert.ok(!/k{64}|a{64}/.test(x.registro.concat(x.avisos).join()));
});
