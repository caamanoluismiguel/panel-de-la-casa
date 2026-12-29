/**
 * Toca botones al azar, como lo haría la familia, y mira que nada falle: errores, páginas que se cierran solas,
 * textos encimados y botones que no hacen nada. Los toques van con su demora real de Android 4.0 (300 ms).
 *   PLAYWRIGHT=carpeta/de/playwright node pruebas/dedos.js [segundos]
 */
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const PANEL = 'file://' + path.join(__dirname, '../android/assets/panel.html');
const hasta = Date.now() + (+process.argv[2] || 40) * 1000;
function azar(s) { return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; }
(async () => {
  const nav = await chromium.launch(), fallas = new Map(); let toques = 0, semilla = 0;
  const una = async n => {
    const r = azar(n * 7919 + 1), vert = n % 2, c = await nav.newContext({ viewport: vert ? { width: 533, height: 853 } : { width: 853, height: 533 }, hasTouch: true, timezoneId: 'America/Bogota', locale: 'es-CO' });
    const pag = await c.newPage(), pasos = []; const falla = t => { if (!fallas.has(t)) fallas.set(t, '#' + n + ' ' + pasos.slice(-6).join(' > ')); };
    pag.on('pageerror', e => falla('error ' + e.message));
    await pag.clock.install({ time: new Date(n % 5 === 4 ? '2026-12-21T21:30:00-05:00' : '2026-12-21T10:42:00-05:00') });
    await pag.route('**/lib/qrcode.js', r2 => r2.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, '../android/assets/lib/qrcode.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'ejemplo.js'), 'utf8') }));
    if (n % 3 === 0) await pag.addInitScript(() => localStorage.setItem('vista', 'grande'));
    await pag.goto(PANEL); await pag.clock.runFor(3500);
    for (let k = 0; k < 40 && Date.now() < hasta; k++) {
      const q = await pag.evaluate(x => {
        const l = [...document.querySelectorAll('[data-a]')].filter(e => { const b = e.getBoundingClientRect(); if (!b.width) return false; const X = b.left + b.width / 2, Y = b.top + b.height / 2, p = document.elementFromPoint(X, Y); return p && e.contains(p); });
        if (!l.length) return null; const e = l[Math.floor(x * l.length)]; window.__e = e; window.__html = document.body.innerHTML;
        return { a: e.getAttribute('data-a'), pag: PAG, arg: ARG };
      }, r());
      if (!q) { falla('sin nada que tocar en ' + await pag.evaluate(() => PAG)); break; }
      pasos.push(q.a); toques++;
      const espera = 80 + Math.floor(r() * 120), llegan = r() < .4;
      await pag.evaluate(() => { const t = new Event('touchstart', { bubbles: true, cancelable: true }); __e.dispatchEvent(t); });
      await pag.clock.runFor(espera);
      await pag.evaluate(() => { __e.dispatchEvent(new Event('touchend', { bubbles: true, cancelable: true })); });
      if (llegan) await pag.evaluate(() => { EJ.datos.tareas.push({ id: 'n' + Math.random(), texto: 'Llegó otra', para: 'Ambos' }); if (EJ.datos.tareas.length > 14) EJ.datos.tareas.splice(6); cargar(); });
      await pag.clock.runFor(300);
      const vivo = await pag.evaluate(() => { const v = document.contains(__e); __e.click(); return v; });
      if (!vivo) falla('toque perdido (se repintó bajo el dedo) en ' + q.pag + ' ' + q.a.replace(/:.*/, ''));
      await pag.clock.runFor(500);
      const d = await pag.evaluate(() => ({ pag: PAG, arg: ARG, igual: document.body.innerHTML === __html, marco: enMarco }));
      if (d.igual && vivo && q.a !== 'eqlisto' && !/^(go|volver|para|de|npara|ncuando|filtro|album|tnombre|frase|pon)/.test(q.a)) falla('no hizo nada: ' + q.a.replace(/:.*/, '') + ' en ' + q.pag);
      // quieto unos segundos: la página no se va sola
      await pag.clock.runFor(1000 + Math.floor(r() * 9000));
      const z = await pag.evaluate(() => ({ pag: PAG, marco: enMarco, obra: OBRA.id }));
      if (z.pag !== d.pag) falla('se cerró sola: ' + d.pag + ' → ' + z.pag);
    }
    await c.close();
  };
  await Promise.all(Array.from({ length: 6 }, async () => { while (Date.now() < hasta) { const n = semilla++; await una(n).catch(e => fallas.set('prueba ' + e.message.split('\n')[0], n)); } }));
  await nav.close();
  console.log(toques + ' toques en ' + semilla + ' recorridos' + (fallas.size ? '\n' + [...fallas].map(f => f[0] + '   [' + f[1] + ']').join('\n') : '\nSin problemas'));
  process.exitCode = fallas.size ? 1 : 0;
})();
