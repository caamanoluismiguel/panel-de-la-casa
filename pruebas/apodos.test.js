/** APODOS: cambiar el nombre de alguien sin perder lo guardado, y reconocer el anterior en los correos. */
const { casa } = require('./arnes.js');
const test = require('node:test'), assert = require('node:assert/strict');
const ANA = 'a'.repeat(64);
const viejo = () => casa({ PERSONAS: 'Ana,Leo', NINOS: 'Sara Lucía,Tomás', APODOS: 'Ana=Anita, Sara Lucía = Sari', CLAVES: JSON.stringify({ [ANA]: 'Ana' }),
  DIBUJOS_CARPETAS: JSON.stringify({ 'Sara Lucía': 'carpeta1' }), LIBROS_DIBUJOS: JSON.stringify({ 'Sara Lucía 2026': { id: 'l1', n: 3 } }),
  DIBUJOS: JSON.stringify([{ id: 'd1', nino: 'Sara Lucía', titulo: 'Ana', fecha: '2026-12-01' }]), TAREAS: JSON.stringify([{ id: 'x1', texto: 'Llamar a Ana', para: 'Ana', de: 'Leo' }]),
  TOQUES: JSON.stringify({ Ana: [{ id: 'q1', de: 'Leo', texto: 'Hola', t: 1 }] }),
  CHARLA: JSON.stringify([{ id: 'mensaje-1', de: 'Sara Lucía', para: ['Ana', 'Leo'], texto: 'Hola', t: +new Date('2026-12-22T14:00Z'), rec: { Ana: 5 } }]) }, { ahora: '2026-12-22T10:00' });

test('aplicarApodos cambia el nombre en todo lo guardado y no toca los textos', () => {
  const c = viejo(); c.correr('aplicarApodos()');
  assert.equal(c.props.PERSONAS, 'Anita,Leo'); assert.equal(c.props.NINOS, 'Sari,Tomás');
  assert.deepEqual(c.leer('CLAVES'), { [ANA]: 'Anita' }); assert.deepEqual(c.leer('DIBUJOS_CARPETAS'), { Sari: 'carpeta1' }); assert.deepEqual(Object.keys(c.leer('LIBROS_DIBUJOS')), ['Sari 2026']);
  assert.deepEqual(c.leer('DIBUJOS')[0], { id: 'd1', nino: 'Sari', titulo: 'Ana', fecha: '2026-12-01' });
  assert.deepEqual(c.leer('TAREAS')[0], { id: 'x1', texto: 'Llamar a Ana', para: 'Anita', de: 'Leo' });
  assert.deepEqual(Object.keys(c.leer('TOQUES')), ['Anita']);
  const m = c.leer('CHARLA')[0]; assert.deepEqual([m.de, m.para, m.rec], ['Sari', ['Anita', 'Leo'], { Anita: 5 }]);
  const antes = JSON.stringify(c.props); c.correr('aplicarApodos()'); assert.equal(JSON.stringify(c.props), antes, 'repetirlo no hace daño');
  assert.equal(c.pide('datos', {}, ANA).api, 2, 'la clave del reloj sigue sirviendo');
});
test('el nombre anterior se sigue entendiendo', () => {
  const c = viejo(); c.correr('aplicarApodos()');
  assert.equal(c.correr("personaEn_('Tarea para Ana')"), 'Anita'); assert.equal(c.correr("persona_('ana')"), 'Anita'); assert.equal(c.correr("ninoDe_('sara lucia')"), 'Sari');
  assert.deepEqual({ ...c.correr("leerDibujo_('dibujo Sara Lucía: El perro')") }, { nino: 'Sari', titulo: 'El perro' });
  assert.deepEqual({ ...c.correr("leerDibujo_('dibujo sari El gato')") }, { nino: 'Sari', titulo: 'El gato' });
  assert.equal(c.correr("persona_('Pedro')"), null);
});
test('dos personas no pueden quedar con el mismo nombre', () => {
  const c = casa({ PERSONAS: 'Ana,Leo', APODOS: 'Ana=Leo' }), antes = c.props.PERSONAS;
  assert.throws(() => c.correr('aplicarApodos()'), /mismo nombre/); assert.equal(c.props.PERSONAS, antes);
});
