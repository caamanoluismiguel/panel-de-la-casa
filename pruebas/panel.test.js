/** La lógica de android/assets/panel.html en node:vm, con una página de mentiras (no prueba cómo se ve). */
const test = require('node:test'), assert = require('node:assert/strict');
const { hora } = require('./arnes.js');

const { panel, HTML } = require('./pantalla.js');

const HOY = [{ nombre: 'Nochebuena', dias: 0 }], FIN = [{ nombre: 'Fin de año', dias: 0 }];
const conTempo = cuando => ({ tempos: JSON.stringify([{ min: 3, fin: hora(cuando), id: 1 }]) });

test('la fiesta empieza sola en la mañana y un toque la cierra', () => {
  const p = panel('2026-12-24T09:00', { cuentas: HOY });
  assert.ok(p.seVe('fiesta')); assert.equal(p.brillo, 0.9);
  p.toca('fiesta');
  assert.ok(!p.seVe('fiesta'));
  p.pasa(1);
  assert.ok(!p.seVe('fiesta'), 'no se repite');
});

test('si un temporizador suena en plena fiesta, se ve encima y un solo toque lo calla', () => {
  const p = panel('2026-12-24T09:00', { cuentas: HOY, guardado: conTempo('2026-12-24T09:00:30') });
  p.pasa(31);
  assert.ok(p.alarma && p.seVe('sonando'));
  const z = id => +HTML.match(new RegExp('#' + id + '\\{[^}]*z-index:(\\d+)'))[1];
  assert.ok(z('sonando') > z('fiesta'));
  p.toca('sonando');
  assert.ok(!p.alarma && !p.seVe('sonando') && p.seVe('fiesta'));
  assert.equal(p.brillo, 0.9, 'la fiesta sigue con su brillo');
});

test('el botón atrás calla primero el temporizador y después cierra la fiesta', () => {
  const p = panel('2026-12-24T09:00', { cuentas: HOY, guardado: conTempo('2026-12-24T09:00:30') });
  p.pasa(31);
  p.g.atras(); assert.ok(!p.alarma && p.seVe('fiesta'));
  p.g.atras(); assert.ok(!p.seVe('fiesta'));
});

test('con un temporizador sonando la fiesta espera a que lo apaguen', () => {
  const p = panel('2026-12-24T06:59:50', { cuentas: HOY, guardado: conTempo('2026-12-24T06:59:55') });
  p.pasa(15);
  assert.ok(p.alarma && !p.seVe('fiesta'));
  p.toca('sonando'); p.pasa(1);
  assert.ok(p.seVe('fiesta'));
});

test('si apagan la luz durante la fiesta, la pantalla no baja al mínimo; al terminar sí pasa al reloj', () => {
  let p = panel('2026-12-24T09:00', { cuentas: HOY });
  p.g.camara('luz', '5'); p.pasa(7);
  assert.equal(p.brillo, 0.9); assert.ok(!p.seVe('marco'));
  p.toca('fiesta'); p.pasa(21);
  assert.ok(p.seVe('marco')); assert.equal(p.brillo, 0.05);
  p = panel('2026-12-24T09:00', { cuentas: HOY, sensor: true, guardado: { luzConfiable: '1' } });
  p.g.luzSensor(200); p.g.luzSensor(1); p.pasa(7);
  assert.equal(p.brillo, 0.9); assert.ok(!p.seVe('marco'));
});

for (const [que, abrir, cerrar] of [['escribiendo una tarea', 'agregar', 'cancelar'], ['con la hoja del toque abierta', 'abrirToque', 'cerrarToque'],
  ['con la hoja del temporizador abierta', 'abrirTempo', 'cerrarTempo']]) {
  test('la fiesta no interrumpe a alguien ' + que + '; empieza al terminar', () => {
    const p = panel('2026-12-24T06:59:50', { cuentas: HOY });
    p.toca(abrir); p.pasa(20);
    assert.ok(!p.seVe('fiesta'));
    p.toca(cerrar); p.hacer('go:inicio'); p.pasa(1);
    assert.ok(p.seVe('fiesta'));
  });
}

