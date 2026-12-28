/** La página tiene que correr en el WebView de Android 4.0 (API 15): sintaxis ES5 y solo CSS que ese navegador conoce. */
const { HTML, panel } = require('./pantalla.js');
const test = require('node:test'), assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');

const JS = HTML.match(/<script>([\s\S]*)<\/script>/)[1], CSS = HTML.match(/<style>([\s\S]*)<\/style>/)[1].replace(/\/\*[\s\S]*?\*\//g, '');
const sinTexto = JS.replace(/\/\*[\s\S]*?\*\//g, '');

test('el código es ES5', () => {
  // el analizador que trae node (acorn), para no instalar nada
  const leer = js => spawnSync(process.execPath, ['--expose-internals', '-e',
    "require('internal/deps/acorn/acorn/dist/acorn').parse(require('fs').readFileSync(0,'utf8'),{ecmaVersion:5})"], { input: js, encoding: 'utf8' });
  assert.notEqual(leer('let a = 1').status, 0, 'la prueba sí detecta lo que no es ES5');
  for (const js of [JS, fs.readFileSync(path.join(__dirname, '../android/assets/lib/qrcode.js'), 'utf8')]) { const r = leer(js); assert.equal(r.status, 0, r.stderr); }
});

test('no usa funciones que Android 4.0 no tiene', () => {
  const no = /\.(bind|includes|find|findIndex|startsWith|endsWith|padStart|padEnd|repeat|closest|matches|remove|append|prepend|replaceWith|classList|dataset|assign|values|entries|from|flat|toLocale\w+)\b\(?|\b(Promise|fetch|Map|Set|Symbol|URLSearchParams|requestAnimationFrame|performance|MutationObserver|Intl)\b/g;
  assert.deepEqual(sinTexto.match(no), null);
});

test('no usa CSS que Android 4.0 no tiene, ni degradados', () => {
  const todo = CSS + (HTML.match(/style="[^"]*"/g) || []).join('\n') + (sinTexto.match(/style="[^"]*"/g) || []).join('\n');
  assert.deepEqual(todo.match(/display:\s*(inline-)?(flex|grid)|(^|[;{\s])(gap|inset|aspect-ratio|object-fit|backdrop-filter|filter|place-\w+|align-\w+|justify-\w+|flex\w*|grid\w*):|var\(|calc\(|clamp\(|min\(|max\(|\d(vw|vh|vmin|vmax|rem|ch)\b|position:\s*sticky|gradient|@supports|:(is|where|has|focus-visible)\b/g), null);
  // lo que en ese navegador solo existe con prefijo va también con prefijo
  for (const p of ['box-sizing', 'animation', 'transform', 'background-size', 'transition'])
    for (const regla of todo.match(/\{[^{}]*\}/g)) if (new RegExp('[;{]' + p + ':').test(regla) && !/^\{transform/.test(regla)) assert.ok(regla.includes('-webkit-' + p + ':'), regla);
});

test('cada botón hace algo que existe', () => {
  const p = panel('2026-12-22T10:00');
  const usados = new Set([...HTML.matchAll(/data-a="([a-z]+)/g)].map(x => x[1]).concat([...sinTexto.matchAll(/boton\("([a-z]+)/g)].map(x => x[1])));
  assert.ok(usados.size > 40);
  for (const a of usados) assert.equal(typeof p.g.AC[a], 'function', a);
  p.hacer('constructor'); p.hacer('noexiste:1');
});

test('lo que llega de afuera no se vuelve HTML', () => {
  const x = '<img src=x onerror=alert(1)>"', T = +new Date('2026-12-22T14:00Z');
  const p = panel('2026-12-22T10:00', { cuentas: [{ nombre: x, dias: 2 }], tareas: [{ id: 'a"b', texto: x, para: x }], datos: { api: 2, personas: [x, 'Leo'], ninos: [x + 'n'], alias: x,
    mensajes: [{ id: 'm"1', de: x, asunto: x, texto: x, fecha: x }], charla: [{ id: 'cccccccc', de: x, para: [x + 'n'], texto: x, t: T, rec: {}, ent: {} }],
    verso: { cita: x, tema: x, texto: x }, clima: { temp: x, desc: x, dias: [{ nombre: x, max: x, min: x, lluvia: x, desc: x }] }, trm: { valor: 1, cambio: 1 }, accion: { simbolo: x, precio: 1, pct: 1 }, cielo: { linea: x + ' 40 %', eventos: [{ t: T + 864e5, f: T + 9e7, corto: x, texto: x, dia: x }] },
    dibujos: { lista: [{ id: 'd1', titulo: x, nino: x, fecha: x }] }, fotos: [{ id: 'f1', titulo: x }], sugeridas: [{ id: 's"1', texto: x, para: x, razon: x }] } });
  p.contesta(p.pedidos.find(q => q.a === 'dispositivos'), true, { total: 1, hora: x, enCasa: [x], wifi: { nombre: x, clave: x }, lista: [{ ip: x, mac: x, nombre: x, marca: x, nuevo: true, desde: x }] });
  p.js('ASP.e={codigo:4,estado:"' + x.replace(/"/g, '\\"') + '",falla:"<img",bateria:"<img",m2:"<img",minutos:"<img",filtro:"<img",cepillo:"<img",potencia:1}');
  const todo = [];
  for (const pag of ['tareas', 'mensajes', 'fotos', 'casa', 'aspiradora', 'wifi', 'cielo', 'fechas', 'versiculo', 'ajustes', 'invitados']) todo.push(p.pagina(pag) + p.$('otracab').innerHTML);
  p.hacer('album:d'); todo.push(p.pagina('fotos'), p.pagina('mensaje', 'mm"1'), p.pagina('mensaje', 'ccccccccc'));
  p.hacer('escribir'); p.hacer('para:0'); p.hacer('ver:d0'); p.hacer('go:inicio');
  ['nav', 'lista', 'cverso', 'cclima', 'cifras', 'cifrasg', 'climag', 'vfoto', 'bmsg', 'escquien', 'escque', 'vertit', 'franjatxt', 'avisotxt', 'pie'].forEach(id => todo.push(p.$(id).innerHTML));
  todo.forEach(h => assert.doesNotMatch(h, /<img/));
});

test('un cambio que no cambia nada no vuelve a escribir la página', () => {
  const p = panel('2026-12-22T10:00', { tareas: [{ id: 'a', texto: 'pan', para: 'Ana' }] });
  p.hacer('go:tareas'); p.corre(2);
  let veces = 0; const el = p.$('otrasc'); let h = el.innerHTML; Object.defineProperty(el, 'innerHTML', { get: () => h, set: v => { h = v; veces++; } });
  p.corre(50);
  assert.equal(veces, 0);
});

test('el inicio muestra dólar, acción, próxima fecha y clima; lo que no llegó no sale, y nunca sale en 0', () => {
  const dias = [{ nombre: 'Hoy', max: 19, min: 8 }, { nombre: 'martes', max: 20, min: 9, lluvia: 0 }];
  const p = panel('2026-12-22T10:00', { cuentas: [{ nombre: 'Nochebuena', dias: 3 }], datos: { trm: { valor: 3912.4, cambio: -12 }, accion: { simbolo: 'ACME', precio: 9.5, pct: -1.2 }, clima: { temp: 16, desc: 'Sol', dias } } });
  assert.match(p.$('cifras').innerHTML, /\$3\.912.*Dólar baja \$12.*US\$9,50.*ACME −1,2 %.*3 días.*Nochebuena/);
  assert.match(p.$('cifrasg').innerHTML, /Dólar.*ACME.*En 3 días, <b class="a">Nochebuena/); assert.match(p.$('climag').innerHTML, /16°.*Sol.*Martes 20° \/ 9°/); assert.match(p.g.document.body.className, /concifras/);
  const n = panel('2026-12-22T10:00', { datos: { trm: null, accion: { simbolo: 'ACME', precio: null, pct: 0 }, clima: null } });
  assert.equal(n.$('cifras').innerHTML, ''); assert.doesNotMatch(n.g.document.body.className, /concifras/);
});
