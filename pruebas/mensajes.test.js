/**
 * Mensajes, cambios de día, avisos de batería, aspiradora y versión: la página con respuestas escritas a mano.
 * Lo que dice "script de verdad" corre contra google/Codigo.gs si ya conoce charla_enviar, o contra SCRIPT_NUEVO=carpeta.
 */
const { panel, HTML } = require('./pantalla.js');
const { casa, hora } = require('./arnes.js');
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

const HOY = '2026-12-22T10:00', AHORA = hora(HOY), MIN = 60000;
const FAMILIA = { api: 2, personas: ['Ana', 'Leo'], ninos: ['Sara', 'Tomás'], charla: [] };
const msj = (id, de, para, texto, hace, mas) => Object.assign({ id: id, de: de, para: para, texto: texto, t: AHORA - hace * MIN, rec: {}, ent: {} }, mas);
const abre = (datos, o) => { const p = panel(HOY, { ...o, datos: { ...FAMILIA, ...datos } }); p.pedidos.length = 0; return p; };
const de = (p, a) => p.pedidos.filter(x => x.a === a);
const uno = (p, a) => { const l = de(p, a); assert.equal(l.length, 1, a + ': ' + l.length); return l[0]; };
const texto = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const cola = p => JSON.parse(p.guardado.porEnviar || '[]');
/** Escoge por nombre, como quien toca los botones. */
const escoge = (p, para, quien) => { p.hacer('escribir'); p.hacer('para:' + JSON.parse(p.js('JSON.stringify(opcionesPara())')).findIndex(x => x.join() === para));
  if (quien) p.hacer('de:' + JSON.parse(p.js('JSON.stringify(quienesEscriben())')).indexOf(quien)); };

test('quién puede escribirle a quién', () => {
  const p = abre();
  assert.equal(p.js('JSON.stringify(opcionesPara())'), '[["Ana"],["Leo"],["Ana","Leo"]]');
  escoge(p, 'Ana'); assert.equal(p.js('quienesEscriben().join()'), 'Leo,Sara,Tomás');
  escoge(p, 'Ana,Leo'); assert.equal(p.js('quienesEscriben().join()'), 'Sara,Tomás');
});

test('enviar: 5 segundos para deshacer, y solo dice "Enviado" cuando el servicio confirma', () => {
  const p = abre();
  escoge(p, 'Leo', 'Sara'); p.hacer('frase:0');
  assert.match(p.aviso(), /Se envía a Leo en 5 segundos.*Deshacer/);
  p.corre(4); assert.equal(de(p, 'charla_enviar').length, 0);
  p.corre(2); const x = uno(p, 'charla_enviar');
  assert.match(x.b.id, /^[A-Za-z0-9_-]{8,40}$/);
  assert.deepEqual({ ...x.b, id: 0 }, { id: 0, de: 'Sara', para: 'Leo', texto: '¿Cuándo llegas?' });
  assert.match(p.aviso(), /Enviando/); assert.doesNotMatch(p.aviso(), /Enviado/);
  p.contesta(x, true, { ok: true, charla: [msj(x.b.id, 'Sara', ['Leo'], x.b.texto, 0)] });
  assert.match(p.aviso(), /Enviado a Leo/); assert.deepEqual(cola(p), []);
  assert.match(texto(p.pagina('mensajes')), /Enviado, esperando al reloj/);
});

test('deshacer: no sale nunca', () => {
  const p = abre();
  escoge(p, 'Leo', 'Ana'); p.hacer('frase:0'); p.hacer('des'); p.corre(30);
  assert.equal(de(p, 'charla_enviar').length, 0); assert.deepEqual(cola(p), []);
});

test('sin respuesta no es una falla: se repite solo, con el mismo id, también después de apagar la tablet', () => {
  let p = abre();
  escoge(p, 'Leo', 'Ana'); p.hacer('frase:0'); p.corre(6);
  const x = uno(p, 'charla_enviar'), id = x.b.id;
  p.contesta(x, false, 'timeout');
  assert.match(p.aviso(), /sin confirmar/i); assert.match(texto(p.pagina('mensajes')), /Sin confirmar/);
  p.corre(4); assert.equal(de(p, 'charla_enviar').length, 0); p.corre(2);
  assert.equal(uno(p, 'charla_enviar').b.id, id);
  p = panel(HOY, { datos: FAMILIA, guardado: p.guardado });   // se apagó con el envío en camino
  const y = uno(p, 'charla_enviar'); assert.equal(y.b.id, id);
  p.contesta(y, true, { ok: true, charla: [] }); p.corre(400);
  assert.equal(de(p, 'charla_enviar').length, 0);
});