test('la cuenta de Fin de año no espera a nadie, y no borra lo que se estaba escribiendo', () => {
  const p = panel('2026-12-31T23:58', { cuentas: FIN });
  p.toca('agregar'); p.$('nuevatxt').value = 'comprar uvas';
  p.pasa(111);
  assert.ok(p.seVe('fiesta'));
  assert.equal(p.$('nuevatxt').value, 'comprar uvas');
  assert.equal(p.escribiendo.pop(), false, 'cierra el teclado');
});

test('la cuenta de Fin de año empieza aunque suene un temporizador, y sigue después de apagarlo', () => {
  const p = panel('2026-12-31T23:59:40', { cuentas: FIN, guardado: conTempo('2026-12-31T23:59:45') });
  p.pasa(6); assert.ok(p.alarma);
  p.pasa(5); assert.ok(p.seVe('fiesta') && p.seVe('sonando'));
  p.toca('sonando'); assert.ok(p.seVe('fiesta') && !p.alarma);
});

// ---------------------------------------------------------------- sensor de luz mudo (rama arreglo/luz-sensor-mudo)
test('un sensor que siempre da 0 no deja el panel a oscuras; cuando ve luz, se usa', () => {
  const p = panel('2026-12-22T10:00', { sensor: true });
  p.g.luzSensor(0); p.g.luzSensor(0);
  assert.ok(!p.seVe('marco')); assert.equal(p.js('LUZ.sensor'), false);
  p.g.luzSensor(100); assert.equal(p.js('LUZ.sensor'), true); assert.equal(p.guardado.luzConfiable, '1');
  p.g.luzSensor(1); p.pasa(7); assert.ok(p.seVe('marco'));
});

// ---------------------------------------------------------------- teclado
test('escribir una tarea: avisa al empezar, con cada tecla y al guardar', () => {
  const p = panel('2026-12-22T10:00');
  p.toca('agregar');
  assert.equal(p.escribiendo.pop(), true);
  p.escribiendo.length = 0; p.$('nuevatxt').dispara('input'); assert.deepEqual(p.escribiendo, [true]);
  p.$('nuevatxt').value = 'pan'; const antes = p.pedidos.length;
  p.toca('guardar');
  assert.equal(p.escribiendo.pop(), false);
  assert.equal(p.pedidos[antes].a, 'tarea_nueva');
});

test('guardar con Enter no deja la app esperando', () => {
  const p = panel('2026-12-22T10:00');
  p.toca('agregar'); p.$('nuevatxt').value = 'pan';
  const nueva = p.$('nueva'), txt = p.$('nuevatxt');
  Object.defineProperty(txt, 'offsetHeight', { get: () => nueva.style.display === 'none' ? 0 : 30 });
  txt.dispara('keyup', { keyCode: 13 });
  assert.equal(p.escribiendo.pop(), false);
});

test('cancelar, atrás, enviar el toque y cerrar su hoja también avisan', () => {
  const p = panel('2026-12-22T10:00');
  const fin = que => { assert.equal(p.escribiendo.pop(), false, que); p.escribiendo.length = 0; };
  p.toca('agregar'); p.toca('cancelar'); fin('cancelar');
  p.toca('agregar'); p.g.atras(); fin('atrás');
  p.toca('abrirToque'); p.hacer('para:0'); p.$('toquetxt').focus(); p.$('toquetxt').value = 'hola'; p.toca('toqueEnviar'); fin('enviar');
  p.toca('abrirToque'); p.$('toquetxt').focus(); p.toca('cerrarToque'); fin('cerrar');
  p.toca('abrirToque'); p.$('toquetxt').focus(); p.g.atras(); fin('atrás en la hoja');
});

