/** Mensajes de la casa y su entrega a los relojes, por la misma puerta que usan la tablet y los relojes (doGet). */
const { casa, hora } = require('./arnes.js');
const test = require('node:test'), assert = require('node:assert/strict');

const ANA = 'a'.repeat(64), LEO = 'l'.repeat(64), MIN = 60000, H = 60 * MIN;
const nueva = (props, ahora) => casa(Object.assign({ PERSONAS: 'Ana,Leo', NINOS: 'Sara,Tomás',
  CLAVES: JSON.stringify({ [ANA]: 'Ana', [LEO]: 'Leo' }) }, props), { ahora: ahora || '2026-12-22T10:00' });
let n = 0;
const otroId = () => 'mensaje-' + String(++n).padStart(4, '0');
/** Envía un mensaje; b cambia o agrega parámetros. */
const envia = (c, de, para, b, k) => c.pide('charla_enviar', Object.assign({ id: otroId(), de: de, para: para, texto: 'Hola' }, b), k);
const DATOS = { ok: false, motivo: 'datos' }, LLENO = { ok: false, motivo: 'lleno' };
const textos = r => r.toques.map(t => t.texto);

test('datos: api 2, los niños y los mensajes', () => {
  const c = nueva();
  envia(c, 'Sara', 'Ana', { id: 'primero-1', texto: '¿Puedo salir?' });
  const d = c.pide('datos');
  assert.equal(d.api, 2); assert.deepEqual(d.ninos, ['Sara', 'Tomás']); assert.deepEqual(d.personas, ['Ana', 'Leo']);
  assert.deepEqual(d.charla, [{ id: 'primero-1', de: 'Sara', para: ['Ana'], texto: '¿Puedo salir?', t: hora('2026-12-22T10:00'), rec: {}, ent: {} }]);
  assert.deepEqual(nueva({ NINOS: '' }).pide('datos').ninos, []);
  assert.deepEqual(nueva({ NINOS: 'ana,Sara' }).pide('datos').ninos, ['Sara'], 'quien está en las dos listas es papá');
});

test('datos: cuentas trae dos para el inicio y la app anterior; fechas, las del año', () => {
  const f = ['12-24', '12-31', '01-10', '03-05', '11-30'].map((x, i) => ({ fecha: x, nombre: 'Fecha ' + i }));
  const d = nueva({ FECHAS: JSON.stringify(f) }).pide('datos');
  assert.deepEqual(d.cuentas.map(x => x.nombre), ['Fecha 0', 'Fecha 1']);
  assert.deepEqual(d.fechas.map(x => x.nombre), ['Fecha 0', 'Fecha 1', 'Fecha 2', 'Fecha 3', 'Fecha 4']);
});

test('quién le puede escribir a quién', () => {
  const c = nueva();
  for (const [de, para] of [['Sara', 'Ana'], ['tomas', 'Ana,Leo'], ['Ana', 'Leo']]) assert.equal(envia(c, de, para).ok, true, de + ' a ' + para);
  assert.deepEqual(c.leer('CHARLA').map(m => [m.de, m.para]), [['Sara', ['Ana']], ['Tomás', ['Ana', 'Leo']], ['Ana', ['Leo']]]);
  for (const [de, para] of [['Sara', 'Tomás'], ['Sara', 'Ana,Tomás'], ['Ana', 'Sara'], ['Ana', 'Ana'], ['Ana', 'Ana,Leo'], ['Pedro', 'Ana'],
    ['Sara', ''], ['Sara', 'Ambos'], ['Sara', 'Ana,'], ['', 'Ana'], ['Panel', 'Ana']]) assert.deepEqual(envia(c, de, para), DATOS, de + ' a ' + para);
  assert.equal(c.leer('CHARLA').length, 3);
});

test('la clave de un reloj solo escribe como su dueño y solo ve sus mensajes', () => {
  const c = nueva();
  assert.equal(envia(c, 'Leo', 'Leo', {}, ANA).charla[0].de, 'Ana');
  envia(c, 'Sara', 'Leo', { texto: 'secreto para Leo' }); envia(c, 'Tomás', 'Ana,Leo', { texto: 'para los dos' });
  const ve = k => c.pide('datos', {}, k).charla.map(m => m.texto);
  assert.deepEqual(ve(ANA), ['Hola', 'para los dos']);
  assert.deepEqual(ve(LEO), ['Hola', 'secreto para Leo', 'para los dos']);
  assert.equal(ve().length, 3);
  assert.deepEqual(envia(c, 'Ana', 'Leo', { igual: '1' }, ANA).charla.map(m => m.texto), ['Hola', 'para los dos', 'Hola']);
  assert.deepEqual(c.pide('charla_enviar', {}, 'x'.repeat(64)), { error: 'clave' });
  c.props.PERSONAS = 'Leo';   // la clave de alguien que ya no está
  assert.deepEqual(envia(c, 'Leo', 'Leo', {}, ANA), DATOS);
});