test('varios al tiempo: uno que no contesta no frena a los demás ni a las tareas', () => {
  const p = abre();
  escoge(p, 'Leo', 'Ana'); p.hacer('frase:0'); escoge(p, 'Ana', 'Leo'); p.hacer('frase:1');
  p.hacer('go:nueva'); p.$('nuevatxt').value = 'pan'; p.toca('guardar'); p.corre(7);
  assert.equal(de(p, 'charla_enviar').length, 2); assert.equal(de(p, 'tarea_nueva').length, 1);
});

test('un niño espera la respuesta o 30 minutos; una respuesta de cualquiera de los dos lo libera', () => {
  const p = abre({ charla: [msj('mensaje01', 'Sara', ['Ana', 'Leo'], '¿Puedo salir?', 10)] });
  escoge(p, 'Leo', 'Sara');
  assert.match(texto(p.$('escque').innerHTML), /Sara, ya enviaste.*¿Puedo salir\?.*10:20 a\. m\..*llama por teléfono/); assert.ok(!p.seVe('esctxt'));
  escoge(p, 'Leo', 'Tomás'); assert.ok(p.seVe('esctxt'), 'otro niño sí puede');
  p.ahora += 21 * MIN; escoge(p, 'Leo', 'Sara'); assert.ok(p.seVe('esctxt'));
  const r = abre({ charla: [msj('mensaje01', 'Sara', ['Ana', 'Leo'], '¿Puedo salir?', 10, { resp: 'mensaje02' }), msj('mensaje02', 'Ana', ['Sara'], 'Sí', 5, { re: 'mensaje01' })] });
  escoge(r, 'Leo', 'Sara'); assert.ok(r.seVe('esctxt'));
});

test('a un papá solo se le avisa, y puede escribir de todos modos', () => {
  const p = abre({ charla: [msj('mensaje01', 'Ana', ['Leo'], 'Trae pan', 3)] });
  escoge(p, 'Leo', 'Ana'); assert.match(p.$('escque').innerHTML, /Escribir de todos modos/);
  p.hacer('igual'); p.hacer('frase:0'); p.corre(6);
  assert.equal(uno(p, 'charla_enviar').b.igual, '1');
});

test('el servicio dice que hay que esperar: se dice hasta cuándo y el texto no se pierde', () => {
  const p = abre();
  escoge(p, 'Leo', 'Sara'); p.$('toquetxt').value = 'Tengo frío'; p.toca('toqueEnviar'); p.corre(6);
  p.contesta(uno(p, 'charla_enviar'), true, { ok: false, motivo: 'espera', hasta: AHORA + 25 * MIN, texto: '¿Ya vienes?' });
  const t = texto(p.pagina('mensajes'));
  assert.match(t, /Tengo frío/); assert.match(t, /¿Ya vienes\?/); assert.match(t, /10:25 a\. m\./);
  p.corre(300); assert.equal(de(p, 'charla_enviar').length, 0, 'no insiste solo');
  p.hacer('otravez:' + cola(p)[0].id); assert.equal(uno(p, 'charla_enviar').b.igual, undefined, 'un niño no se salta la espera');
});

test('lleno: lo dice, guarda el texto y deja intentar otra vez', () => {
  const p = abre();
  escoge(p, 'Leo', 'Ana'); p.$('toquetxt').value = 'Compra velas'; p.toca('toqueEnviar'); p.corre(6);
  const x = uno(p, 'charla_enviar');
  p.contesta(x, true, { ok: false, motivo: 'lleno' });
  assert.match(p.aviso(), /Hay muchos mensajes por entregar\. Intenta más tarde/);
  assert.match(texto(p.pagina('mensajes')), /Compra velas.*Hay muchos mensajes por entregar/);
  const q = abre({}, { guardado: p.guardado }); q.corre(120); assert.equal(de(q, 'charla_enviar').length, 0);
  q.hacer('otravez:' + x.b.id); assert.equal(uno(q, 'charla_enviar').b.id, x.b.id);
});

test('un niño responde cada mensaje una vez cada 30 minutos, contados desde su última respuesta', () => {
  const charla = [msj('pregunta1', 'Ana', ['Sara'], '¿Ya comiste?', 50, { resp: 'respuesta1' }), msj('respuesta1', 'Sara', ['Ana'], 'Sí', 40, { re: 'pregunta1' }), msj('respuesta2', 'Sara', ['Ana'], 'Todo', 8, { re: 'pregunta1' })];
  const p = abre({ charla: charla });
  p.hacer('respc:pregunta1');
  assert.match(texto(p.$('escque').innerHTML), /Ya respondiste.*10:22 a\. m\./); assert.ok(!p.seVe('esctxt'));
  p.ahora += 23 * MIN; p.hacer('respc:pregunta1'); assert.ok(p.seVe('esctxt'));
  p.hacer('frase:5'); p.corre(6); const x = uno(p, 'charla_enviar');
  assert.deepEqual([x.b.re, x.b.de, x.b.para], ['pregunta1', 'Sara', 'Ana']);
  p.contesta(x, true, { ok: false, motivo: 'espera', hasta: AHORA + 45 * MIN, texto: 'Todo' });
  assert.match(texto(p.pagina('mensajes')), /10:45 a\. m\./);
});

