/** El bloqueo para niños: la página del PIN y la orden de borrarlo desde Google. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { panel } = require('./pantalla.js'), { casa } = require('./arnes.js');
const HOY = '2026-12-22T10:00';

function con(pin, o) {
  const e = { pin: pin, salio: 0, marca: '', probados: 0 };
  const puente = {
    candado: () => JSON.stringify({ hay: !!e.pin, espera: e.espera || 0 }),
    candadoProbar: x => { e.probados++; return e.espera ? 'espera' : x === e.pin ? 'ok' : 'mal'; },
    candadoPoner: (n, a, m) => { if (e.pin && a !== e.pin) return 'mal'; e.pin = n; e.marca = m; return 'ok'; },
    candadoQuitar: x => { if (x !== e.pin) return 'mal'; e.pin = ''; return 'ok'; },
    candadoSalir: x => { if (x !== e.pin) return 'mal'; e.salio++; return 'ok'; },
    candadoMarca: m => { if (!e.pin || m === e.marca) return false; e.pin = ''; return true; },
    paginaInstalar: () => { e.pagina = 1; },
  };
  const p = panel(HOY, Object.assign({ puente: puente }, o));
  p.e = e; p.teclea = s => s.split('').forEach(n => p.hacer('pin:' + n)); p.ve = () => p.$('otrasc').innerHTML;
  return p;
}

test('sin PIN avisa, y crearlo pide escribirlo dos veces', () => {
  const p = con('', { datos: { pinBorrado: '77' } });
  assert.match(p.$('franjatxt').innerHTML, /Falta crear el PIN/);
  p.hacer('go:candado'); p.teclea('4821'); assert.match(p.ve(), /otra vez/); p.teclea('4822'); assert.match(p.ve(), /No coinciden/); assert.equal(p.e.pin, '');
  p.teclea('4821'); p.teclea('4821'); assert.equal(p.e.pin, '4821'); assert.equal(p.e.marca, '77');
  assert.doesNotMatch(p.js('FRANJA'), /PIN/); assert.match(p.ve(), /Prendido/);
});
test('con el PIN bueno se sale; con uno malo no', () => {
  const p = con('4821'); p.hacer('go:candado');
  p.teclea('111'); assert.equal(p.e.probados, 0); p.hacer('pinborra'); p.teclea('11'); assert.match(p.ve(), /no es el PIN/); assert.doesNotMatch(p.ve(), /pinsalir/);
  p.hacer('pinsalir'); assert.equal(p.e.salio, 0);
  p.teclea('4821'); assert.match(p.ve(), /pinsalir/); p.hacer('pinsalir'); assert.equal(p.e.salio, 1);
  p.hacer('go:candado'); assert.doesNotMatch(p.ve(), /pinsalir/);
});
test('el menú abierto se cierra solo a los 30 segundos', () => {
  const p = con('4821'); p.hacer('go:candado'); p.teclea('4821'); p.corre(32);
  assert.doesNotMatch(p.ve(), /pinsalir/); p.hacer('go:candado'); assert.match(p.ve(), /Escribe el PIN/);
});
test('demasiados intentos dice cuánto esperar', () => {
  const p = con('4821'); p.e.espera = 290; p.hacer('go:candado'); p.teclea('4821'); assert.match(p.ve(), /Espera 5 min/);
});
test('cambiar y quitar el PIN', () => {
  const p = con('4821'); p.hacer('go:candado'); p.teclea('4821'); p.hacer('pincambiar'); p.teclea('2222'); p.teclea('2222'); assert.equal(p.e.pin, '2222');
  p.hacer('go:candado'); p.teclea('2222'); p.hacer('pinquitar'); assert.equal(p.e.pin, '');
  assert.doesNotMatch(p.js('FRANJA'), /PIN/, 'si lo quitó a propósito no insiste'); assert.match(p.ve(), /Apagado/);
});
test('con el bloqueo prendido no se abre el navegador para descargar', () => {
  const p = con('4821'); p.hacer('pagina'); assert.ok(!p.e.pagina); const q = con(''); q.hacer('pagina'); assert.equal(q.e.pagina, 1);
});
test('la orden de Google borra el PIN olvidado una sola vez', () => {
  const p = con('4821'); p.js('ponerDatos({actualizado:new Date().toISOString(),tareas:[],pinBorrado:"99"})');
  assert.equal(p.e.pin, ''); assert.match(p.aviso(), /Se borró el PIN/);
  p.hacer('go:candado'); p.teclea('3333'); p.teclea('3333'); p.js('ponerDatos({actualizado:new Date().toISOString(),tareas:[],mensajes:[],pinBorrado:"99"})'); assert.equal(p.e.pin, '3333');
});
test('una app sin bloqueo no muestra nada de esto', () => {
  const p = panel(HOY); assert.doesNotMatch(p.pagina('ajustes'), /Bloqueo/); assert.doesNotMatch(p.js('FRANJA'), /PIN/);
});
test('el script manda la orden solo a la tablet', () => {
  const ANA = 'a'.repeat(64), c = casa({ CLAVES: JSON.stringify({ [ANA]: 'Ana' }) }, { ahora: HOY });
  assert.equal(c.pide('datos').pinBorrado, ''); c.correr('quitarPinPanel()');
  assert.match(c.pide('datos').pinBorrado, /^\d{13}$/);
});
test('la app: el servicio solo corre con PIN y el instalador es lo único permitido', () => {
  const dir = path.join(__dirname, '../android'), lee = f => fs.readFileSync(path.join(dir, f), 'utf8');
  assert.match(lee('AndroidManifest.xml'), /SYSTEM_ALERT_WINDOW[\s\S]*\.Guardia" android:exported="false"/);
  assert.match(lee('src/casa/panel/MainActivity.java'), /paginaInstalar\(\) \{\s*if \(Guardia\.bloqueado/);
});