test('forma del id y del texto', () => {
  const c = nueva();
  for (const id of ['', 'corto12', 'a'.repeat(41), 'con espacio', 'coma,coma,', '<script>1']) assert.deepEqual(envia(c, 'Sara', 'Ana', { id: id }), DATOS, id);
  for (const texto of ['', '   \n ', 'x'.repeat(81)]) assert.deepEqual(envia(c, 'Sara', 'Ana', { texto: texto }), DATOS);
  assert.equal(c.leer('CHARLA'), null);
  const raro = '<img src=x onerror=alert(1)>\n"hola"\u202e & \u0000chao';
  assert.equal(envia(c, 'Sara', 'Ana', { texto: raro }).charla[0].texto, '<img src=x onerror=alert(1)> "hola" & chao', 'una línea; lo escapa quien lo muestra');
  assert.equal(envia(c, 'Tomás', 'Ana', { texto: 'x'.repeat(80) }).ok, true);
});

test('un niño espera 30 minutos por papá, exactos, y le dicen hasta cuándo', () => {
  const c = nueva(), t0 = c.ahora;
  envia(c, 'Sara', 'Ana', { texto: '¿Puedo salir?' });
  c.ahora = t0 + 30 * MIN - 1;
  const no = { ok: false, motivo: 'espera', hasta: t0 + 30 * MIN, texto: '¿Puedo salir?' };
  assert.deepEqual(envia(c, 'Sara', 'Ana'), no);
  assert.deepEqual(envia(c, 'Sara', 'Ana', { igual: '1' }), no, 'igual=1 no es para los niños');
  assert.deepEqual(envia(c, 'Sara', 'Ana,Leo'), no, 'a los dos: si uno frena, no se guarda para ninguno');
  assert.equal(envia(c, 'Tomás', 'Ana').ok, true, 'cada niño tiene su espera');
  assert.equal(envia(c, 'Sara', 'Leo').ok, true, 'y cada papá la suya');
  assert.equal(envia(c, 'Sara', 'Ana,Leo').hasta, c.ahora + 30 * MIN, 'manda la espera más larga');
  c.ahora = t0 + 30 * MIN;
  assert.equal(envia(c, 'Sara', 'Ana').ok, true);
});

test('un papá espera 10 minutos, salvo igual=1', () => {
  const c = nueva(), t0 = c.ahora;
  envia(c, '', 'Leo', {}, ANA);
  c.ahora = t0 + 10 * MIN - 1;
  assert.equal(envia(c, '', 'Leo', {}, ANA).hasta, t0 + 10 * MIN);
  assert.equal(envia(c, '', 'Leo', { igual: 'si' }, ANA).motivo, 'espera');
  assert.equal(envia(c, '', 'Ana', {}, LEO).ok, true, 'el otro sí puede escribir');
  assert.equal(envia(c, '', 'Leo', { igual: '1' }, ANA).ok, true);
  c.ahora += 10 * MIN;
  assert.equal(envia(c, '', 'Leo', {}, ANA).ok, true);
});

test('responder: marca el original, no espera y deja escribir otra vez', () => {
  const c = nueva();
  envia(c, 'Sara', 'Ana,Leo', { id: 'pregunta-1' });
  assert.equal(envia(c, '', '', { id: 'respuesta-1', re: 'pregunta-1', texto: 'Sí' }, ANA).ok, true);
  assert.equal(envia(c, '', 'Leo', { id: 'respuesta-2', re: 'pregunta-1', texto: 'También' }, LEO).ok, true, 'va a quien preguntó, diga lo que diga para');
  const m = c.leer('CHARLA');
  assert.deepEqual(m.map(x => [x.de, x.para, x.re, x.resp]), [['Sara', ['Ana', 'Leo'], undefined, 'respuesta-1'],
    ['Ana', ['Sara'], 'pregunta-1', undefined], ['Leo', ['Sara'], 'pregunta-1', undefined]]);
  assert.equal(envia(c, 'Sara', '', { re: 'respuesta-1', texto: 'Gracias' }).ok, true, 'el niño responde desde la tablet');
  assert.equal(envia(c, 'Sara', 'Leo').ok, true, 'ya le respondieron');
});