test('los estados dicen solo lo que el reloj confirmó', () => {
  const p = abre(), e = m => p.js('estadoCharla(' + JSON.stringify(m) + ')[0]');
  const m = msj('mensaje01', 'Sara', ['Ana', 'Leo'], 'hola', 5);
  assert.match(e(m), /esperando al reloj/);
  assert.equal(e({ ...m, rec: { Ana: AHORA } }), '1 de 2 lo recibieron');
  assert.equal(e({ ...m, rec: { Ana: AHORA, Leo: AHORA } }), 'Recibido por los 2');
  assert.match(e({ ...m, ent: { Ana: AHORA, Leo: AHORA } }), /no confirma/);
  assert.match(e({ ...m, t: AHORA - 49 * 60 * MIN }), /No llegó/);
});

test('un mensaje nuevo suena una vez, despierta el panel y queda sin leer; de noche no suena', () => {
  let sonidos = 0; const puente = { sonar: () => sonidos++ };
  const nuevo = { ...FAMILIA, actualizado: 'x', tareas: [], mensajes: [], charla: [msj('mensaje01', 'Ana', ['Sara'], 'Ya voy', 0)] };
  const p = abre({}, { puente: puente }); p.js('entrarMarco()');
  p.js('ponerDatos(' + JSON.stringify(nuevo) + ',false);ponerDatos(' + JSON.stringify(nuevo) + ',true)');
  assert.equal(sonidos, 1); assert.ok(!p.seVe('marco')); assert.match(p.aviso(), /Ana: Ya voy/);
  assert.equal(p.js('nuevos().length'), 1); p.hacer('lee:cmensaje01'); assert.equal(p.js('nuevos().length'), 0);
  const n = panel('2026-12-22T22:00', { datos: FAMILIA, puente: puente }); n.js('entrarMarco();ponerDatos(' + JSON.stringify(nuevo) + ',false)');
  assert.equal(sonidos, 1); assert.ok(n.seVe('marco')); assert.match(n.$('marcocielo').innerHTML, /Mensaje nuevo de Ana/);
  abre({ charla: nuevo.charla }, { puente: puente }); assert.equal(sonidos, 1, 'lo que ya estaba no suena al arrancar');
});

test('script viejo: usa toque, no pregunta quién escribe, y sin respuesta no lo repite solo', () => {
  const p = panel(HOY); p.pedidos.length = 0;
  p.hacer('go:nueva'); assert.equal(p.$('nuevacuando').innerHTML, '');
  p.hacer('escribir'); p.hacer('para:1'); assert.doesNotMatch(p.$('escquien').innerHTML, /Quién escribe/);
  p.hacer('frase:0'); p.corre(6);
  const x = uno(p, 'toque'); assert.deepEqual(x.b, { para: 'Leo', texto: 'Ya vamos' });
  p.contesta(x, false, 'timeout'); p.corre(600);
  assert.equal(de(p, 'toque').length, 0); assert.match(texto(p.pagina('mensajes')), /No se sabe si salió/);
  p.hacer('otravez:' + cola(p)[0].id); p.contesta(uno(p, 'toque'), true, { ok: true });
  assert.match(p.aviso(), /Enviado a Leo/); assert.equal(de(p, 'charla_enviar').length, 0);
});

test('borrar un mensaje del correo: se puede deshacer, y sin red insiste hasta que se confirme', () => {
  const ms = [{ id: 'm1', de: 'Leo', asunto: 'Hola', texto: 'x', fecha: '9:00' }], p = abre({ mensajes: ms });
  p.hacer('quitarm:mm1'); p.hacer('des'); p.corre(20); assert.equal(de(p, 'mensaje_borrar').length, 0); assert.match(p.pagina('mensajes'), /Hola/);
  p.hacer('quitarm:mm1'); assert.doesNotMatch(p.pagina('mensajes'), /Hola/); p.corre(7);
  p.contesta(uno(p, 'mensaje_borrar'), false, 'sin red'); p.corre(70);
  p.contesta(uno(p, 'mensaje_borrar'), true, { ...FAMILIA, tareas: [], mensajes: [] }); p.corre(400);
  assert.equal(de(p, 'mensaje_borrar').length, 0);
});

