/**
 * Saca una imagen de cada pantalla, con datos inventados, a la medida de la tablet (853 × 533).
 *   PLAYWRIGHT=carpeta/de/playwright node pruebas/capturas.js carpeta-de-salida [parte-del-nombre]
 * Un navegador de hoy no prueba cómo se ve ni qué tan rápido va en el WebView de Android 4.0: eso se mira en la tablet.
 */
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const PANEL = 'file://' + path.join(__dirname, '../android/assets/panel.html');
const [salida, solo] = process.argv.slice(2);
if (!salida) { console.error('Falta la carpeta de salida'); process.exit(1); }
fs.mkdirSync(salida, { recursive: true });

const FORMAS = { h: { width: 853, height: 533 }, v: { width: 533, height: 853 } };
const DIA = '2026-12-21T10:42:00-05:00', NOCHE = '2026-12-21T21:30:00-05:00';
const largo = 'Llevar al colegio la autorización firmada, las dos fotos y el dinero de la salida del viernes antes de las siete';
/** nombre: [antes de cargar, después de cargar, hora, localStorage]. Se ejecutan dentro de la página. */
const P = {
  'inicio': [], 'inicio-tarde': [, , '2026-12-21T15:05:00-05:00'], 'inicio-atardecer': [, , '2026-12-21T18:40:00-05:00'], 'inicio-noche': [, , NOCHE],
  'grande': [, , , { vista: 'grande' }], 'grande-noche': [, , NOCHE, { vista: 'grande' }],
  'inicio-tempo': [, () => { hacer('pon:10'); ocultarAviso(); }], 'grande-tempo': [, () => { hacer('pon:10'); ocultarAviso(); }, , { vista: 'grande' }],
  'inicio-sin-mensajes': [() => { EJ.datos.mensajes = []; EJ.datos.charla = []; }], 'grande-sin-mensajes': [() => { EJ.datos.mensajes = []; EJ.datos.charla = []; }, , , { vista: 'grande' }],
  'grande-verso-corto': [() => { EJ.datos.verso = { tema: 'Les ha nacido un Salvador, que es Cristo', cita: 'Lucas 2:10-11' }; EJ.datos.fotos.forEach(f => { f.titulo = 'Fotos'; }); }, , , { vista: 'grande' }],
  'lazaro-oye': [, () => lazaro('{"estado":"oye","hace":0}')], 'lazaro-piensa': [, () => lazaro('{"estado":"piensa","hace":0}')],
  'lazaro-clima': [, () => lazaro('{"estado":"bien","dicho":"qué clima hará mañana en bogotá","resp":"Mañana: 19° y 9°, lluvia ligera. 70 % de probabilidad","hace":0}')],
  'lazaro-clima-noche': [, () => lazaro('{"estado":"bien","dicho":"qué clima hará mañana en bogotá","resp":"Mañana: 19° y 9°, lluvia ligera. 70 % de probabilidad","hace":0}'), NOCHE],
  'lazaro-largo': [, () => lazaro('{"estado":"bien","dicho":"qué tareas hay para hoy","resp":"Para hoy: @@, @@, comprar pan","hace":0}'), , { vista: 'grande' }],
  'lazaro-ia': [, () => lazaro(JSON.stringify({ estado: 'bien', ia: true, dicho: 'por qué el cielo se ve azul de día y naranja cuando el sol se está escondiendo', resp: 'La luz del sol trae todos los colores y el aire desvía más el azul, por eso lo vemos por todo el cielo. Al atardecer la luz cruza más aire, el azul se queda en el camino y a los ojos les llega sobre todo el naranja y el rojo. Por eso los atardeceres con nubes altas se ven tan encendidos sobre la ciudad de Bogotá.', hace: 0 }))],
  'lazaro-mal': [, () => { hacer('go:casa'); lazaro('{"estado":"mal","dicho":"","resp":"No te entendí, ¿me repites?","hace":0}'); }],
  'lazaro-tiempos': [, () => { hacer('go:tiempo'); hacer('pon:10'); ocultarAviso(); lazaro('{"estado":"espera","hace":0,"tempos":[{"n":"Pasta","q":245000,"s":480}]}'); }],
  'lazaro-termino': [, () => lazaro('{"estado":"espera","hace":0,"listos":[{"n":"Arroz","h":60000}]}')],
  'lazaro-aviso': [, () => { hacer('go:casa'); avisar('Foto quitada de la tablet', 'ok', 'Deshacer', function () {}, 60000); lazaro('{"estado":"bien","dicho":"qué hora es","resp":"Son las 10:42 de la mañana","hace":0}'); }],
  'aviso-largo': [, () => avisar('La limpieza de las 10:30 no arrancó: la aspiradora no respondió. Mírala antes de volver a programarla porque puede estar dormida', 'no', 'Ver', function () {})],
  'lazaro-suena': [, () => lazaro('{"estado":"espera","suena":["Pasta"],"hace":0}')], 'lazaro-marco': [, () => { entrarMarco(); lazaro('{"estado":"bien","dicho":"a cómo está el dólar","resp":"Dólar: $3.387","hace":0}'); }],
  'primera-vez': [() => { EJ.red = false; }], 'primera-vez-grande': [() => { EJ.red = false; }, , , { vista: 'grande' }],
  'sin-fotos': [() => { EJ.datos.fotos = []; EJ.datos.dibujos = { lista: [] }; }], 'sin-tareas': [() => { EJ.datos.tareas = []; EJ.datos.sugeridas = []; }, () => hacer('go:tareas')],
  'inicio-largas': [() => { for (let i = 0; i < 9; i++) EJ.datos.tareas.unshift({ id: 'x' + i, texto: i % 2 ? '@@' : 'Tarea ' + i, para: i % 3 ? 'Ambos' : 'Tomás' }); }],
  'grande-largas': [() => { for (let i = 0; i < 9; i++) EJ.datos.tareas.unshift({ id: 'x' + i, texto: i % 2 ? '@@' : 'Tarea ' + i, para: i % 3 ? 'Ambos' : 'Tomás' }); }, , , { vista: 'grande' }],
  'tareas': [, () => hacer('go:tareas')], 'tareas-noche': [, () => hacer('go:tareas'), NOCHE],
  'tareas-largas': [() => { for (let i = 0; i < 9; i++) EJ.datos.tareas.unshift({ id: 'x' + i, texto: i % 2 ? '@@' : 'Tarea ' + i, para: i % 3 ? 'Ambos' : 'Tomás' }); }, () => hacer('go:tareas')],
  'tarea-guardando': [() => { EJ.mudo = { tarea_marcar: 1 }; }, () => hacer('tic:a2')], 'grande-guardando': [() => { EJ.mudo = { tarea_marcar: 1 }; }, () => hacer('tic:a2'), , { vista: 'grande' }],
  'tarea-hecha': [, () => { EJ.datos.tareas[1].hecha = true; hacer('tic:a2'); }], 'grande-hecha': [() => { EJ.datos.tareas.splice(2, 1); }, () => { EJ.datos.tareas[1].hecha = true; hacer('tic:a2'); }, , { vista: 'grande' }], 'tarea-borrada': [, () => { hacer('go:tareas'); hacer('del:a2'); }],
  'nueva': [, () => { hacer('go:nueva'); document.getElementById('nuevatxt').value = 'Llevar la flauta'; }], 'nueva-noche': [, () => hacer('go:nueva'), NOCHE],
  'mensajes': [, () => hacer('go:mensajes')], 'mensajes-noche': [, () => hacer('go:mensajes'), NOCHE], 'mensaje': [, () => hacer('lee:cch000002')], 'mensaje-correo': [, () => hacer('lee:mm1')],
  'mensajes-limpiar': [, () => { hacer('lee:mm1'); hacer('go:mensajes'); }], 'mensajes-limpio': [, () => { hacer('lee:mm1'); hacer('go:mensajes'); hacer('limpiarmsj'); }],
  'mensajes-estados': [() => { EJ.mudo = { charla_enviar: 1 }; }, () => { ['cuenta', 'mal', 'espera', 'lleno', 'datos', 'duda'].forEach((e, i) => MSJ.push({ id: 'zz00000' + i, de: i % 2 ? 'Sara' : 'Ana', para: ['Leo'], texto: 'Mensaje ' + (i + 1), t: +new Date(), sale: +new Date() + 9e3, est: e, n: 1, sig: +new Date() + 9e4, via: 'charla', hasta: +new Date() + 18e5, previo: '¿Ya vienes?' })); hacer('go:mensajes'); }],
  'escribir': [, () => hacer('escribir')], 'escribir-listo': [, () => { hacer('escribir'); hacer('para:2'); hacer('de:1'); }], 'escribir-papa': [, () => { hacer('escribir'); hacer('para:0'); hacer('de:0'); }],
  'escribir-espera': [, () => { hacer('escribir'); hacer('para:1'); hacer('de:1'); }], 'escribir-aviso': [, () => { hacer('escribir'); hacer('para:1'); hacer('de:0'); }],
  'enviando': [, () => { hacer('escribir'); hacer('para:0'); hacer('de:0'); hacer('frase:0'); }],
  'fotos': [, () => hacer('go:fotos')], 'fotos-noche': [, () => hacer('go:fotos'), NOCHE], 'dibujos': [, () => { hacer('go:fotos'); hacer('album:d'); }], 'ver-foto': [, () => { hacer('go:fotos'); hacer('ver:f1'); }], 'ver-dibujo': [, () => { hacer('go:fotos'); hacer('ver:d1'); }],
  'casa': [, () => hacer('go:casa')], 'casa-noche': [, () => hacer('go:casa'), NOCHE],
  'aspiradora': [, () => hacer('go:aspiradora')], 'aspiradora-noche': [, () => hacer('go:aspiradora'), NOCHE], 'aspiradora-cuenta': [, () => { hacer('go:aspiradora'); hacer('asp:limpiar'); }],
  'aspiradora-limpiando': [() => { EJ.asp = { codigo: 2, estado: 'Limpiando', m2: 14, minutos: 18, bateria: 81, carga: 1, filtro: 62, cepillo: 40, falla: '', potencia: 2 }; }, () => hacer('go:aspiradora')],
  'aspiradora-problema': [() => { EJ.asp = { codigo: 4, estado: 'Problema', m2: 4, minutos: 8, bateria: 71, carga: 1, filtro: 62, cepillo: 40, falla: 'Cepillo atascado', potencia: 1 }; }, () => hacer('go:aspiradora')],
  'aspiradora-muda': [() => { EJ.asp = null; }, () => hacer('go:aspiradora')], 'aspiradora-esperando': [, () => { hacer('go:aspiradora'); EJ.mudo = { aspiradora: 1 }; hacer('asp:encontrar'); }],
  'tiempo': [, () => { hacer('go:tiempo'); hacer('pon:10'); hacer('tnombre:1'); hacer('pon:30'); ocultarAviso(); }], 'tiempo-noche': [, () => hacer('go:tiempo'), NOCHE], 'sonando': [, () => sonarTempo({ n: 'Arroz', min: 15 })],
  'wifi': [, () => { hacer('go:wifi'); hacer('eq:6'); }], 'wifi-noche': [, () => hacer('go:wifi'), NOCHE], 'invitados': [, () => hacer('go:invitados')], 'invitados-noche': [, () => hacer('go:invitados'), NOCHE],
  'cielo': [, () => hacer('go:cielo')], 'cielo-foto': [, () => { VENT = { hay: true, titulo: 'Cielo estrellado al oriente', lineas: ['Tomada el martes, 22 de diciembre, 8:06 p. m.'], mirando: false, foto: '1797000000000.jpg' }; hacer('go:cielo'); }], 'ajustes-quitadas': [, () => { QUITADAS = ['f1', 'f2']; hacer('go:ajustes'); }], 'quitada': [, () => { hacer('go:fotos'); hacer('ver:f1'); hacer('quitarver'); }], 'cielo-ventana': [, () => { VENT = { hay: true, titulo: 'Está despejado. Saturno está bien arriba', lineas: ['41 estrellas en el último minuto.', '2 posibles meteoros'], mirando: true, claro: true, foto: 'data:image/gif;base64,R0lGODlhAQABAIAAABcYKwAAACwAAAAAAQABAAACAkQBADs=' }; ventT = +new Date(); hacer('go:cielo'); }, NOCHE], 'cielo-noche': [, () => hacer('go:cielo'), NOCHE], 'fechas': [, () => hacer('go:fechas')], 'fechas-noche': [, () => hacer('go:fechas'), NOCHE], 'versiculo': [, () => hacer('go:versiculo')],
  'ajustes': [, () => hacer('go:ajustes')], 'ajustes-noche': [, () => hacer('go:ajustes'), NOCHE], 'ajustes-version': [() => { EJ.version = { codigo: 9, nombre: '2026-12-21 10:00' }; }, () => hacer('go:ajustes')],
  'ajustes-bajando': [, () => { hacer('go:ajustes'); versionEstado({ fase: 'bajando', pct: 42, codigo: 9, nombre: '2026-12-21 10:00' }); }], 'ajustes-lista': [, () => { hacer('go:ajustes'); versionEstado({ fase: 'lista', codigo: 9, nombre: '2026-12-21 10:00' }); }],
  'ajustes-no-instalo': [, () => { hacer('go:ajustes'); versionEstado({ fase: 'lista', codigo: 9, nombre: '2026-12-21 10:00', error: 'No se instaló. Puedes intentarlo otra vez.', pagina: true }); }],
  'ajustes-error': [, () => { hacer('go:ajustes'); versionEstado({ fase: 'error', error: 'No hay espacio en la tablet: faltan 3 MB', pagina: true }); }],
  'candado-crear': [() => { EJ.candado(false, ''); }, () => { hacer('go:candado'); hacer('pin:1'); hacer('pin:2'); }],
  'candado-entrar': [() => { EJ.candado(true, 'mal'); }, () => { hacer('go:candado'); '1234'.split('').forEach(n => hacer('pin:' + n)); hacer('pin:1'); PIN.nota = 'Demasiados intentos. Espera 5 min'; pintar(); }],
  'candado-noche': [() => { EJ.candado(true, ''); }, () => { hacer('go:candado'); hacer('pin:1'); }, NOCHE],
  'candado-menu': [() => { EJ.candado(true, 'ok'); }, () => { hacer('go:candado'); '1234'.split('').forEach(n => hacer('pin:' + n)); }],
  'candado-ajustes': [() => { EJ.candado(true, ''); }, () => hacer('go:ajustes')],
  'franja-candado': [() => { EJ.candado(false, ''); }],
  'franja-equipo': [], 'franja-version': [() => { EJ.version = { codigo: 9, nombre: '2026-12-21 10:00' }; }, () => { EQNUEVO = ''; pintar(); }],
  'franja-bateria': [, () => { BAT.mal = true; BAT.txt = 'La tablet está a 46,2 °C. Desconéctala y revisa que no esté abombada.'; pintar(); }],
  'sin-conexion': [, () => { EJ.red = false; CONEX.fallas = 3; CONEX.bien -= 6e5; pintar(); }], 'script-viejo': [() => { delete EJ.datos.api; delete EJ.datos.ninos; delete EJ.datos.charla; }, () => { hacer('escribir'); hacer('para:0'); }],
  'marco-foto': [, () => entrarMarco(), , { vista: 'grande' }], 'marco-lejos': [, () => entrarMarco()], 'marco-lejos-calmado': [() => { EJ.datos.mensajes = []; EJ.datos.charla = []; }, () => entrarMarco()], 'marco-noche': [, () => entrarMarco(), NOCHE],
  'obra': [() => { EJ.datos.dibujos.nuevo = { id: 'd1', titulo: 'Un dinosaurio en bicicleta', nino: 'Tomás', fecha: '2026-11-02', tecnica: 'Colores sobre papel' }; }],
  'fiesta': [() => { EJ.datos.cuentas[0] = { nombre: 'Cumpleaños de Sara', dias: 0 }; }], 'fiesta-cuenta': [() => { EJ.datos.cuentas = [{ nombre: 'Fin de año', dias: 0 }]; }, , '2026-12-31T23:59:50-05:00'],
};