test('un niño responde una vez cada mensaje; a los 30 minutos exactos puede volver; un papá, sin límite', () => {
  const c = nueva(), t0 = c.ahora;
  envia(c, 'Sara', 'Ana', { id: 'pregunta-1' });
  envia(c, '', '', { id: 'de-ana-01', re: 'pregunta-1' }, ANA);
  assert.equal(envia(c, '', '', { id: 'de-ana-02', re: 'pregunta-1' }, ANA).ok, true, 'papá otra vez');
  const uno = () => envia(c, 'Sara', '', { id: 'de-sara-1', re: 'de-ana-01', texto: 'Gracias' });
  const otra = b => envia(c, 'Sara', '', Object.assign({ re: 'de-ana-01', texto: 'Más' }, b));
  assert.equal(uno().ok, true);
  c.ahora = t0 + 30 * MIN - 1;
  const no = { ok: false, motivo: 'espera', hasta: t0 + 30 * MIN, texto: 'Gracias' };
  assert.deepEqual(otra(), no); assert.deepEqual(otra({ igual: '1' }), no);
  assert.equal(uno().ok, true, 'repetir el mismo id sigue siendo ok');
  assert.equal(otra({ re: 'de-ana-02' }).ok, true, 'otro mensaje se responde aparte');
  const cuantos = c.leer('CHARLA').length;
  c.ahora = t0 + 30 * MIN;
  assert.equal(otra().ok, true); assert.equal(c.leer('CHARLA').length, cuantos + 1);
  assert.deepEqual(otra(), { ok: false, motivo: 'espera', hasta: t0 + 60 * MIN, texto: 'Más' }, 'la espera cuenta desde la última respuesta');
});

test('solo responde quien recibió ese mensaje', () => {
  const c = nueva();
  envia(c, 'Sara', 'Ana', { id: 'pregunta-1' });
  assert.deepEqual(envia(c, '', 'Sara', { re: 'pregunta-1' }, LEO), DATOS);
  assert.deepEqual(envia(c, 'Tomás', 'Sara', { re: 'pregunta-1' }), DATOS);
  assert.deepEqual(envia(c, 'Sara', 'Ana', { re: 'pregunta-1' }), DATOS, 'ni quien lo mandó');
  assert.deepEqual(envia(c, '', 'Sara', { re: 'no-existe' }, ANA), DATOS);
  c.ahora += 7 * 24 * H;
  assert.deepEqual(envia(c, '', 'Sara', { re: 'pregunta-1' }, ANA), DATOS, 'ya se fue');
});

test('respuesta perdida: repetir el id responde ok, no duplica y no cae en la espera', () => {
  const c = nueva();
  const manda = () => envia(c, 'Sara', 'Ana', { id: 'repetido-1' });
  manda(); c.ahora += 5 * MIN;
  const r = manda();
  assert.equal(r.ok, true); assert.equal(r.charla.length, 1); assert.equal(c.escrituras.CHARLA, 1);
  assert.deepEqual(envia(c, 'Tomás', 'Ana', { id: 'repetido-1' }), DATOS, 'el id de otra persona no se da por guardado');
  c.ahora += 8 * 24 * H; c.correr('limpiarTareas_()');
  assert.deepEqual(c.leer('CHARLA'), []);
  assert.deepEqual(manda(), { ok: true, charla: [] }, 'ni cuando ya salió de la lista');
});

test('el corte antes de guardar dice error, y el reintento sí guarda', () => {
  const c = nueva();
  c.alEscribir = () => { throw new Error('corte'); };
  assert.deepEqual(envia(c, 'Sara', 'Ana', { id: 'cortado-1' }), { error: 'interno' });
  c.alEscribir = null;
  assert.equal(envia(c, 'Sara', 'Ana', { id: 'cortado-1' }).charla.length, 1);
});