// ---------------------------------------------------------------- tareas para otro día
const T3 = [{ id: 'h', texto: 'pan', para: 'Ana' }, { id: 'm', texto: 'flauta', para: 'Sara', desde: '2026-12-23' }, { id: 'd', texto: 'bombillo', para: 'Ambos', desde: 'despues' }, { id: 'v', texto: 'atrasada', para: 'Ambos', desde: '2026-12-20' }];
test('tareas por día: en el inicio solo las de hoy; "Para hoy" las mueve', () => {
  const p = abre({}, { tareas: JSON.parse(JSON.stringify(T3)) });
  p.hacer('go:inicio'); assert.match(p.$('lista').innerHTML, /pan[\s\S]*atrasada/); assert.doesNotMatch(p.$('lista').innerHTML, /flauta|bombillo/);
  assert.match(texto(p.pagina('tareas')), /Hoy.*pan.*Mañana.*flauta.*Después.*bombillo/);
  p.hacer('hoy:m'); const x = uno(p, 'tarea_fecha'); assert.deepEqual(x.b, { id: 'm', desde: '' });
  assert.equal(p.js('deGrupo(0).length'), 3);
  p.contesta(x, false, 'timeout'); assert.match(p.pagina('tareas'), /Por guardar/); p.corre(6);
  p.contesta(uno(p, 'datos'), true, { ...FAMILIA, mensajes: [], tareas: T3.map(t => t.id === 'm' ? { ...t, desde: undefined } : t) });
  p.corre(100); assert.equal(de(p, 'tarea_fecha').length, 0, 'ya estaba: no se repite'); assert.equal(p.guardado.porGuardar, '[]');
});

test('tarea_fecha rechazada por falta de espacio: vuelve a su día y se dice', () => {
  const p = abre({}, { tareas: JSON.parse(JSON.stringify(T3)) }), lleno = { ...FAMILIA, mensajes: [], tareas: T3, rechazo: { id: 'm', motivo: 'lleno' } };
  p.hacer('hoy:m'); p.contesta(uno(p, 'tarea_fecha'), true, lleno);
  assert.equal(p.js('deGrupo(1).length'), 1); assert.match(p.pagina('tareas'), /lista está llena/);
  p.corre(100); assert.equal(de(p, 'tarea_fecha').length, 0);
  p.hacer('tic:m'); assert.deepEqual(uno(p, 'tarea_fecha').b, { id: 'm', desde: '' }, 'un toque vuelve a intentar');
});

test('nueva para mañana: manda la fecha, y "Guardada" sale solo con la confirmación', () => {
  const p = abre(); p.hacer('go:nueva'); p.$('nuevatxt').value = 'flauta'; p.hacer('npara:2'); p.hacer('ncuando:1'); p.toca('guardar');
  const x = uno(p, 'tarea_nueva'); assert.deepEqual([x.b.para, x.b.desde], ['Sara', '2026-12-23']);
  assert.match(p.aviso(), /Guardando/);
  p.contesta(x, true, { ...FAMILIA, mensajes: [], tareas: [{ id: x.b.id, texto: 'flauta', para: 'Sara', desde: '2026-12-23' }], recibida: x.b.id });
  assert.match(p.aviso(), /Guardada para mañana: flauta/);
});

test('borrar dos tareas seguidas borra las dos', () => {
  const p = abre({}, { tareas: JSON.parse(JSON.stringify(T3)) });
  p.hacer('del:h'); p.hacer('del:d'); assert.equal(uno(p, 'tarea_borrar').b.id, 'h');
  p.contesta(uno(p, 'tarea_borrar'), true, { ...FAMILIA, mensajes: [], tareas: T3.slice(1) }); p.corre(7);
  assert.equal(uno(p, 'tarea_borrar').b.id, 'd');
});

// ---------------------------------------------------------------- batería: el script reconoce el aviso por cómo empieza
test('el aviso de batería va por toque, para Ambos, y empieza con "Panel: la batería "', () => {
  for (const [bat, dice] of [['100,1,46.2,2', /46,2 °C/], ['100,1,30,4', /dañada/], ['100,1,30,3', /recalentada/], ['100,1,30,5', /voltaje/], ['100,1,30,6', /falla/]]) {
    const p = abre({}, { puente: { bateria: () => bat } }); p.js('BAT.pide=0;revisarBateria()');
    const x = uno(p, 'toque'); assert.equal(x.b.para, 'Ambos'); assert.ok(x.b.texto.startsWith('Panel: la batería '), x.b.texto); assert.match(x.b.texto, dice); assert.ok(x.b.texto.length <= 80);
    p.js('pintar()'); assert.match(p.$('franjatxt').innerHTML, /abombada/);
  }
});

