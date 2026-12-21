/** Tareas para los niños y para otro día. */
const { casa, hora } = require('./arnes.js');
const test = require('node:test'), assert = require('node:assert/strict');

const ANA = 'a'.repeat(64);
const nueva = props => casa(Object.assign({ PERSONAS: 'Ana,Leo', NINOS: 'Sara,Tomás', CLAVES: JSON.stringify({ [ANA]: 'Ana' }) }, props), { ahora: '2026-12-22T10:00' });
const agrega = (c, texto, b, k) => c.pide('tarea_nueva', Object.assign({ texto: texto }, b), k).tareas.pop();
const hist = c => (c.leer('TAREAS_HIST') || []).map(h => h[0]);

test('para: papá, niño o Ambos', () => {
  const c = nueva();
  for (const [x, y] of [['ana', 'Ana'], ['Sara', 'Sara'], ['tomas', 'Tomás'], ['Ambos', 'Ambos'], ['Pedro', 'Ambos'], [undefined, 'Ambos']])
    assert.equal(agrega(c, 'x', { para: x }).para, y);
});

test('una tarea sugerida vuelve para el niño que la hace siempre', () => {
  const c = nueva({ TAREAS_HIST: JSON.stringify(['2026-12-01', '2026-12-08', '2026-12-15'].map(d => ['Tender la cama', 'Sara', d])) });
  const s = c.pide('datos').sugeridas[0];
  assert.equal(s.para, 'Sara');
  assert.equal(c.pide('sugerida_aceptar', { id: s.id }).tareas[0].para, 'Sara');
});

test('desde: mañana, después, hoy, ayer y fechas que no existen', () => {
  const c = nueva(), desde = x => agrega(c, 'x', { desde: x }).desde;
  assert.equal(desde('2026-12-23'), '2026-12-23'); assert.equal(desde('despues'), 'despues');
  for (const x of [undefined, '', '2026-12-22', '2026-12-01', '2027-02-30', '2027-13-01', 'mañana', '<b>']) assert.equal(desde(x), undefined, x);
});

test('al llegar su día, la tarea pasa a hoy sola, a la medianoche de la casa', () => {
  const c = nueva();
  agrega(c, 'pan', { desde: '2026-12-23' });
  c.ahora = hora('2026-12-22T23:59'); assert.equal(c.pide('datos').tareas[0].desde, '2026-12-23');
  c.ahora = hora('2026-12-23T00:00'); assert.equal(c.pide('datos').tareas[0].desde, undefined);
  assert.equal(c.pide('datos', {}, ANA).tareas.length, 1);
});

test('el reloj viejo solo recibe las de hoy, en cualquier respuesta; la tablet y v=2, todas', () => {
  const c = nueva();
  agrega(c, 'mañana', { desde: '2026-12-23' }); agrega(c, 'algún día', { desde: 'despues' });
  const r = c.pide('tarea_nueva', { texto: 'pan' }, ANA);
  assert.deepEqual(r.tareas.map(t => t.texto), ['pan']);
  for (const [a, b] of [['datos', {}], ['tarea_marcar', { id: r.tareas[0].id }], ['mensaje_nuevo', { texto: 'x' }]])
    assert.deepEqual(c.pide(a, b, ANA).tareas.map(t => t.texto), ['pan'], a);
  assert.equal(c.pide('datos', { v: '2' }, ANA).tareas.length, 3);
  assert.equal(c.pide('datos').tareas.length, 3); assert.equal(c.leer('TAREAS').length, 3);
});

test('tarea_fecha cambia el día y vuelve a hoy; lo que no se entiende no cambia nada', () => {
  const c = nueva(), id = agrega(c, 'pan').id, cambia = x => c.pide('tarea_fecha', { id: id, desde: x }).tareas[0].desde;
  assert.equal(cambia('2026-12-24'), '2026-12-24'); assert.equal(cambia('no'), '2026-12-24'); assert.equal(cambia('despues'), 'despues');
  assert.equal(cambia('2026-12-22'), undefined);
  assert.equal(c.pide('tarea_fecha', { id: 'otra', desde: 'despues' }).tareas[0].desde, undefined);
});

test('las de otro día no enseñan nada, ni las de hoy que se pasan a otro día', () => {
  const c = nueva();
  agrega(c, 'futura', { desde: '2026-12-23' }); agrega(c, 'algún día', { desde: 'despues' });
  assert.deepEqual(hist(c), []);
  const pan = agrega(c, 'pan').id; agrega(c, 'leche');
  c.pide('tarea_fecha', { id: pan, desde: 'despues' });
  assert.deepEqual(hist(c), ['leche']);
  const otra = agrega(c, 'Leche').id;
  c.pide('tarea_fecha', { id: otra, desde: '2026-12-23' });
  assert.deepEqual(hist(c), ['leche'], 'la otra igual sí es de hoy');
});

test('id, para y desde juntos: repetir no duplica y la lista llena se dice', () => {
  const c = nueva(), b = { id: 'tmjabc123xyz9', texto: 'pan', para: 'Sara', desde: 'despues' };
  assert.equal(c.pide('tarea_nueva', b).recibida, b.id); assert.equal(c.pide('tarea_nueva', b).tareas.length, 1);
  const largo = { texto: '😀'.repeat(60), desde: '2026-12-30' };
  let r;
  for (let i = 0; i < 40; i++) r = c.pide('tarea_nueva', Object.assign({ id: 'tlarga' + String(i).padStart(10, '0') }, largo));
  assert.equal(r.rechazo.motivo, 'lleno'); assert.ok(Buffer.byteLength(c.props.TAREAS) < 8500);
});

test('si la fecha ya no cabe en la propiedad, la tarea queda como estaba y se dice', () => {
  const c = nueva();
  let k = 0;
  for (const texto of ['😀'.repeat(60), 'y']) while (c.pide('tarea_nueva', { texto: texto, id: 't' + String(++k).padStart(12, '0') }).recibida);
  const ts = c.leer('TAREAS'), r = [];
  assert.ok(ts.length < 40, 'se llenó por tamaño');
  for (const t of ts) { r.push([t.id, c.pide('tarea_fecha', { id: t.id, desde: '2026-12-30' })]); if (r[r.length - 1][1].rechazo) break; }
  const [id, no] = r.pop();
  assert.deepEqual(no.rechazo, { id: id, motivo: 'lleno' });
  assert.equal(no.tareas.find(t => t.id === id).desde, undefined); assert.equal(no.tareas.length, ts.length);
  assert.ok(Buffer.byteLength(c.props.TAREAS) < 8500);
});

test('dos cambios a la vez no se pisan', () => {
  const c = nueva(), id = agrega(c, 'pan').id;
  c.alEsperarCandado = () => c.pide('tarea_nueva', { texto: 'leche' });
  c.pide('tarea_fecha', { id: id, desde: 'despues' });
  assert.deepEqual(c.leer('TAREAS').map(t => [t.texto, t.desde]), [['pan', 'despues'], ['leche', undefined]]);
});