test('dos a la vez: nadie escribe sobre datos viejos', () => {
  const c = nueva();
  c.alEsperarCandado = () => assert.equal(envia(c, 'Tomás', 'Leo', { texto: 'B' }).ok, true);
  envia(c, 'Sara', 'Ana', { texto: 'A' });
  assert.deepEqual(c.leer('CHARLA').map(m => m.texto), ['B', 'A']);
  // el mismo envío, dos veces al tiempo
  c.alEsperarCandado = () => envia(c, 'Sara', 'Leo', { id: 'doble-0001' });
  assert.equal(envia(c, 'Sara', 'Leo', { id: 'doble-0001' }).ok, true);
  assert.equal(c.leer('CHARLA').length, 3);
  // la regla de espera también se decide con lo último guardado
  c.ahora += H;
  c.alEsperarCandado = () => envia(c, 'Tomás', 'Ana');
  assert.equal(envia(c, 'Tomás', 'Ana').motivo, 'espera');
  // un mensaje que entra mientras el reloj confirma
  const ids = c.pide('toques', { v: '2' }, ANA).toques.map(t => t.id);
  c.alEsperarCandado = () => envia(c, 'Sara', 'Ana', { texto: 'nuevo' });
  c.pide('toques_recibidos', { ids: ids.join(',') }, ANA);
  assert.deepEqual(textos(c.pide('toques', { v: '2' }, ANA)), ['nuevo']);
  c.candadoOcupado = true;
  assert.deepEqual(envia(c, 'Tomás', 'Leo'), { error: 'interno' });
  assert.deepEqual(c.sinCandado.filter(k => /CHARLA|TOQUES|TAREAS/.test(k)), []);
});

test('caben 40: sale el más viejo ya entregado, nunca uno que falta entregar', () => {
  const c = nueva({ NINOS: 'Sara' });
  for (let i = 0; i < 42; i++) {
    c.ahora += 11 * MIN;
    assert.equal(envia(c, '', 'Leo', { id: 'numero-' + i, texto: 'm' + i }, ANA).ok, true);
    c.pide('toques', {}, LEO);
  }
  const ms = c.leer('CHARLA');
  assert.ok(ms.length <= 40 && ms.length > 30); assert.equal(ms[ms.length - 1].texto, 'm41');
  assert.ok(envia(c, '', 'Leo', { id: 'numero-0', texto: 'm0' }, ANA).charla.every(m => m.id !== 'numero-0'), 'el que salió no vuelve');
});

test('con el reloj apagado: se llena, se dice que no cupo y lo guardado sigue ahí', () => {
  const c = nueva(), bien = [], emoji = '😀'.repeat(40);
  let no = null;
  for (let i = 0; i < 60 && !no; i++) {
    c.ahora += MIN;
    const id = ('x' + i + '-').padEnd(40, 'z'), r = envia(c, '', 'Leo', { id: id, texto: emoji, igual: '1' }, ANA);
    if (r.ok) bien.push(id); else no = r;
  }
  assert.deepEqual(no, LLENO); assert.ok(bien.length > 15);
  assert.deepEqual(envia(c, 'Sara', 'Ana'), LLENO, 'los de otra persona tampoco se botan');
  assert.deepEqual(c.pide('toques', { v: '2' }, LEO).toques.map(t => t.id), bien);
  assert.equal(c.pide('toques_recibidos', { ids: bien.join(',') }, LEO).ok, true, 'las confirmaciones siempre caben');
  assert.ok(Buffer.byteLength(c.props.CHARLA) < 9216);
  assert.equal(envia(c, 'Sara', 'Ana').ok, true, 'y al entregarse vuelve a haber campo');
});

test('con la lista a tope de mensajes para los dos, las confirmaciones de ambos relojes caben', () => {
  const c = nueva({ NINOS: 'Sara' }), bien = [];
  for (let r = { ok: true }; r.ok;) {
    c.ahora += 30 * MIN;
    const id = ('y' + bien.length + '-').padEnd(40, 'z');
    r = envia(c, 'Sara', 'Ana,Leo', { id: id, texto: 'x'.repeat(80) });
    if (r.ok) bien.push(id); else assert.deepEqual(r, LLENO);
  }
  assert.ok(bien.length > 25);
  for (const k of [ANA, LEO]) {
    assert.deepEqual(c.pide('toques_recibidos', { ids: bien.join(',') }, k), { ok: true });
    assert.deepEqual(c.pide('toques', { v: '2' }, k).toques, []);
  }
});