test('con una app que no tiene el aviso nuevo, la página funciona igual', () => {
  const p = panel('2026-12-22T10:00', { appVieja: true });
  p.toca('agregar'); p.$('nuevatxt').value = 'pan'; p.toca('guardar');
  assert.ok(!p.seVe('nueva'));
});

// ---------------------------------------------------------------- ¿se le puede creer al sensor de luz?
const VIO = { sensor: true, guardado: { luzConfiable: '1' } };
/** Pasan los segundos con la cámara midiendo `camara` cada 3 s (si está prendida). */
const conCamara = (p, seg, camara) => { for (let i = 0; i < seg; i++) { p.pasa(1); if (i % 3 === 0 && p.js('CAM.activa')) p.g.camara('luz', String(camara)); } };
const oscuro = p => p.seVe('marco') && p.$('marco').className === 'reloj';

test('sensor pegado en 0 de día: la cámara lo desmiente, vuelve el panel y se le quita la confianza guardada', () => {
  const p = panel('2026-12-22T10:00', VIO);
  p.g.luzSensor(200); p.g.luzSensor(0); p.pasa(7);
  assert.ok(oscuro(p)); assert.equal(p.js('CAM.activa'), true, 'de día la cámara sigue prendida para comprobar');
  conCamara(p, 30, 200); assert.ok(oscuro(p), 'no se apura');
  conCamara(p, 45, 200); assert.ok(!oscuro(p));
  assert.equal(p.js('LUZ.sensor'), false); assert.notEqual(p.guardado.luzConfiable, '1');
  conCamara(p, 600, 200); p.g.luzSensor(0); assert.ok(!oscuro(p), 'no parpadea');
  p.g.luzSensor(300); p.g.luzSensor(0); assert.ok(!oscuro(p), 'no se le vuelve a creer enseguida');
});

test('sensor mudo desde la madrugada: al amanecer la cámara lo desmiente', () => {
  const p = panel('2026-12-22T05:00', VIO);
  p.g.luzSensor(1); p.pasa(1); p.pasa(7); assert.ok(oscuro(p)); assert.equal(p.js('CAM.activa'), false);
  p.ahora = hora('2026-12-22T06:00'); p.pasa(1); assert.equal(p.js('CAM.activa'), true);
  conCamara(p, 90, 180); assert.ok(!oscuro(p));
});

test('cuarto oscuro de verdad de día: el reloj se queda, aunque el sensor calle horas', () => {
  const p = panel('2026-12-22T10:00', VIO);
  p.g.luzSensor(200); p.g.luzSensor(0);
  conCamara(p, 3 * 3600, 6);
  assert.ok(oscuro(p)); assert.equal(p.js('LUZ.sensor'), true); assert.equal(p.guardado.luzConfiable, '1');
  p.g.luzSensor(200); assert.ok(!oscuro(p));
});

test('sin cámara que pueda comprobar: el silencio largo a oscuras de día sí cuenta, uno corto no', () => {
  const p = panel('2026-12-22T10:00', VIO);
  p.g.camara('error', 'no hay');
  p.g.luzSensor(200); p.g.luzSensor(0);
  for (let i = 0; i < 50; i++) p.pasa(60);
  assert.ok(oscuro(p));
  for (let i = 0; i < 15; i++) p.pasa(60);
  assert.ok(!p.js('CAM.oscuro')); assert.equal(p.js('LUZ.sensor'), false);
});

test('silencio con luz: es normal, no se le quita la confianza', () => {
  const p = panel('2026-12-22T10:00', VIO);
  p.g.luzSensor(200); conCamara(p, 5 * 3600, 120);
  assert.equal(p.js('LUZ.sensor'), true); assert.equal(p.js('CAM.oscuro'), false);
});

