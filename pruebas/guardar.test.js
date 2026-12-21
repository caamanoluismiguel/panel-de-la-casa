/** Lo que se escribe o se toca en la tablet no se pierde ni se repite: la página contra el script, con una red que falla. */
const { casa, hora } = require('./arnes.js');
const { panel } = require('./pantalla.js');
const test = require('node:test'), assert = require('node:assert/strict');

// Para probar contra las versiones publicadas de verdad: SCRIPT_VIEJO=carpeta y APP_VIEJA=panel.html
const { SCRIPT_VIEJO, APP_VIEJA } = process.env;

/**
 * Una tablet conectada a un script. red: 'bien', 'sin' (no llega) o 'tarde' (llega y se guarda, pero la respuesta no vuelve).
 * viejo: el script no conoce los id de la tablet ni `hecha`, ni contesta `recibida` o `rechazo`.
 */
function equipo(o) {
  o = o || {};
  const c = casa({}, { ahora: o.ahora || '2026-12-22T10:00', google: o.viejo && SCRIPT_VIEJO || undefined });
  const e = { c: c, red: 'bien', pedidos: [] };
  e.pide = (a, b) => {
    const q = Object.assign({ k: 'k'.repeat(64), a: a }, b);
    if (o.viejo) { if (a === 'tarea_nueva') delete q.id; delete q.hecha; }
    c.ahora = e.p ? e.p.ahora : c.ahora;
    const r = c.correr('doGet({parameter:' + JSON.stringify(q) + '})');
    if (o.viejo) { delete r.recibida; delete r.rechazo; }
    return r;
  };
  e.enciende = guardado => {
    e.p = panel(new Date(c.ahora - 5 * 3600000).toISOString().slice(0, 19), { guardado: guardado, html: o.html, appVieja: true, tareas: c.leer('TAREAS') || [] });
    e.p.ahora = c.ahora;
  };
  e.atiende = () => {
    for (let n = 0; n < 20; n++) {
      const x = e.p.pedidos.find(y => /datos|tarea|sugerida|mensaje/.test(y.a));
      if (!x) return;
      e.pedidos.push(x.a);
      if (e.red === 'sin') { e.p.contesta(x, false, 'sin red'); continue; }
      const r = e.pide(x.a, x.b);
      if (e.red === 'tarde') e.p.contesta(x, false, 'timeout'); else e.p.contesta(x, true, r);
    }
  };
  e.corre = seg => { for (let i = 0; i < seg; i++) { e.p.corre(1); e.atiende(); } };
  e.escribe = t => { e.p.toca('agregar'); e.p.$('nuevatxt').value = t; e.p.toca('guardar'); };
  e.toca = (t, x) => e.p.g.accion(x ? 'tarea_borrar' : 'tarea_marcar', { id: e.p.tareas().find(y => y.texto === t).id });
  e.enScript = () => (c.leer('TAREAS') || []).map(t => t.texto + (t.hecha ? ' ✓' : ''));
  e.enTablet = () => e.p.tareas().map(t => t.texto + (t.hecha ? ' ✓' : ''));
  e.enciende({});
  e.atiende();
  return e;
}
const DOS = [['script nuevo', {}], ['script viejo', { viejo: true }]];