test('un mensaje sin entregar de más de 48 h ya no llega al reloj y puede salir', () => {
  const c = nueva(), t0 = c.ahora;
  envia(c, 'Sara', 'Ana');
  c.ahora = t0 + 48 * H - 1; assert.equal(c.pide('toques', { v: '2' }, ANA).toques.length, 1);
  c.ahora = t0 + 48 * H; assert.equal(c.pide('toques', { v: '2' }, ANA).toques.length, 0);
  assert.equal(c.pide('datos').charla.length, 1, 'en el panel sigue hasta los 7 días');
  c.ahora = t0 + 7 * 24 * H; assert.equal(c.pide('datos').charla.length, 0);
});

// ---------------------------------------------------------------- relojes
const conAvisos = c => { c.pide('toque', { para: 'Ambos', texto: 'Panel: la batería está a 46 °C, revísala' }); return c; };

test('reloj nuevo: ve todo sin borrar; solo lo borra al confirmar, y repetir no hace daño', () => {
  const c = conAvisos(nueva()), aviso = 'Panel: la batería está a 46 °C, revísala';
  c.ahora += MIN; envia(c, 'Sara', 'Ana,Leo', { id: 'mensaje-de-sara', texto: '¿Vienes?' });
  const ver = k => c.pide('toques', { v: '2' }, k).toques;
  const t = ver(ANA);
  assert.deepEqual(t.map(x => [x.de, x.texto, x.charla]), [['La casa', aviso, false], ['Sara', '¿Vienes?', true]]);
  assert.deepEqual(Object.keys(t[0]), ['id', 'de', 'texto', 't', 'charla']);
  assert.deepEqual(ver(ANA), t);
  c.pide('toques_recibidos', { ids: t[1].id }, ANA);
  assert.deepEqual(ver(ANA).map(x => x.texto), [aviso]);
  for (let i = 0; i < 2; i++) assert.deepEqual(c.pide('toques_recibidos', { ids: t.map(x => x.id).join(',') + ',no-existe,' }, ANA), { ok: true });
  assert.deepEqual(ver(ANA), []);
  assert.equal(ver(LEO).length, 2, 'lo de la otra persona no se toca');
  assert.deepEqual(Object.keys(c.pide('datos').charla[0].rec), ['Ana']);
  const antes = c.escrituras.CHARLA; c.pide('toques_recibidos', { ids: t[1].id }, ANA); assert.equal(c.escrituras.CHARLA, antes);
});

test('nadie confirma lo que no es suyo, y la tablet no recoge ni confirma', () => {
  const c = conAvisos(nueva());
  envia(c, 'Sara', 'Leo', { id: 'para-leo-1' });
  const ids = c.pide('toques', { v: '2' }, LEO).toques.map(t => t.id).join(',');
  c.pide('toques_recibidos', { ids: 'para-leo-1' }, ANA); c.pide('toques_recibidos', { ids: ids });
  assert.equal(c.pide('toques', { v: '2' }, LEO).toques.length, 2);
  assert.deepEqual(c.pide('toques', { v: '2' }), { toques: [] }); assert.deepEqual(c.pide('toques'), { toques: [] });
});

test('reloj viejo: misma respuesta de siempre, se borra al entregar, y los mensajes quedan en ent', () => {
  const c = conAvisos(nueva()), t0 = c.ahora;
  envia(c, 'Sara', 'Ana', { texto: '¿Vienes?' });
  assert.deepEqual(c.pide('toques', {}, ANA), { toques: [{ de: 'La casa', texto: 'Panel: la batería está a 46 °C, revísala', t: t0 }, { de: 'Sara', texto: '¿Vienes?', t: t0 }] });
  assert.deepEqual(c.pide('toques', {}, ANA), { toques: [] });
  assert.deepEqual(c.pide('toques', { v: '2' }, ANA), { toques: [] }, 'si después instala la nueva, no se repite');
  assert.deepEqual([c.leer('CHARLA')[0].ent, c.leer('CHARLA')[0].rec], [{ Ana: t0 }, undefined]);
  assert.equal(c.leer('TOQUES').Ana, undefined); assert.equal(c.leer('TOQUES').Leo.length, 1);
});

test('los avisos guardados por la versión anterior, sin id, llegan y se confirman', () => {
  const t = hora('2026-12-22T09:00');
  const c = nueva({ TOQUES: JSON.stringify({ Ana: [{ de: 'Cielo', texto: 'uno', t: t }, { de: 'Cielo', texto: 'dos', t: t }] }) });
  const v = c.pide('toques', { v: '2' }, ANA).toques;
  assert.notEqual(v[0].id, v[1].id); assert.match(v[0].id, /^[A-Za-z0-9_-]+$/);
  c.pide('toques_recibidos', { ids: v[0].id }, ANA);
  assert.deepEqual(textos(c.pide('toques', { v: '2' }, ANA)), ['dos']);
});