// ---------------------------------------------------------------- aspiradora: una orden que la mueve sale una sola vez
const ASP = { codigo: 7, estado: 'Carga completa', m2: 0, minutos: 0, bateria: 100, carga: 3, filtro: 60, cepillo: 60, falla: '', potencia: 1 };
const conAsp = (o, cuando) => { const p = panel(cuando || HOY, { datos: FAMILIA, ...o }); p.pedidos.length = 0; p.hacer('go:aspiradora'); p.contesta(uno(p, 'aspiradora'), true, ASP); return p; };
const ordenes = p => de(p, 'aspiradora').filter(x => x.b.orden !== 'estado');
test('aspiradora: 5 segundos para cancelar, una sola orden, y sin respuesta no se repite ni se guarda', () => {
  const p = conAsp();
  p.hacer('asp:limpiar'); assert.match(p.pagina('aspiradora'), /Cancelar/); p.hacer('acan'); p.corre(20); assert.equal(ordenes(p).length, 0);
  p.hacer('asp:limpiar'); p.hacer('asp:limpiar'); p.corre(6); assert.equal(ordenes(p).length, 1);
  p.hacer('asp:base'); assert.equal(ordenes(p).length, 1, 'espera a que conteste la anterior');
  p.corre(45); assert.match(texto(p.pagina('aspiradora')), /No se sabe si recibió la orden/);
  p.contesta(ordenes(p)[0], false, 'sin confirmar: no contestó'); p.corre(600);
  assert.equal(ordenes(p).length, 0); assert.doesNotMatch(JSON.stringify(p.guardado), /limpiar/);
});
test('aspiradora: "aceptó" solo cuando contesta; lo que no salió se dice distinto', () => {
  const p = conAsp();
  p.hacer('asp:encontrar'); assert.doesNotMatch(p.aviso(), /Aceptó/); p.contesta(ordenes(p)[0], true, { aceptada: true }); assert.match(p.aviso(), /Aceptó la orden/);
  p.hacer('asp:bordes'); p.corre(6); p.contesta(ordenes(p)[0], false, 'no salió: sin wifi'); assert.match(p.aviso(), /no salió/);
  p.hacer('asp:potencia2'); assert.equal(ordenes(p)[0].b.orden, 'potencia2'); p.contesta(ordenes(p)[0], true, { ...ASP, potencia: 2, aceptada: true }); assert.match(p.aviso(), /Potencia: fuerte/);
});
test('aspiradora: de noche pregunta antes; lo programado mira primero si está lista y no se intenta tarde', () => {
  const n = conAsp({}, '2026-12-22T22:00'); n.hacer('asp:limpiar'); n.corre(7); assert.equal(ordenes(n).length, 0); n.hacer('asp:limpiar'); n.hacer('des'); n.corre(6); assert.equal(ordenes(n).length, 1);
  const p = conAsp(); p.hacer('mas:30'); p.hacer('go:inicio'); p.ahora += 30 * MIN; p.pasa(1); assert.equal(ordenes(p).length, 0);
  p.contesta(uno(p, 'aspiradora'), true, ASP); assert.equal(ordenes(p)[0].b.orden, 'limpiar');
  const t = conAsp(); t.hacer('mas:30'); t.hacer('go:inicio'); t.ahora += 40 * MIN; t.pasa(1); assert.equal(de(t, 'aspiradora').length, 0); assert.match(t.aviso(), /se pasó la hora/);
});
test('Aspiradora.java no vuelve a mandar una orden que ya salió', () => {
  const j = fs.readFileSync(path.join(__dirname, '../android/src/casa/panel/Aspiradora.java'), 'utf8');
  assert.match(j, /sin confirmar/); assert.match(j, /no salió/);
});

