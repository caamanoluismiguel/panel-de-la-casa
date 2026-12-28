/** Datos inventados para ver la pantalla en el computador (window.EJEMPLO). Los usa capturas.js; no van en la app. */
(function () {
  var H = 3600000, ahora = +new Date(), t = 'https://example.invalid/';
  function dia(n) { var d = new Date(ahora + n * 24 * H); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  /* un cuadro de color hace de foto */
  function foto(n) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), col = ['#7FA8B8', '#C99A6B', '#8DA37A', '#B88A9E', '#8E93B8', '#C7B26A'];
    c.width = 640; c.height = n % 2 ? 480 : 420; x.fillStyle = col[n % 6]; x.fillRect(0, 0, 640, 480);
    x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.arc(480, 130, 60, 0, 7); x.fill();
    x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.moveTo(0, 480); x.lineTo(210, 210); x.lineTo(400, 400); x.lineTo(500, 300); x.lineTo(640, 480); x.fill();
    return c.toDataURL('image/png');
  }
  var E = window.EJ = window.EJ || {};
  E.datos = {
    api: 2, actualizado: new Date(ahora).toISOString(), alias: 'casa+panel@example.com', personas: ['Ana', 'Leo'], ninos: ['Sara', 'Tomás'],
    clima: { temp: 16, desc: 'Parcialmente nublado', dias: [{ nombre: 'hoy', max: 19, min: 8, lluvia: 40, desc: 'Lluvia ligera' }, { nombre: 'martes', max: 20, min: 9, lluvia: 10, desc: 'Sol y nubes' }, { nombre: 'miércoles', max: 18, min: 9, lluvia: 70, desc: 'Lluvia' }] },
    trm: { valor: 3912.4, cambio: -12 }, accion: { simbolo: 'NTSK', nombre: 'Netskope', precio: 124.35, pct: 1.2 },
    verso: { cita: 'Lucas 2:10-11', tema: 'Buenas noticias de gran gozo', texto: 'No tengan miedo. Miren que les traigo buenas noticias que serán motivo de mucha alegría para todo el pueblo.' },
    cuentas: [{ nombre: 'Nochebuena', dias: 3 }, { nombre: 'Fin de año', dias: 10 }, { nombre: 'Cumpleaños de Sara', dias: 24 }],
    cielo: { linea: 'Gibosa creciente 93 % · Saturno al suroeste (alto) · Júpiter al este (bajo)', sol: 'Sale a las 6:01 a. m. y se pone a las 5:50 p. m.',
      eventos: [{ t: ahora + 6 * H, f: ahora + 8 * H, hora: '7:14 p. m.', dia: 'hoy', corto: 'Pasa la Estación Espacial', texto: 'Pasa la Estación Espacial, del noroeste al sureste, durante 5 minutos' }, { t: ahora + 50 * H, f: ahora + 60 * H, hora: '', dia: 'miércoles', corto: 'Luna llena', texto: 'Luna llena' }] },
    tareas: [{ id: 'a1', texto: 'Llevar la flauta', para: 'Sara' }, { id: 'a2', texto: 'Comprar pan y leche', para: 'Ana' }, { id: 'a3', texto: 'Pagar el recibo de la luz', para: 'Ambos' }, { id: 'a4', texto: 'Regar las matas', para: 'Tomás', hecha: true, por: 'Ana' },
      { id: 'a5', texto: 'Sacar el reciclaje', para: 'Leo', desde: dia(1) }, { id: 'a6', texto: 'Cambiar el bombillo del corredor', para: 'Leo', desde: 'despues' }],
    sugeridas: [{ id: 's1', texto: 'Sacar la basura', para: 'Leo', razon: 'todos los lunes' }],
    mensajes: [{ id: 'm1', de: 'Leo', asunto: 'Llego tarde', texto: 'Hoy salgo a las 7. Empiecen a comer sin mí y me guardan un poco.', fecha: '10:32' }],
    charla: [{ id: 'ch000001', de: 'Tomás', para: ['Ana', 'Leo'], texto: '¿Puedo ver televisión?', t: ahora - 3 * H, rec: { Ana: ahora - 2.9 * H, Leo: ahora - 2.8 * H }, ent: {}, resp: 'ch000002' },
      { id: 'ch000002', de: 'Ana', para: ['Tomás'], texto: 'Sí, media hora', t: ahora - 2.7 * H, re: 'ch000001', rec: {}, ent: {} },
      { id: 'ch000003', de: 'Sara', para: ['Leo'], texto: '¿Cuándo llegas?', t: ahora - 0.2 * H, rec: { Leo: ahora - 0.1 * H }, ent: {} },
      { id: 'ch000004', de: 'Ana', para: ['Leo'], texto: 'Trae pan, por favor', t: ahora - 0.05 * H, rec: {}, ent: {} }],
    fotos: ['Paseo a la laguna', 'Domingo en el parque', '', 'Los primos', 'Galletas', 'Caminata', 'El perro de la vecina', 'Montaña', 'Lluvia', 'Cometas', 'Playa'].map(function (x, i) { return { id: 'f' + i, titulo: x }; }),
    dibujos: { lista: [{ id: 'd0', titulo: 'La casa con sol', nino: 'Sara', fecha: '2026-12-10' }, { id: 'd1', titulo: 'Un dinosaurio en bicicleta', nino: 'Tomás', fecha: '2026-11-02' }, { id: 'd2', titulo: 'Mi familia', nino: 'Sara', fecha: '2026-10-15' }] }
  };
  E.asp = { codigo: 7, estado: 'Carga completa', m2: 0, minutos: 0, bateria: 100, carga: 3, filtro: 62, cepillo: 12, falla: '', potencia: 1 };
  E.wifi = { total: 9, hora: '10:41', enCasa: ['Ana', 'Leo'], visto: { Ana: 0, Leo: 12 }, wifi: { nombre: 'Invitados de la casa', clave: 'clave-inventada' }, lista: [
    { ip: '192.168.1.20', mac: 'aa:bb:cc:00:00:01', nombre: 'Celular de Ana', conocido: true }, { ip: '192.168.1.21', mac: 'aa:bb:cc:00:00:02', nombre: 'Reloj de Ana', conocido: true }, { ip: '192.168.1.22', mac: 'aa:bb:cc:00:00:03', nombre: 'Celular de Leo', conocido: true },
    { ip: '192.168.1.30', mac: 'aa:bb:cc:00:00:04', nombre: 'Aspiradora', conocido: true, aspiradora: true, marca: 'Xiaomi' }, { ip: '192.168.1.31', mac: 'aa:bb:cc:00:00:05', nombre: 'Impresora', conocido: true, marca: 'HP' }, { ip: '192.168.1.32', mac: 'aa:bb:cc:00:00:06', nombre: 'Televisor de la sala', conocido: true },
    { ip: '192.168.1.90', mac: 'aa:bb:cc:00:00:07', nombre: 'Sin nombre', marca: 'Samsung', nuevo: true, desde: '21 de diciembre' }, { ip: '192.168.1.91', mac: 'aa:bb:cc:00:00:08', nombre: 'Sin nombre', privada: true }] };
  E.version = { codigo: 0 };
  E.red = true;
  /* la app de mentiras, para ver el bloqueo para niños */
  E.candado = function (hay, r) {
    window.Panel = { candado: function () { return JSON.stringify({ hay: hay, espera: 0 }); }, candadoProbar: function () { return r; }, ultimo: function () { return ''; }, version: function () { return '1|21 dic, 19:09'; },
      pedir: function (a, q, id) { window.EJEMPLO(a, JSON.parse(q), function (ok, v) { window.__resp(id, ok, typeof v === 'string' ? v : JSON.stringify(v)); }); } };
  };
  window.EJEMPLO = function (a, q, fn) {
    if (E.mudo && E.mudo[a]) return;
    setTimeout(function () {
      if (!E.red && a !== 'aspiradora' && a !== 'dispositivos') return fn(false, 'No se pudo conectar');
      if (a === 'foto' || a === 'mini') return E.sinImagen ? fn(false, '') : fn(true, { url: foto(+q.id.substr(1) + (q.id.charAt(0) === 'd' ? 3 : 0)) });
      if (a === 'aspiradora') return E.asp ? fn(true, E.asp) : fn(false, 'no responde');
      if (a === 'dispositivos') return E.wifi ? fn(true, E.wifi) : fn(false, '');
      if (a === 'version') return fn(true, E.version);
      if (a === 'charla_enviar' || a === 'toque') return fn(true, E.respuesta || { ok: true });
      fn(true, JSON.parse(JSON.stringify(E.datos)));
    }, 10);
  };
})();