test('de noche un sensor sano trabaja sin cámara, y nadie lo desmiente', () => {
  const p = panel('2026-12-22T20:59', VIO);
  p.g.luzSensor(100); p.ahora = hora('2026-12-22T21:00'); p.pasa(1);
  assert.equal(p.js('CAM.activa'), false); assert.ok(p.seVe('marco') || p.js('modoReloj()'));
  p.g.luzSensor(0); for (let i = 0; i < 400; i++) p.pasa(60);
  assert.equal(p.js('LUZ.sensor'), true);
});

test('después de una hora el sensor recupera la confianza si vuelve a ver luz', () => {
  const p = panel('2026-12-22T10:00', VIO);
  p.g.luzSensor(200); p.g.luzSensor(0); conCamara(p, 90, 200);
  p.ahora += 3600 * 1000; p.g.luzSensor(150);
  assert.equal(p.js('LUZ.sensor'), true); assert.equal(p.guardado.luzConfiable, '1');
});

test('la mano que toca la pantalla no cierra páginas ni cambia la foto; el gesto solo cambia de foto en el inicio', () => {
  const p = panel('2026-12-21T10:42'); p.js('var __n=0;siguienteFoto=function(){__n++;}');
  for (const pag of ['fechas', 'fotos', 'versiculo', 'casa', 'tareas']) { p.js(`ir("${pag}")`); p.g.camara('mano', '400'); assert.equal(p.js('PAG'), pag); }
  p.js('ir("inicio");ultimoDedo=+new Date()'); p.g.camara('mano', '400'); assert.equal(p.js('__n'), 0);
  p.js('ultimoDedo=0'); p.g.camara('mano', '400'); assert.equal(p.js('__n'), 1);
});

test('un asunto genérico no sale como título de la foto', () => {
  const p = panel('2026-12-21T10:42'), pie = t => p.js(`pieDe("f",{titulo:${JSON.stringify(t)}})`);
  for (const t of ['Fotos', 'foto ', 'Fwd: Fotos', '', 'Imágenes']) assert.equal(pie(t), '');
  assert.equal(pie('Fotos del parque'), 'Fotos del parque');
});

test('Lázaro: la respuesta sale, se va sola, se cierra con un toque y una vieja no aparece', () => {
  const p = panel('2026-12-21T10:42'), di = (o, hace) => p.g.lazaro(JSON.stringify(Object.assign({ hace: hace || 0 }, o)), p.ahora);
  di({ estado: 'oye' }); assert.ok(p.seVe('laz')); assert.match(p.$('laz').innerHTML, /Te oigo/);
  di({ estado: 'bien', dicho: 'qué hora es', resp: 'Son las 10:42 <b>' });
  assert.match(p.$('laz').innerHTML, /Son las 10:42 &lt;b&gt;/);
  p.pasa(9); p.g.pintarLaz(); assert.ok(p.seVe('laz'));
  p.pasa(3); p.g.pintarLaz(); assert.ok(!p.seVe('laz'), 'se va sola');
  di({ estado: 'bien', resp: 'Vieja' }, 60000); assert.ok(!p.seVe('laz'), 'al reconectar no repite la anterior');
  di({ estado: 'mal', resp: 'No te entendí' }); p.hacer('lazcerrar'); assert.ok(p.seVe('laz'), 'un toque que ya venía no la cierra'); p.pasa(1); p.hacer('lazcerrar'); assert.ok(!p.seVe('laz'));
  di({ estado: 'mal', resp: 'No te entendí' }, 40); assert.ok(!p.seVe('laz'), 'cerrada, no vuelve al reconectarse');
  di({ estado: 'bien', resp: 'Otra' }, 40); assert.ok(p.seVe('laz'), 'una nueva sí sale');
  di({ estado: 'espera', suena: ['Pasta'] }, 90000); assert.match(p.$('laz').innerHTML, /Pasta/);
  p.g.atras(); assert.ok(!p.seVe('laz'));
  di({ estado: 'oye' }); p.g.lazaro(null, p.ahora); assert.ok(!p.seVe('laz'), 'si se corta, no queda «Te oigo»');
  p.g.lazaro('roto', p.ahora); assert.ok(!p.seVe('laz'));
});