test('todos los que dejan avisos llegan a los dos relojes: cielo, batería, fiesta y el toque de la app vieja', () => {
  const c = nueva({}, '2027-01-03T18:05');
  c.correr('cieloToques_()');
  c.pide('toque', { para: 'Ambos', texto: 'Panel: la batería reporta mal estado' });
  c.pide('toque', { para: 'Ambos', texto: '¡Feliz cumpleaños, Ana!' });
  c.pide('toque', { para: 'Ana', texto: 'Te quiero mucho' });
  c.pide('toque', { para: 'Ambos', texto: 'Ya salí' }, LEO);
  const a = c.pide('toques', { v: '2' }, ANA).toques, l = c.pide('toques', {}, LEO).toques;
  assert.deepEqual(a.slice(-4).map(x => [x.de, x.texto]), [['La casa', 'Panel: la batería reporta mal estado'], ['La casa', '¡Feliz cumpleaños, Ana!'],
    ['Leo', 'Te quiero mucho'], ['Leo', 'Ya salí']]);
  assert.ok(a.some(x => x.de === 'Cielo' && /Cuadrántidas/.test(x.texto))); assert.ok(l.some(x => x.de === 'Cielo'));
  assert.equal(l.filter(x => x.de === 'La casa').length, 2);
  assert.equal(new Set(a.map(x => x.id)).size, a.length); assert.ok(a.every(x => x.id && x.charla === false));
});

const CALOR = 'Panel: la batería está a 46 °C, revísala', FALLA = 'Panel: la batería reporta que está dañada';

test('toque: nunca se rechaza; con el reloj apagado quedan los más nuevos', () => {
  const c = nueva();
  assert.deepEqual(c.pide('toque', { para: 'Leo' }, ANA), { ok: true });
  assert.equal(c.leer('TOQUES').Leo[0].texto, 'Te mando un abrazo');
  for (let i = 0; i < 30; i++) assert.deepEqual(c.pide('toque', { para: 'Leo', texto: 'n' + i }, ANA), { ok: true });
  assert.deepEqual(textos(c.pide('toques', {}, LEO)), Array.from({ length: 15 }, (_, i) => 'n' + (i + 15)));
});

test('ningún otro aviso saca uno de batería, ni del cielo ni por tamaño; uno nuevo de batería siempre entra', () => {
  const c = nueva({}, '2027-01-03T18:05'), toque = (texto, k, para) => assert.deepEqual(c.pide('toque', { para: para || 'Ambos', texto: texto }, k), { ok: true });
  toque(CALOR); toque(FALLA);
  for (let i = 0; i < 40; i++) { c.ahora += 1000; toque('😀'.repeat(40)); }
  c.correr('cieloToques_()');
  for (const k of ['Ana', 'Leo']) {
    const l = c.leer('TOQUES')[k];
    assert.deepEqual(l.slice(0, 2).map(x => x.texto), [CALOR, FALLA]); assert.ok(l.length > 5); assert.equal(l[l.length - 1].de, 'Cielo');
  }
  assert.ok(Buffer.byteLength(c.props.TOQUES) < 8500);
  for (let i = 0; i < 12; i++) { c.ahora += 6 * H; toque('Panel: la batería está a ' + (50 + i) + ' °C, revísala'); }
  toque('hola');
  const l = c.leer('TOQUES').Ana, b = l.filter(x => /batería/.test(x.texto)).map(x => x.texto.match(/\d+/)[0]);
  assert.deepEqual(b, ['57', '58', '59', '60', '61']); assert.equal(l[l.length - 1].texto, 'hola');
  assert.ok(Buffer.byteLength(c.props.TOQUES) < 8500);
});

test('un toque de una persona que imita el de batería no ocupa ese cupo', () => {
  const c = nueva();
  c.pide('toque', { para: 'Ambos', texto: CALOR });
  for (let i = 0; i < 20; i++) c.pide('toque', { para: 'Leo', texto: CALOR }, ANA);
  assert.equal(c.leer('TOQUES').Leo.filter(x => x.de === 'La casa').length, 1); assert.equal(c.leer('TOQUES').Leo.length, 16);
});