for (const [cual, o] of DOS) {
  test(cual + ': una consulta que estaba en camino no borra la tarea recién escrita', () => {
    const e = equipo(o);
    e.p.g.cargar();
    const vieja = e.p.pedidos.find(x => x.a === 'datos'), datos = e.pide('datos', {});
    e.escribe('pan');
    e.p.contesta(vieja, true, datos);
    assert.deepEqual(e.enTablet(), ['pan']);
    assert.match(e.p.lista(), /Guardando|Por guardar/);
    e.atiende();
    assert.deepEqual([e.enTablet(), e.enScript()], [['pan'], ['pan']]);
    assert.doesNotMatch(e.p.lista(), /Guardando|Por guardar/);
  });

  test(cual + ': respuestas cruzadas: la consulta vieja llega después de la confirmación', () => {
    const e = equipo(o);
    e.p.g.cargar();
    const vieja = e.p.pedidos.find(x => x.a === 'datos'), datos = e.pide('datos', {});
    e.escribe('pan');
    const alta = e.p.pedidos.find(x => x.a === 'tarea_nueva');
    e.p.contesta(alta, true, e.pide('tarea_nueva', alta.b));
    e.p.corre(1);
    e.p.contesta(vieja, true, datos);
    assert.deepEqual(e.enTablet(), ['pan']);
  });

  test(cual + ': sin red se queda "Por guardar", resiste un reinicio y se guarda sola una vez', () => {
    const e = equipo(o);
    e.red = 'sin'; e.escribe('pan'); e.corre(40);
    assert.deepEqual(e.enTablet(), ['pan']);
    assert.match(e.p.lista(), /Por guardar/);
    e.c.ahora = e.p.ahora; e.enciende(e.p.guardado);
    assert.deepEqual(e.enTablet(), ['pan'], 'después de reiniciar');
    assert.match(e.p.lista(), /Por guardar/);
    e.red = 'bien'; e.corre(200);
    assert.deepEqual([e.enTablet(), e.enScript()], [['pan'], ['pan']]);
    assert.doesNotMatch(e.p.lista(), /Por guardar/);
  });

  test(cual + ': se guardó pero la respuesta no volvió: no se repite', () => {
    const e = equipo(o);
    e.red = 'tarde'; e.escribe('pan'); e.corre(30);
    e.red = 'bien'; e.corre(200);
    assert.deepEqual([e.enTablet(), e.enScript()], [['pan'], ['pan']]);
  });

  test(cual + ': dos tareas iguales escritas a propósito son dos', () => {
    const e = equipo(o);
    e.red = 'tarde'; e.escribe('pan'); e.corre(2); e.escribe('pan'); e.corre(20);
    e.red = 'bien'; e.corre(300);
    assert.deepEqual([e.enTablet(), e.enScript()], [['pan', 'pan'], ['pan', 'pan']]);
  });

  test(cual + ': marcar, y marcar sin respuesta, no se devuelve', () => {
    const e = equipo(o);
    e.escribe('pan'); e.atiende();
    e.toca('pan'); e.atiende(); assert.deepEqual(e.enScript(), ['pan ✓']);
    e.toca('pan'); e.atiende(); assert.deepEqual(e.enScript(), ['pan']);
    e.red = 'tarde'; e.toca('pan'); e.corre(30);
    assert.deepEqual(e.enTablet(), ['pan ✓']);
    e.red = 'bien'; e.corre(200);
    assert.deepEqual([e.enTablet(), e.enScript()], [['pan ✓'], ['pan ✓']]);
  });

  test(cual + ': marcar y desmarcar seguido, antes de que salga', () => {
    const e = equipo(o);
    e.escribe('pan'); e.atiende();
    e.toca('pan'); e.toca('pan'); e.atiende(); e.corre(40);
    assert.deepEqual([e.enTablet(), e.enScript()], [['pan'], ['pan']]);
  });

  for (const red of ['sin', 'tarde']) {
    test(cual + ', red ' + red + ': marcar una tarea que todavía no se guarda', () => {
      const e = equipo(o);
      e.red = red; e.escribe('pan'); e.corre(3); e.toca('pan'); e.corre(20);
      assert.deepEqual(e.enTablet(), ['pan ✓']);
      e.red = 'bien'; e.corre(300);
      assert.deepEqual([e.enTablet(), e.enScript()], [['pan ✓'], ['pan ✓']]);
    });

    test(cual + ', red ' + red + ': borrar una tarea que todavía no se guarda; no vuelve', () => {
      const e = equipo(o);
      e.red = red; e.escribe('pan'); e.corre(3); e.toca('pan', true); e.corre(20);
      assert.deepEqual(e.enTablet(), []);
      e.red = 'bien'; e.corre(300);
      assert.deepEqual([e.enTablet(), e.enScript()], [[], []]);
      assert.equal(JSON.parse(e.p.guardado.porGuardar).length, 0);
    });

    test(cual + ', red ' + red + ': deshacer el borrado de una tarea sin guardar', () => {
      const e = equipo(o);
      e.red = red; e.escribe('pan'); e.corre(3); e.toca('pan', true); e.corre(2); e.p.toca('deshacer'); e.corre(10);
      assert.deepEqual(e.enTablet(), ['pan']);
      e.red = 'bien'; e.corre(300);
      assert.deepEqual([e.enTablet(), e.enScript()], [['pan'], ['pan']]);
    });
  }

  test(cual + ': con la lista llena se dice, no se insiste, y un toque vuelve a intentar', () => {
    const e = equipo(o);
    for (let i = 0; i < 40; i++) e.pide('tarea_nueva', { texto: 'tarea ' + i });
    e.corre(31);
    e.escribe('pan'); e.corre(5);
    assert.match(e.p.lista(), /lista está llena/i);
    e.pedidos.length = 0; e.corre(400);
    assert.ok(!e.pedidos.includes('tarea_nueva'), 'no insiste');
    assert.ok(e.enTablet().includes('pan'), 'pero no se pierde');
    e.toca('tarea 0', true); e.corre(8);
    e.toca('pan'); e.corre(5);
    assert.ok(e.enScript().includes('pan'));
    assert.doesNotMatch(e.p.lista(), /lista está llena/i);
  });

  test(cual + ': aceptar una sugerida sin red tampoco se pierde', () => {
    const e = equipo(o);
    e.p.js('D.sugeridas=[{id:"s1",texto:"Sacar la basura",para:"Leo",razon:""}]');
    e.red = 'sin'; e.p.g.accion('sugerida_aceptar', { id: 's1' }); e.corre(20);
    assert.deepEqual(e.enTablet(), ['Sacar la basura']);
    e.red = 'bien'; e.corre(200);
    assert.deepEqual(e.c.leer('TAREAS').map(t => [t.texto, t.para]), [['Sacar la basura', 'Leo']]);
  });
}

