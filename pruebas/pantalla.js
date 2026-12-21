/** Una página de mentiras para correr la lógica de panel.html en node:vm. No prueba cómo se ve. */
process.env.TZ = 'America/Bogota';
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const { hora } = require('./arnes.js');

const PANEL = path.join(__dirname, '../android/assets/panel.html');
const HTML = fs.readFileSync(PANEL, 'utf8');
const leidas = {};
const jsDe = f => leidas[f] || (leidas[f] = new vm.Script(fs.readFileSync(f, 'utf8').match(/<script>([\s\S]*)<\/script>/)[1], { filename: f }));

/** o: {cuentas, guardado: localStorage, sensor, appVieja, html: otra versión de la página, tareas} */
function panel(cuando, o) {
  o = o || {};
  const p = { ahora: hora(cuando), brillo: null, alarma: false, musica: '', escribiendo: [], guardado: Object.assign({}, o.guardado) };
  const elementos = {}, cbs = [], esperas = [];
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
  const datos = { actualizado: new Date(p.ahora).toISOString(), personas: ['Ana', 'Leo'], tareas: o.tareas || [], mensajes: [], fotos: [], cuentas: o.cuentas || [] };
  const Panel = { pedir: (a, params, id) => cbs.push({ a: a, b: JSON.parse(params), id: id }), ultimo: () => JSON.stringify(datos), version: () => '1|prueba',
    brillo: v => { p.brillo = v; }, alarma: s => { p.alarma = s; }, alarmaSonando: () => p.alarma, musica: m => { p.musica = m; },
    hayLuz: () => !!o.sensor };
  if (!o.appVieja) Panel.escribiendo = si => p.escribiendo.push(si);
  const g = { Date: Fecha, console: console, Panel: Panel, location: { hash: '' }, innerWidth: 1280, innerHeight: 800,
    document: { getElementById: p.$, body: { className: '' }, addEventListener() {} },
    localStorage: { getItem: k => k in p.guardado ? p.guardado[k] : null, setItem: (k, v) => { p.guardado[k] = String(v); } },
    setInterval: () => 1, clearInterval() {},
    setTimeout: (f, ms) => { esperas.push({ f: f, t: p.ahora + (ms || 0) }); return esperas.length; },
    clearTimeout: i => { if (esperas[i - 1]) esperas[i - 1].f = null; } };
  g.window = g;
  vm.createContext(g); jsDe(o.html || PANEL).runInContext(g);
  p.g = g; p.pedidos = cbs;
  p.js = s => vm.runInContext(s, g);
  p.pasa = seg => { p.ahora += seg * 1000; g.tic(); };
  /** Segundo a segundo, con los setTimeout y la consulta periódica (cada 30 s). */
  p.corre = seg => { for (let i = 0; i < seg; i++) {
    p.pasa(1);
    esperas.forEach(e => { if (e.f && e.t <= p.ahora) { const f = e.f; e.f = null; f(); } });
    if (Math.round(p.ahora / 1000) % 30 === 0) g.cargar();
  } };
  p.contesta = (pedido, ok, datos) => { cbs.splice(cbs.indexOf(pedido), 1); g.__resp(pedido.id, ok, typeof datos === 'string' ? datos : JSON.stringify(datos)); };
  p.tareas = () => JSON.parse(p.js('JSON.stringify(D.tareas)'));
  p.lista = () => p.$('lista').innerHTML;
  p.seVe = id => p.$(id).style.display === 'block';
  p.toca = id => p.$(id).onclick({ stopPropagation() {} });
  return p;
}

module.exports = { panel, HTML };