test('la mano o la penumbra no cierran la página ni hacen parpadear el brillo; apagar la luz sí, cuando ya nadie toca', () => {
  for (const camara of [false, true]) {
    const p = panel('2026-12-22T19:30', camara ? {} : VIO), luz = v => camara ? p.g.camara('luz', String(v)) : p.g.luzSensor(v);
    luz(camara ? 90 : 29); p.pasa(4); const b = p.brillo;
    p.g.hacer('go:fechas'); luz(1); p.pasa(1); p.pasa(1); luz(camara ? 90 : 29); p.pasa(8);
    assert.equal(p.js('PAG'), 'fechas', 'una mano de paso'); assert.ok(!p.seVe('marco')); if (!camara) assert.equal(p.brillo, b);
    luz(1); for (let i = 0; i < 40; i++) p.pasa(1);
    assert.equal(p.js('PAG'), 'fechas', 'está leyendo casi a oscuras');
    for (let i = 0; i < 25; i++) p.pasa(1);
    assert.ok(oscuro(p), 'ya nadie toca y sigue oscuro');
  }
});

const lazaro = (p, o, cuando) => p.g.lazaro(JSON.stringify(Object.assign({ estado: 'espera', hace: 0 }, o)), cuando || p.ahora);

test('Lázaro: una respuesta nueva se ve aunque le suene un temporizador, y al irse vuelve lo que suena', () => {
  const p = panel('2026-12-21T10:42');
  lazaro(p, { estado: 'bien', resp: 'Son las 10:42', suena: ['Pasta'] }); assert.match(p.$('laz').innerHTML, /10:42/);
  p.pasa(12); p.g.pintarLaz(); assert.match(p.$('laz').innerHTML, /Se acabó el tiempo: Pasta/);
  p.g.atras(); assert.ok(!p.seVe('laz'));
  lazaro(p, { estado: 'bien', resp: 'Son las 10:42', hace: 12000, listos: [{ n: 'Pasta', h: 1000 }] }); assert.ok(!p.seVe('laz'), 'la que ya cerraron no vuelve cuando deja de sonar');
  lazaro(p, { listos: [{ n: 'Pasta', h: 1000 }, { n: 'Arroz', h: 0 }] }); assert.match(p.$('laz').innerHTML, /Ya terminó: Pasta y Arroz/);
  lazaro(p, { listos: [{ n: 'Horno', h: 1900000 }] }); assert.ok(!p.seVe('laz'), 'pasada media hora ya no avisa');
});

test('Lázaro: la respuesta que esperó a que terminaran de escribir se alcanza a leer; una muy vieja no sale', () => {
  const p = panel('2026-12-21T10:42');
  lazaro(p, { estado: 'bien', resp: 'Son las 10:41' }, p.ahora - 50000); assert.ok(p.seVe('laz'));
  lazaro(p, { estado: 'bien', resp: 'Otra' }, p.ahora - 300000); assert.ok(!p.seVe('laz'));
  lazaro(p, { estado: 'oye' }, p.ahora - 50000); assert.ok(!p.seVe('laz'), 'ya no está oyendo');
});

test('Lázaro: de noche la respuesta sube el brillo para leerse y después vuelve a bajar', () => {
  const p = panel('2026-12-21T22:30'); p.g.entrarMarco(); assert.equal(p.brillo, 0.05);
  lazaro(p, { estado: 'bien', resp: 'Son las 10:30' }); assert.equal(p.brillo, 0.35);
  p.pasa(12); p.g.pintarLaz(); assert.equal(p.brillo, 0.05);
  lazaro(p, { listos: [{ n: 'Pasta', h: 0 }] }); assert.equal(p.brillo, 0.05, 'un aviso que se queda no alumbra el cuarto');
});