test('los reintentos se espacian: 5, 15, 60 s y después cada 3 minutos', () => {
  const e = equipo();
  e.red = 'sin'; e.escribe('pan'); e.atiende();
  const veces = [], t0 = e.p.ahora;
  let antes = JSON.parse(e.p.guardado.porGuardar)[0].n;
  for (let i = 0; i < 640; i++) { e.corre(1); const n = JSON.parse(e.p.guardado.porGuardar)[0].n; if (n !== antes) { veces.push((e.p.ahora - t0) / 1000); antes = n; } }
  assert.deepEqual(veces, [5, 20, 80, 260, 440, 620]);
});

// el reintento tarde: la tarea se guardó, y antes de que la tablet lo sepa alguien la cambió desde el reloj
for (const [que, cambio, espera] of [
  ['la marcaron', (e, id) => e.pide('tarea_marcar', { id: id }), ['pan ✓']],
  ['la borraron', (e, id) => e.pide('tarea_borrar', { id: id }), []],
  ['la marcaron y pasó la medianoche', (e, id) => { e.pide('tarea_marcar', { id: id }); e.p.ahora = hora('2026-12-23T00:10'); e.c.ahora = e.p.ahora; e.c.correr('limpiarTareas_()'); }, []],
]) test('script nuevo, reintento tarde: ' + que + ' y no vuelve', () => {
  const e = equipo();
  e.red = 'tarde'; e.escribe('pan'); e.atiende(); e.red = 'sin'; e.corre(3);
  cambio(e, e.c.leer('TAREAS')[0].id);
  e.red = 'bien'; e.corre(300);
  assert.deepEqual([e.enScript(), e.enTablet()], [espera, espera]);
});

test('script: el id de la tablet se guarda, se repite sin duplicar y se revisa su forma', () => {
  const e = equipo(), id = 'tmjabc123xyz9';
  assert.equal(e.pide('tarea_nueva', { texto: 'pan', id: id }).recibida, id);
  assert.equal(e.pide('tarea_nueva', { texto: 'pan', id: id }).recibida, id);
  assert.deepEqual(e.c.leer('TAREAS').map(t => t.id), [id]);
  ['corto', 't<script>12345', 't' + 'a'.repeat(60), 'x12345678901'].forEach(malo => {
    const r = e.pide('tarea_nueva', { texto: 'malo', id: malo });
    assert.equal(r.rechazo.motivo, 'id'); assert.ok(!r.recibida);
  });
  assert.equal(e.c.leer('TAREAS').length, 1);
  for (let i = 0; i < 700; i++) e.c.props.TAREAS = '[]', e.pide('tarea_nueva', { texto: 'x', id: 'tmjabc' + String(i).padStart(20, '0') });
  assert.ok(Buffer.byteLength(e.c.props.TAREAS_IDS) < 8500);
});

test('script: marcar con hecha=1 o 0 deja ese estado; sin hecha cambia, como siempre', () => {
  const e = equipo(), id = e.pide('tarea_nueva', { texto: 'pan' }).tareas[0].id, hecha = b => e.pide('tarea_marcar', Object.assign({ id: id }, b)).tareas[0].hecha;
  assert.deepEqual([hecha({ hecha: '1' }), hecha({ hecha: '1' }), hecha({ hecha: '0' }), hecha({ hecha: '0' }), hecha(), hecha()],
    [true, true, false, false, true, false]);
});

test('app vieja con script nuevo: sin id ni hecha todo sigue como antes', () => {
  const e = equipo(), r = e.pide('tarea_nueva', { texto: 'pan', para: 'Leo' });
  assert.match(r.tareas[0].id, /^[0-9a-f]{8}$/); assert.equal(r.tareas[0].para, 'Leo'); assert.ok(!r.recibida);
  assert.equal(e.pide('tarea_nueva', { texto: 'pan' }).tareas.length, 2);
  for (let i = 0; i < 40; i++) e.pide('tarea_nueva', { texto: 'x' + i });
  const lleno = e.pide('tarea_nueva', { texto: 'no cabe' });
  assert.equal(lleno.tareas.length, 40); assert.equal(lleno.error, undefined);
});