test('aspiradora: lo programado no arranca con una respuesta vieja, y siempre se dice que no arrancó', () => {
  const p = conAsp(); p.hacer('mas:30'); p.hacer('go:inicio'); p.ahora += 30 * MIN; p.pasa(1);
  p.ahora += 25 * MIN; p.contesta(uno(p, 'aspiradora'), true, ASP); assert.equal(ordenes(p).length, 0); assert.match(p.aviso(), /no arrancó: la aspiradora respondió tarde/);
  const q = conAsp(); q.hacer('mas:30'); q.hacer('go:inicio'); q.ahora += 30 * MIN; q.pasa(1); const est = uno(q, 'aspiradora');
  q.hacer('asp:encontrar'); q.contesta(est, true, ASP); assert.deepEqual(ordenes(q).map(x => x.b.orden), ['encontrar']); assert.match(q.aviso(), /no arrancó/);
  const r = conAsp(); r.hacer('mas:30'); r.hacer('asp:limpiar'); r.ahora -= 60 * MIN; r.pasa(1); r.corre(90 * 60); assert.equal(ordenes(r).length, 0, 'la hora se devolvió');
});
test('aspiradora: no promete una limpieza de noche, y dice si no pudo mandarla a la base a las 9', () => {
  const n = conAsp({}, '2026-12-22T19:30'); n.hacer('mas:120'); assert.match(n.aviso(), /ya es de noche/); assert.equal(n.js('ASP.prog'), 0);
  n.hacer('mas:30'); assert.ok(n.js('ASP.prog') > 0);
  const nueve = codigo => { const p = conAsp({}, '2026-12-22T20:59:50'); p.js('ASP.e.codigo=' + codigo); p.hacer('sw:base'); p.hacer('go:inicio'); p.pasa(12); p.contesta(uno(p, 'aspiradora'), false, 'no responde'); return p.aviso(); };
  assert.match(nueve(2), /No se pudo mandar a la base a las 9 p\. m\.: la aspiradora no respondió/);
  assert.doesNotMatch(nueve(7), /a la base/, 'ya estaba en la base: no molesta');
});
test('contar los mensajes nuevos cada segundo no arma la hora de cada uno', () => {
  const p = panel(HOY, { datos: { ...FAMILIA, charla: [msj('mensaje01', 'Ana', ['Sara'], 'hola', 1)] } });
  p.js('window.__n=0;var __c=cuandoFue;cuandoFue=function(t){window.__n++;return __c(t);}');
  p.pasa(5); assert.equal(p.js('window.__n'), 0); assert.equal(p.js('nuevos().length'), 1); assert.notEqual(p.js('entrantes()[0].hora'), '');
});

