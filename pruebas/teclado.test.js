/** Compila con el JDK las clases que no usan nada de Android y corre sus pruebas; revisa que la app no llame a loadUrl por otro lado. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');

const RAIZ = path.join(__dirname, '..'), JAVA = path.join(RAIZ, 'android/src/casa/panel');
const casas = [process.env.JAVA_HOME, '/opt/homebrew/opt/openjdk@21'].filter(Boolean).map(x => path.join(x, 'bin'));
const bin = casas.find(x => fs.existsSync(path.join(x, 'javac')));
const usar = x => bin ? path.join(bin, x) : x;
const hayJava = spawnSync(usar('javac'), ['-version']).status === 0;

for (const [que, clase] of [['la cola que cuida el teclado', 'ColaPantalla'], ['la descarga de la versión nueva', 'Descarga'], ['el PIN para salir del panel', 'Pin']])
test(que + ' (Java)', { skip: hayJava ? false : 'no hay JDK' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cola-'));
  try {
    const c = spawnSync(usar('javac'), ['-encoding', 'UTF-8', '-d', dir, path.join(JAVA, clase + '.java'),
      path.join(__dirname, 'java/casa/panel/' + clase + 'Prueba.java')], { encoding: 'utf8' });
    assert.equal(c.status, 0, c.stderr);
    const r = spawnSync(usar('java'), ['-cp', dir, 'casa.panel.' + clase + 'Prueba'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('el oído de la tablet para el asistente (Java): lo busca, revisa la huella y no suelta la clave a otro', { skip: hayJava ? false : 'no hay JDK' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lazaro-')), ks = path.join(dir, 'p.p12');
  try {
    const k = spawnSync(usar('keytool'), ['-genkeypair', '-alias', 'l', '-keyalg', 'EC', '-groupname', 'secp256r1', '-dname', 'CN=prueba', '-storetype', 'PKCS12', '-keystore', ks, '-storepass', 'prueba'], { encoding: 'utf8' });
    assert.equal(k.status, 0, k.stderr + k.stdout);
    const c = spawnSync(usar('javac'), ['-encoding', 'UTF-8', '-d', dir, path.join(JAVA, 'Lazaro.java'), path.join(__dirname, 'java/casa/panel/LazaroPrueba.java')], { encoding: 'utf8' });
    assert.equal(c.status, 0, c.stderr);
    const r = spawnSync(usar('java'), ['-cp', dir, 'casa.panel.LazaroPrueba', ks], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('todo lo que va a la pantalla pasa por la cola', () => {
  const llamadas = fs.readFileSync(path.join(JAVA, 'MainActivity.java'), 'utf8').split('\n').filter(l => /loadUrl\(/.test(l) && !/^\s*(\/\/|\*)/.test(l));
  assert.equal(llamadas.length, 2, llamadas.join('\n'));   // la página, y la salida de la cola
});