test('app vieja de verdad con script nuevo', { skip: APP_VIEJA ? false : 'falta APP_VIEJA' }, () => {
  const e = equipo({ html: APP_VIEJA });
  e.escribe('pan'); e.atiende(); e.toca('pan'); e.atiende();
  assert.deepEqual([e.enTablet(), e.enScript()], [['pan ✓'], ['pan ✓']]);
  e.toca('pan', true); e.corre(8);
  assert.deepEqual([e.enTablet(), e.enScript()], [[], []]);
});

test('escribir antes de que llegue el primer dato no se pierde', () => {
  const p = panel('2026-12-22T10:00', {});
  p.js('D=null');
  p.toca('agregar'); p.$('nuevatxt').value = 'pan'; p.toca('guardar');
  assert.equal(p.tareas()[0].texto, 'pan');
});

// En Android 4.0 localStorage se queda en la memoria si la app no dice en qué carpeta guardarlo (WebSettings.cpp, setLocalStorageDatabasePath)
test('la app guarda localStorage en el disco: lo pendiente resiste un reinicio de verdad', () => {
  const java = require('node:fs').readFileSync(require('node:path').join(__dirname, '../android/src/casa/panel/MainActivity.java'), 'utf8');
  const carpeta = java.indexOf('setDatabasePath('), carga = java.indexOf('web.loadUrl("file:');
  assert.ok(carpeta > 0 && carpeta < carga);
});

test('Hecha: se tacha solo cuando el script confirma, lo dice y se puede deshacer', () => {
  const e = equipo(); e.escribe('pan'); e.corre(2);
  const id = e.p.tareas()[0].id, fila = () => e.p.lista();
  assert.match(fila(), new RegExp('<button class="b he" data-a="tic:' + id + '">Ya la hice</button>'));
  e.p.hacer('tic:' + id);
  assert.match(fila(), /Guardando…/); assert.doesNotMatch(fila(), /class="t d/); assert.doesNotMatch(e.p.aviso(), /^Hecha/);
  e.atiende();
  assert.match(fila(), /class="t d/); assert.equal(e.p.aviso(), 'Hecha: pan');
  assert.deepEqual(e.enScript(), ['pan ✓']);
  e.corre(60);
  assert.match(fila(), /class="t d/, 'sigue a la vista'); assert.match(fila(), />Deshacer</);
  e.p.hacer('tic:' + id); e.atiende();
  assert.deepEqual(e.enScript(), ['pan']); assert.equal(e.p.aviso(), 'Otra vez pendiente: pan'); assert.doesNotMatch(fila(), /class="t d/);
});

test('Hecha sin red: no se ve tachada, avisa y se guarda sola al volver', () => {
  const e = equipo(); e.escribe('pan'); e.corre(2);
  e.red = 'sin'; e.p.hacer('tic:' + e.p.tareas()[0].id); e.atiende();
  assert.match(e.p.aviso(), /Todavía no quedó guardado: pan/ );
  assert.doesNotMatch(e.p.lista(), /class="t d/); assert.match(e.p.lista(), /Por guardar|Guardando/);
  e.red = 'bien'; e.corre(120);
  assert.deepEqual(e.enScript(), ['pan ✓']); assert.match(e.p.lista(), /class="t d/);
});

test('la que marcó un reloj dice quién, en los dos diseños del inicio y en Tareas', () => {
  const ts = [{ id: 'a1', texto: 'pan', para: 'Leo', hecha: true, por: 'Ana' }, { id: 'a2', texto: 'luz', para: 'Leo', hecha: true, por: 'Panel' }, { id: 'a3', texto: 'agua', para: 'Leo' }];
  for (const guardado of [{}, { vistaH: 'true' }]) {
    const p = panel('2026-12-22T10:00', { tareas: ts, guardado: guardado });
    p.$('hoy').clientHeight = 500; p.g.pintar();
    for (const h of [p.$('lista').innerHTML, p.lista()]) {
      assert.match(h, /La marcó Ana/); assert.doesNotMatch(h, /La marcó Panel/);
      assert.equal(h.match(/>Deshacer</g).length, 2); assert.match(h, /data-a="tic:a3">Ya la hice<\/button>/);
    }
  }
});

test('una tarea que ya borraron en otra parte no se anuncia como hecha', () => {
  const e = equipo(); e.escribe('pan'); e.corre(2);
  const id = e.p.tareas()[0].id;
  e.pide('tarea_borrar', { id: id }); e.p.hacer('tic:' + id); e.atiende();
  assert.match(e.p.aviso(), /ya no está en la lista: pan/);
});
