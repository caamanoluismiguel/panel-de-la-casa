/** Compila con el JDK la lógica del reloj que no depende de Android y corre su prueba; revisa que siga sin depender. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');

const RAIZ = path.join(__dirname, '..'), JAVA = path.join(RAIZ, 'reloj/src/casa/reloj');
const PURAS = ['Guardado', 'Cola', 'Vistos', 'Bandeja', 'Entrega', 'Envio', 'Marcas', 'Gente'].map(x => path.join(JAVA, x + '.java'));
const casas = [process.env.JAVA_HOME, '/opt/homebrew/opt/openjdk@21'].filter(Boolean).map(x => path.join(x, 'bin'));
const bin = casas.find(x => fs.existsSync(path.join(x, 'javac')));
const usar = x => bin ? path.join(bin, x) : x;
const hayJava = spawnSync(usar('javac'), ['-version']).status === 0;
const leer = x => fs.readFileSync(path.join(JAVA, x + '.java'), 'utf8');

test('cola, memoria de ids, entrega y respuestas del reloj (Java)', { skip: hayJava ? false : 'no hay JDK' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reloj-'));
  try {
    const c = spawnSync(usar('javac'), ['-encoding', 'UTF-8', '-d', dir, ...PURAS,
      path.join(__dirname, 'java/casa/reloj/RelojPrueba.java')], { encoding: 'utf8' });
    assert.equal(c.status, 0, c.stderr);
    const r = spawnSync(usar('java'), ['-cp', dir, 'casa.reloj.RelojPrueba'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('la lógica del reloj no usa Android', () => {
  for (const f of PURAS) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /import (android|org\.json)/, f);
});

test('ninguna letra del reloj baja de 14sp', () => {
  const tam = [...leer('Aviso').matchAll(/(?:texto\([^\n]*?, |setTextSize\()(\d+)(?=[,)])/g)].map(m => Number(m[1]));
  assert.ok(tam.length > 15, 'encontró ' + tam.length);
  assert.ok(Math.min(...tam) >= 14, String(tam));
});

test('la app de verdad se firma con la misma llave de siempre', () => {
  const s = fs.readFileSync(path.join(RAIZ, 'reloj/construir.sh'), 'utf8');
  assert.match(s, /^KS=\.\.\/android\/panel\.keystore; CLAVEKS=\$\(cat \.\.\/android\/\.clave-keystore\)$/m);
  assert.match(s, /sign --ks "\$KS" --ks-pass "pass:\$CLAVEKS" --out "\$SALIDA"/);
});

test('contrato con el script: el reloj se identifica como nuevo y sus ids sirven para tareas y mensajes', () => {
  const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(leer('reloj/src/casa/reloj/Google.java'), /"\?v=2&a="/, 'sin v=2 el script borra al entregar y esconde las tareas de otros días');
  const cola = leer('reloj/src/casa/reloj/Cola.java'), gs = leer('google/Codigo.gs');
  const re = n => new RegExp(gs.match(new RegExp('const ' + n + ' = /(.+)/;'))[1]);
  const m = cola.match(/new byte\[(\d+)\][\s\S]*?new StringBuilder\("(\w*)"\)[\s\S]*?"%02x"/);
  assert.ok(m, 'cambió la forma de armar los ids');
  const id = m[2] + 'a0'.repeat(Number(m[1]));
  assert.match(id, re('ID_TABLETA_')); assert.match(id, re('ID_CHARLA_'));
});
