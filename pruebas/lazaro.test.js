/** Lázaro, el asistente de voz: su clave solo toca tareas. */
const { casa, hora } = require('./arnes.js');
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');

const K = 'z'.repeat(43), ID = 't0123456789', huella = crypto.createHash('sha256').update(K).digest('hex');
const nueva = p => casa(Object.assign({ PERSONAS: 'Ana,Leo', NINOS: 'Sara', LAZARO_HUELLA: huella }, p), { ahora: '2026-12-29T10:00' });
const pon = (c, b) => c.manda(Object.assign({ k: K, a: 'tarea_nueva', id: ID, texto: 'comprar pan' }, b));

test('sin clave, con otra, con basura o sin haberla creado: nada', () => {
  const c = nueva();
  for (const b of ['', 'null', '[]', '{', {}, { k: '' }, { k: huella }, { k: 'k'.repeat(64), a: 'tareas' }]) assert.deepEqual(c.manda(b), { error: 'clave' });
  assert.deepEqual(casa({}).manda({ k: '', a: 'tareas' }), { error: 'clave' });
  assert.deepEqual(casa({}).manda({ k: K, a: 'tareas' }), { error: 'clave' });
});

test('su clave no abre lo de la tablet ni otras órdenes', () => {
  const c = nueva();
  for (const a of ['datos', 'tarea_nueva', 'mensaje_nuevo', 'foto']) assert.deepEqual(c.pide(a, { texto: 'x' }, K), { error: 'clave' });
  for (const a of ['datos', 'tarea_borrar', 'tarea_marcar', 'mensaje_nuevo', 'charla_enviar', undefined]) assert.deepEqual(c.manda({ k: K, a: a }), { error: 'accion' });
});

test('agrega para todos, la tablet la ve y repetirla no la duplica', () => {
  const c = nueva(), r = pon(c);
  assert.equal(r.recibida, ID); assert.deepEqual(Object.keys(r).sort(), ['dia', 'recibida', 'tareas', 'v']);
  assert.deepEqual(r.tareas, [{ id: ID, texto: 'comprar pan', para: 'Ambos', desde: '', hecha: false }]);
  assert.equal(pon(c).tareas.length, 1);
  assert.equal(c.pide('datos').tareas[0].de, 'Lázaro');
  c.pide('tarea_borrar', { id: ID });
  assert.equal(pon(c).tareas.length, 0);
});

test('para mañana queda para mañana; sin id no entra; sin texto no se da por recibida', () => {
  const c = nueva();
  assert.equal(pon(c, { desde: '2026-12-30' }).tareas[0].desde, '2026-12-30');
  c.ahora = hora('2026-12-30T07:00'); assert.equal(c.manda({ k: K, a: 'tareas' }).tareas[0].desde, '');
  assert.deepEqual(pon(c, { id: undefined }), { error: 'id' });
  const r = pon(c, { id: 't9876543210', texto: ' \n ' }); assert.equal(r.recibida, undefined); assert.equal(r.tareas.length, 1);
});

test('deshace solo lo suyo, y si aún no había llegado ya no entra', () => {
  const c = nueva(), borra = id => c.manda({ k: K, a: 'tarea_deshacer', id: id });
  c.pide('tarea_nueva', { id: 'tdelatablet1', texto: 'regar' });
  assert.equal(borra('tdelatablet1').rechazo.motivo, 'ajena');
  pon(c); assert.deepEqual(borra(ID).tareas.map(t => t.texto), ['regar']);
  assert.deepEqual((c.leer('TAREAS_HIST') || []).map(h => h[0]), ['regar']);
  borra('t5555555555'); assert.equal(pon(c, { id: 't5555555555' }).tareas.length, 1);
});

test('lista llena: lo dice', () => {
  const c = nueva(); for (let i = 0; i < 40; i++) c.pide('tarea_nueva', { texto: 'x' + i });
  const r = pon(c); assert.equal(r.rechazo.motivo, 'lleno'); assert.equal(r.recibida, undefined);
});

test('crearClaveLazaro: la nueva sirve y la anterior no; solo se guarda la huella', () => {
  const c = nueva(); c.correr('crearClaveLazaro()');
  assert.match(c.props.LAZARO_HUELLA, /^[0-9a-f]{64}$/); assert.notEqual(c.props.LAZARO_HUELLA, huella);
  assert.deepEqual(c.manda({ k: K, a: 'tareas' }), { error: 'clave' });
});
