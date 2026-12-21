/** La lógica de android/assets/panel.html en node:vm, con una página de mentiras (no prueba cómo se ve). */
process.env.TZ = 'America/Bogota';
const test = require('node:test'), assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const { hora } = require('./arnes.js');

const HTML = fs.readFileSync(path.join(__dirname, '../android/assets/panel.html'), 'utf8');
const JS = new vm.Script(HTML.match(/<script>([\s\S]*)<\/script>/)[1], { filename: 'panel.html' });

function panel(cuando, o) {
  o = o || {};
  const p = { ahora: hora(cuando), brillo: null, alarma: false, musica: '', escribiendo: [], guardado: Object.assign({}, o.guardado) };
  const elementos = {}, cbs = [];
  const elemento = () => {
    const oyentes = {};
    return { style: {}, className: '', innerHTML: '', value: '', offsetHeight: 10, firstChild: { style: {} }, parentNode: { style: {} },
      getAttribute: () => null, setAttribute() {}, getElementsByTagName: () => [],
      addEventListener: (t, f) => { (oyentes[t] = oyentes[t] || []).push(f); },
      dispara(t, ev) { if (this['on' + t]) this['on' + t](ev || {}); (oyentes[t] || []).forEach(f => f.call(this, ev || {})); },
      focus() { this.dispara('focus'); }, blur() { this.dispara('blur'); } };
  };
  p.$ = id => elementos[id] || (elementos[id] = elemento());
  class Fecha extends Date {
    constructor(...a) { if (a.length) super(...a); else super(p.ahora); }
    static now() { return p.ahora; }
  }
  const datos = { actualizado: new Date(p.ahora).toISOString(), personas: ['Ana', 'Leo'], tareas: [], mensajes: [], fotos: [], cuentas: o.cuentas || [] };
  const Panel = { pedir: (a, params, id) => cbs.push({ a: a, id: id }), ultimo: () => JSON.stringify(datos), version: () => '1|prueba',
    brillo: v => { p.brillo = v; }, alarma: s => { p.alarma = s; }, alarmaSonando: () => p.alarma, musica: m => { p.musica = m; },
    hayLuz: () => !!o.sensor };
  if (!o.appVieja) Panel.escribiendo = si => p.escribiendo.push(si);
  const g = { Date: Fecha, console: console, Panel: Panel, location: { hash: '' }, innerWidth: 1280, innerHeight: 800,
    document: { getElementById: p.$, body: { className: '' }, addEventListener() {} },
    localStorage: { getItem: k => k in p.guardado ? p.guardado[k] : null, setItem: (k, v) => { p.guardado[k] = String(v); } },
    setInterval: () => 1, setTimeout: () => 1, clearInterval() {}, clearTimeout() {} };
  g.window = g;
  vm.createContext(g); JS.runInContext(g);
  p.g = g; p.pedidos = cbs;
  p.js = s => vm.runInContext(s, g);
  p.pasa = seg => { p.ahora += seg * 1000; g.tic(); };
  p.seVe = id => p.$(id).style.display === 'block';
  p.toca = id => p.$(id).onclick({ stopPropagation() {} });
  return p;
}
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
  p.g.camara('luz', '5');
  assert.equal(p.brillo, 0.9); assert.ok(!p.seVe('marco'));
  p.toca('fiesta');
  assert.ok(p.seVe('marco')); assert.equal(p.brillo, 0.05);
  p = panel('2026-12-24T09:00', { cuentas: HOY, sensor: true, guardado: { luzConfiable: '1' } });
  p.g.luzSensor(200); p.g.luzSensor(1);
  assert.equal(p.brillo, 0.9); assert.ok(!p.seVe('marco'));
});

for (const [que, abrir, cerrar] of [['escribiendo una tarea', 'agregar', 'cancelar'], ['con la hoja del toque abierta', 'abrirToque', 'cerrarToque'],
  ['con la hoja del temporizador abierta', 'abrirTempo', 'cerrarTempo']]) {
  test('la fiesta no interrumpe a alguien ' + que + '; empieza al terminar', () => {
    const p = panel('2026-12-24T06:59:50', { cuentas: HOY });
    p.toca(abrir); p.pasa(20);
    assert.ok(!p.seVe('fiesta'));
    p.toca(cerrar); p.pasa(1);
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
  p.g.luzSensor(1); assert.ok(p.seVe('marco'));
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
  p.toca('abrirToque'); p.$('toquetxt').focus(); p.$('toquetxt').value = 'hola'; p.toca('toqueEnviar'); fin('enviar');
  p.toca('abrirToque'); p.$('toquetxt').focus(); p.toca('cerrarToque'); fin('cerrar');
  p.toca('abrirToque'); p.$('toquetxt').focus(); p.g.atras(); fin('atrás en la hoja');
});

test('con una app que no tiene el aviso nuevo, la página funciona igual', () => {
  const p = panel('2026-12-22T10:00', { appVieja: true });
  p.toca('agregar'); p.$('nuevatxt').value = 'pan'; p.toca('guardar');
  assert.ok(!p.seVe('nueva'));
});