(async () => {
  const nav = await chromium.launch(), fallas = [];
  const una = async (nombre, forma) => {
    const [antes, despues, cuando, guardado] = P[nombre], arch = forma + '-' + nombre;
    const c = await nav.newContext({ viewport: FORMAS[forma], deviceScaleFactor: 1.5, hasTouch: true, timezoneId: 'America/Bogota', locale: 'es-CO' });
    const pag = await c.newPage();
    pag.on('pageerror', e => fallas.push(arch + ': ' + e.message));
    await pag.clock.install({ time: new Date(cuando || DIA) });
    const g = Object.assign({}, nombre === 'franja-equipo' ? {} : { avisados: '{"aa:bb:cc:00:00:07":1}' }, guardado);
    await pag.addInitScript(g => { for (const k in g) localStorage.setItem(k, g[k]); }, g);
    const texto = f => f ? '(' + f.toString().split('@@').join(largo) + ')();' : '';
    // los datos de ejemplo van antes del código de la página, que los pide apenas arranca
    await pag.route('**/lib/qrcode.js', async r => r.fulfill({ contentType: 'text/javascript', body:
      fs.readFileSync(path.join(__dirname, '../android/assets/lib/qrcode.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'ejemplo.js'), 'utf8') + '\n' + texto(antes) }));
    await pag.goto(PANEL);
    await pag.clock.runFor(1500);
    if (despues) { await pag.evaluate(texto(despues)); await pag.clock.runFor(300); }
    await pag.waitForTimeout(60);
    // nada se sale de lado, ni hay botones de menos de 52 px, ni textos cortados en los botones
    const mal = await pag.evaluate(() => {
      const r = [], W = innerWidth, H = innerHeight;
      document.querySelectorAll('[data-a]').forEach(e => {
        const b = e.getBoundingClientRect(); if (!b.width) return;
        const n = (e.textContent || e.id).trim().slice(0, 30);
        if (b.height < 51.5 || b.width < 51.5) r.push('chico ' + Math.round(b.width) + '×' + Math.round(b.height) + ' ' + n);
        if (b.right > W + 1 || b.left < -1) r.push('se sale ' + n);
        if (e.className.split(' ').indexOf('b') >= 0 && e.scrollWidth > e.clientWidth + 1) r.push('cortado ' + n);
      });
      const l = document.getElementById('lista'), h = document.getElementById('hoy').getBoundingClientRect();
      if (h.height && l.getBoundingClientRect().bottom > h.bottom) r.push('la lista no cabe');
      // ningún texto encima de otro, ni tapado por otra cosa
      const t = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) {
        const n = w.currentNode, p = n.parentElement; if (!n.textContent.trim() || !p.offsetWidth || /SCRIPT|STYLE/.test(p.tagName)) continue;
        const g = document.createRange(); g.selectNodeContents(n);
        let x0 = 0, y0 = 0, x1 = W, y1 = H;
        for (let a = p; a && a !== document.body; a = a.parentElement) { const c = getComputedStyle(a); if (c.overflow !== 'visible' || c.overflowY !== 'visible') { const b = a.getBoundingClientRect(); x0 = Math.max(x0, b.left); y0 = Math.max(y0, b.top); x1 = Math.min(x1, b.right); y1 = Math.min(y1, b.bottom); } }
        for (const b of g.getClientRects()) {
          const q = { l: Math.max(b.left, x0), t: Math.max(b.top, y0) + 3, r: Math.min(b.right, x1), b: Math.min(b.bottom, y1) - 3, p, n: n.textContent.trim().slice(0, 25) };
          if (q.r - q.l < 4 || q.b - q.t < 4) continue;
          const e = document.elementFromPoint((q.l + q.r) / 2, (q.t + q.b) / 2); if (!e) continue;
          if (p.contains(e) || e.contains(p)) t.push(q);
          else if (!e.closest('.ov,#marco,#aviso,#laz')) r.push('tapado «' + q.n + '» por ' + (e.id || e.className || e.tagName));
        }
      }
      for (let i = 0; i < t.length; i++) for (let j = 0; j < i; j++) { const a = t[i], b = t[j];
        if (a.p !== b.p && !a.p.closest('#laz') === !b.p.closest('#laz') && Math.min(a.r, b.r) - Math.max(a.l, b.l) > 3 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 3) r.push('encima «' + a.n + '» de «' + b.n + '»'); }
      return r;
    });
    mal.forEach(m => fallas.push(arch + ': ' + m));
    await pag.screenshot({ path: path.join(salida, arch + '.png') });
    await c.close();
  };
  const cola = [];
  for (const n in P) for (const f in FORMAS) if (!solo || (f + '-' + n).includes(solo)) cola.push([n, f]);
  const total = cola.length;
  await Promise.all(Array.from({ length: 6 }, async () => { while (cola.length) { const [n, f] = cola.shift(); await una(n, f).catch(e => fallas.push(f + '-' + n + ': ' + e.message)); } }));
  await nav.close();
  console.log(total + ' imágenes en ' + salida + (fallas.length ? '\n' + fallas.join('\n') : '\nSin problemas'));
})();