test('la clave de la tablet solo va a Google, y las miniaturas se guardan enteras (MainActivity.java)', () => {
  const j = fs.readFileSync(path.join(__dirname, '../android/src/casa/panel/MainActivity.java'), 'utf8');
  const c = j.slice(j.indexOf('private String consultar('), j.indexOf('private String get('));
  assert.match(c, /BuildConfig\.CLAVE/); assert.match(c, /get\(BuildConfig\.URL_SCRIPT/); assert.equal(j.split('BuildConfig.CLAVE').length, 2); assert.doesNotMatch(j, /URL_MAC/);
  assert.match(j, /parte\.renameTo\(f\)/);
});

// ---------------------------------------------------------------- versión
test('una versión descargada que no se deja instalar no frena a la siguiente', () => {
  let baja = 0;
  const p = panel(HOY, { datos: FAMILIA, puente: { version: () => '3|20 dic', actualizar: () => baja++ } }); p.hacer('go:ajustes');
  p.g.versionEstado({ fase: 'lista', codigo: 4, nombre: 'cuatro' }); assert.doesNotMatch(p.$('otrasc').innerHTML, /data-a="bajar"/);
  p.g.versionEstado({ fase: 'lista', codigo: 4, nombre: 'cuatro', error: 'No se instaló.', pagina: true }); assert.match(p.$('otrasc').innerHTML, /Descargar otra vez[\s\S]*Abrir la página/);
  p.g.versionEstado({ fase: 'lista', codigo: 4, nombre: 'cuatro' });
  p.contesta(uno(p, 'version'), true, { codigo: 5, nombre: 'cinco' }); assert.match(p.$('otrasc').innerHTML, /cinco[\s\S]*Actualizar ahora/); p.hacer('bajar'); assert.equal(baja, 1);
});
test('datos con algo roto no dejan la pantalla muerta', () => {
  const p = abre({ charla: [null, { id: 'x' }, msj('mensaje01', 'Ana', ['Sara'], 'hola', 1)], cuentas: [null], mensajes: [null], fotos: null, ninos: 'x' }, { tareas: [null, { id: 'a', texto: 'pan' }] });
  p.corre(3); assert.match(p.pagina('mensajes'), /hola/); assert.match(p.pagina('tareas'), /pan/);
});
test('versión: avisa que hay una nueva, muestra el avance y no dice "Actualizado" hasta reiniciar en ella', () => {
  let baja = 0, instala = 0;
  const p = panel(HOY, { datos: FAMILIA, puente: { version: () => '3|20 dic', actualizar: () => baja++, instalar: () => instala++ } });
  p.contesta(uno(p, 'version'), true, { codigo: 4, nombre: '21 dic', tam: 10, sha256: 'x' });
  assert.match(p.$('franjatxt').innerHTML, /versión nueva/);
  p.hacer('go:ajustes'); p.hacer('bajar'); assert.equal(baja, 1);
  p.g.versionEstado({ fase: 'bajando', pct: 40, nombre: '21 dic' }); assert.match(p.$('otrasc').innerHTML, /40 %/);
  p.g.versionEstado({ fase: 'error', error: 'No hay espacio en la tablet', pagina: true }); assert.match(p.$('otrasc').innerHTML, /No hay espacio[\s\S]*Reintentar/); p.hacer('bajar'); assert.equal(baja, 2);
  p.g.versionEstado({ fase: 'lista', codigo: 4, nombre: '21 dic' }); p.hacer('instalar'); assert.equal(instala, 1);
  p.g.versionEstado({ fase: 'lista', codigo: 4, nombre: '21 dic', error: 'No se instaló' }); assert.match(p.$('otrasc').innerHTML, /No se instaló[\s\S]*Instalar/);
  assert.doesNotMatch(p.aviso(), /actualizado/i);
  const q = panel(HOY, { datos: FAMILIA, puente: { version: () => '4|21 dic', actualizacion: () => '{"fase":"nada","resultado":"actualizado"}' } });
  assert.match(q.aviso(), /Panel actualizado a la versión del 21 dic/);
});

// ---------------------------------------------------------------- vista de inicio por orientación
test('la pantalla de inicio se guarda por orientación, y respeta la que ya estaba escogida', () => {
  const p = panel(HOY, { guardado: { vista: 'grande' } }); assert.equal(p.js('grande()'), true);
  p.hacer('vista'); assert.equal(p.js('grande()'), false);
  p.g.innerWidth = 800; p.g.innerHeight = 1280; p.pasa(1); assert.equal(p.js('grande()'), true);
  const q = panel(HOY, { guardado: p.guardado }); assert.equal(q.js('grande()'), false);
});

// ---------------------------------------------------------------- contra el script de verdad
const PROPIO = path.join(__dirname, '../google'), NUEVO = process.env.SCRIPT_NUEVO || (/charla_enviar/.test(fs.readFileSync(path.join(PROPIO, 'Codigo.gs'), 'utf8')) ? PROPIO : '');
test('script de verdad: mensaje, espera, respuesta, repetición sin duplicar y espera entre respuestas', { skip: NUEVO ? false : 'google/Codigo.gs todavía no conoce charla_enviar' }, () => {
  const c = casa({ NINOS: 'Sara,Tomás' }, { ahora: HOY, google: NUEVO });
  const pide = x => { c.ahora = p.ahora; return c.correr('doGet({parameter:' + JSON.stringify({ k: 'k'.repeat(64), a: x.a, ...x.b }) + '})'); };
  const atiende = red => { let x; while ((x = p.pedidos.find(y => /datos|tarea|charla|toque|mensaje/.test(y.a)))) { const r = pide(x); if (red) p.contesta(x, false, 'timeout'); else p.contesta(x, true, r); } };
  const p = panel(HOY); p.ahora = c.ahora; atiende();
  assert.equal(p.js('ninos().join()'), 'Sara,Tomás');
  escoge(p, 'Ana,Leo', 'Sara'); p.hacer('frase:3'); p.corre(6); atiende('tarde'); p.corre(6); atiende();
  assert.equal(c.leer('CHARLA').length, 1, 'el reintento no lo duplicó'); assert.deepEqual(cola(p), []);
  escoge(p, 'Leo', 'Sara'); assert.ok(!p.seVe('esctxt'));
  const id = c.leer('CHARLA')[0].id;
  p.hacer('respc:' + id); p.hacer('de:0'); p.hacer('frase:3'); p.corre(6); atiende();
  assert.deepEqual([c.leer('CHARLA')[1].de, c.leer('CHARLA')[1].para, c.leer('CHARLA')[0].resp], ['Ana', ['Sara'], c.leer('CHARLA')[1].id]);
  const r = c.leer('CHARLA')[1].id;
  p.hacer('respc:' + r); p.hacer('frase:5'); p.corre(6); atiende(); assert.equal(c.leer('CHARLA').length, 3);
  p.hacer('respc:' + r); assert.ok(!p.seVe('esctxt')); p.js('ESC.para=["Ana"];ESC.de="Sara"'); p.js('mandarMensaje("otra")'); p.corre(6); atiende();
  assert.equal(c.leer('CHARLA').length, 3); assert.equal(cola(p)[0].est, 'espera'); assert.equal(cola(p)[0].hasta, c.leer('CHARLA')[2].t + 30 * MIN);
  p.hacer('go:nueva'); p.$('nuevatxt').value = 'flauta'; p.hacer('ncuando:2'); p.toca('guardar'); atiende(); assert.equal(c.leer('TAREAS')[0].desde, 'despues');
  p.hacer('hoy:' + c.leer('TAREAS')[0].id); atiende(); assert.equal(c.leer('TAREAS')[0].desde, undefined); assert.equal(p.guardado.porGuardar, '[]');
});

test('quitar uno de la familia: se deshace, no le pide nada al servicio y el niño sigue esperando', () => {
  const p = abre({ charla: [msj('mensaje01', 'Sara', ['Leo'], '¿Puedo salir?', 10)] });
  p.hacer('go:mensajes'); p.hacer('quitarm:cmensaje01');
  assert.match(p.aviso(), /Igual le llega al reloj/); assert.doesNotMatch(p.pagina('mensajes'), /Puedo salir/);
  p.hacer('des'); assert.match(p.pagina('mensajes'), /Puedo salir/);
  p.hacer('quitarm:cmensaje01'); p.corre(20); assert.doesNotMatch(p.pagina('mensajes'), /Puedo salir/);
  assert.ok(!p.pedidos.some(x => /borrar/.test(x.a)));
  escoge(p, 'Leo', 'Sara'); assert.ok(!p.seVe('esctxt'), 'quitarlo no le quita la espera');
  const q = panel(HOY, { datos: { ...FAMILIA, charla: [msj('mensaje01', 'Sara', ['Leo'], '¿Puedo salir?', 10)] }, guardado: p.guardado });
  assert.doesNotMatch(q.pagina('mensajes'), /Puedo salir/);
});

const VARIOS = () => ({ mensajes: [{ id: 'm1', de: 'Leo', asunto: '', texto: 'Correo leído', fecha: '09:00' }, { id: 'm2', de: 'Leo', asunto: '', texto: 'Correo sin leer', fecha: '09:00' }, { id: 'm3', de: 'Leo', asunto: '', texto: 'Otro leído', fecha: '09:00' }],
  charla: [msj('mensaje01', 'Ana', ['Leo'], 'Recibido ya', 60, { rec: { Leo: AHORA - 50 * MIN } }), msj('mensaje02', 'Ana', ['Leo'], 'Falta el reloj', 50),
    msj('mensaje03', 'Ana', ['Sara'], 'Sara no lo ha abierto', 40), msj('mensaje04', 'Sara', ['Leo'], 'Pregunta vieja', 30, { rec: { Leo: AHORA }, resp: 'mensaje05' }), msj('mensaje05', 'Leo', ['Sara'], 'Respuesta sin abrir', 20, { re: 'mensaje04' })] });

test('limpiar leídos: queda lo que nadie ha leído y lo que falta entregar; deshacer lo devuelve todo', () => {
  const p = abre(VARIOS()); p.hacer('lee:mm1'); p.hacer('lee:mm3'); p.hacer('go:mensajes');
  assert.match(p.pagina('mensajes'), /Limpiar leídos \(4\)/); p.hacer('limpiarmsj');
  const t = texto(p.pagina('mensajes'));
  assert.doesNotMatch(t, /Correo leído|Otro leído|Recibido ya|Pregunta vieja|Limpiar/);
  for (const x of ['Correo sin leer', 'Falta el reloj', 'Sara no lo ha abierto', 'Respuesta sin abrir']) assert.ok(t.includes(x), x);
  p.hacer('des'); assert.match(p.pagina('mensajes'), /Limpiar leídos \(4\)/); p.corre(20); assert.equal(de(p, 'mensaje_borrar').length, 0);
});

test('dos borrados del correo que se cruzan: ninguno vuelve', () => {
  const v = VARIOS(), p = abre(v); p.hacer('lee:mm1'); p.hacer('lee:mm3'); p.hacer('limpiarmsj'); p.corre(10);
  const l = de(p, 'mensaje_borrar'); assert.deepEqual(l.map(x => x.b.id), ['m1', 'm3']);
  p.contesta(l[0], true, { ...FAMILIA, ...v, mensajes: v.mensajes.slice(1) }); p.contesta(l[1], true, { ...FAMILIA, ...v, mensajes: v.mensajes.slice(1, 2) });
  assert.doesNotMatch(p.pagina('mensajes'), /Correo leído|Otro leído/); assert.match(p.pagina('mensajes'), /Correo sin leer/);
});

test('lo leído se va solo al otro día, y lo demás se queda', () => {
  const p = abre(VARIOS()); p.hacer('lee:mm1'); p.hacer('go:mensajes'); p.corre(120);
  assert.match(p.pagina('mensajes'), /Correo leído/, 'el mismo día sigue');
  p.ahora += 13 * 60 * MIN; p.corre(70); assert.match(p.pagina('mensajes'), /Correo leído/, 'a las 11 de la noche sigue');
  p.ahora += 9 * 60 * MIN; p.corre(70);
  const t = texto(p.pagina('mensajes')); assert.doesNotMatch(t, /Correo leído|Recibido ya|Pregunta vieja/);
  for (const x of ['Correo sin leer', 'Falta el reloj', 'Sara no lo ha abierto', 'Respuesta sin abrir']) assert.ok(t.includes(x), x);
  assert.ok(de(p, 'mensaje_borrar').every(x => x.b.id === 'm1') && de(p, 'mensaje_borrar').length);
});