test('los temporizadores de Lázaro se ven aquí, y se van solos sin sonar en la tablet', () => {
  const p = panel('2026-12-21T10:42');
  lazaro(p, { tempos: [{ n: 'Arroz <b>', q: 65000, s: 1200 }] }); p.hacer('go:tiempo');
  assert.match(p.js('PAGINAS.tiempo().c'), /Arroz &lt;b&gt;/); assert.match(p.js('PAGINAS.tiempo().c'), /En Lázaro/);
  p.pasa(66); assert.ok(!p.alarma); assert.equal(p.js('LAZ.tempos.length'), 0); assert.doesNotMatch(p.js('PAGINAS.tiempo().c'), /En Lázaro/);
});

test('el temporizador libre: se escogen los minutos y arranca con esos', () => {
  const p = panel('2026-12-21T10:42'); p.hacer('go:tiempo');
  p.hacer('libre:5'); p.hacer('libre:1'); p.hacer('libre:1'); assert.match(p.js('PAGINAS.tiempo().c'), /Empezar 32 min/);
  p.hacer('ponlibre'); assert.equal(p.js('TEMPOS[0].min'), 32);
  for (let i = 0; i < 50; i++) p.hacer('libre:-5'); assert.equal(p.js('LIBRE'), 1);
});

test('si la tablet atrasa su hora, los temporizadores y los toques no quedan esperando', () => {
  const p = panel('2026-12-21T10:42'); p.hacer('go:tiempo'); p.hacer('pon:3'); p.pasa(2);
  const falta = p.js('TEMPOS[0].fin') - p.ahora;
  p.js('ULT_TIC+=3600000;TEMPOS[0].fin+=3600000;cambioPag+=3600000;ultimoToque+=3600000;tic()');
  assert.ok(Math.abs(p.js('TEMPOS[0].fin') - p.ahora - falta) < 1500); assert.ok(p.js('cambioPag') <= p.ahora && p.js('ultimoToque') <= p.ahora);
});

test('cerrar una capa cuenta como cambio de página: el segundo toque no pasa a lo de abajo', () => {
  for (const f of ['salirMarco', 'cerrarLaz', 'cerrarVer', 'cerrarObra', 'terminarFiesta', 'apagarTempo']) {
    const p = panel('2026-12-21T10:42'); p.js('cambioPag=0'); p.js(f + '()'); assert.equal(p.js('cambioPag'), p.ahora, f);
  }
});

test('un mensaje a medio escribir sigue ahí al volver; al responder otro se empieza en blanco', () => {
  const p = panel('2026-12-21T10:42'); p.g.abrirEscribir(); p.$('toquetxt').value = 'ya voy'; p.hacer('go:inicio');
  p.g.abrirEscribir(); assert.equal(p.$('toquetxt').value, 'ya voy');
  p.g.abrirEscribir({ para: ['Ana'] }); assert.equal(p.$('toquetxt').value, '');
});

test('la nueva obra espera a que se vaya la respuesta de Lázaro, y Lázaro queda por encima de ella', () => {
  const p = panel('2026-12-21T10:42'); lazaro(p, { estado: 'bien', resp: 'Hola' }); assert.ok(p.js('obraOcupado()'));
  const z = id => +HTML.match(new RegExp('#' + id + '\\{[^}]*z-index:(\\d+)'))[1];
  assert.ok(z('laz') > z('obra') && z('laz') < z('fiesta'));
});

test('el PIN se vence aunque alguien siga pasando por delante', () => {
  const p = panel('2026-12-21T10:42'); p.js('PAG="candado";PIN=pinNuevo()');
  for (let i = 0; i < 32; i++) { p.pasa(1); p.g.camara('mov', '1'); }
  assert.notEqual(p.js('PAG'), 'candado');
});
