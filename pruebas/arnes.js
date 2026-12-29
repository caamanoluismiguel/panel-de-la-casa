/**
 * Arnés de pruebas sin dependencias: carga google/Codigo.gs y google/Cielo.gs en node:vm,
 * con los servicios de Google hechos en memoria y un reloj que se puede mover.
 * No toca la red, ni el correo, ni Drive. Los nombres y correos son inventados.
 *
 *   const c = casa({ NINOS: 'Ana,Leo' }, { ahora: '2026-12-21T10:00' });
 *   c.correos = [hilo(correo('Tarea Ana: comprar pan'))];
 *   c.correr('revisarCorreo()');      // cada `correr` es una ejecución nueva, como en Apps Script
 *   c.leer('TAREAS');
 */
process.env.TZ = 'America/Bogota';
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');

const GOOGLE = path.join(__dirname, '..', 'google');
const leidos = {};
const codigoDe = dir => leidos[dir] || (leidos[dir] = ['Codigo.gs', 'Cielo.gs']
  .map(f => new vm.Script(fs.readFileSync(path.join(dir, f), 'utf8'), { filename: f })));
const ALIAS = 'casa+panel@example.com';

const hora = s => Date.parse(s + (s.length === 16 ? ':00' : '') + '-05:00');   // hora de Bogotá
const lista = a => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };
/** bytes: el contenido; si no se da, tres bytes cualquiera. */
const imagen = (tipo, nombre, bytes) => ({
  getContentType: () => tipo, getName: () => nombre, getBytes: () => bytes ? Array.from(new Int8Array(bytes)) : [1, 2, 3],
  getDataAsString: () => Buffer.from(bytes || []).toString('utf8'), tam: bytes ? bytes.length : 3,
  copyBlob: () => imagen(tipo, nombre, bytes), setName: n => imagen(tipo, n, bytes),
});

function fecha(d, formato) {
  const p = {};
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', hourCycle: 'h23', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).forEach(x => { p[x.type] = x.value; });
  const f = { 'yyyy-MM-dd': p.year + '-' + p.month + '-' + p.day, yyyy: p.year, 'HH:mm': p.hour + ':' + p.minute, Z: '-0500',
    D: String((Date.UTC(p.year, p.month - 1, p.day) - Date.UTC(p.year, 0, 1)) / 86400000 + 1) };
  if (!(formato in f)) throw new Error('formato sin imitar: ' + formato);
  return f[formato];
}

/** o: {ahora, google: carpeta con otra versión del script} */
function casa(props, o) {
  o = o || {};
  const CODIGO = codigoDe(o.google || GOOGLE);
  const c = {
    props: Object.assign({ ALIAS: ALIAS, PERMITIDOS: 'ana@example.com,leo@example.com', PERSONAS: 'Ana,Leo', CLAVE: 'k'.repeat(64) }, props),
    ahora: hora(o.ahora || '2026-12-21T10:00'),
    correos: [], archivos: {}, carpetas: {}, libros: {}, escrituras: {}, avisos: [], registro: [],
    alEscribir: null,          // función (clave, valor): puede lanzar un error para imitar un corte
    fallaAbrirLibro: false,
    candado: false,            // ¿alguna ejecución lo tiene ahora?
    alEsperarCandado: null,    // función: corre una vez justo antes de que una ejecución tome el candado (otra que se atraviesa)
    candadoOcupado: false,     // imita que nadie lo suelta en los 20 segundos
    sinCandado: [],            // propiedades que se escribieron sin tenerlo
    red: null,                 // función (url, opciones) para UrlFetchApp; sin ella no hay red
  };
  let n = 0;
  const cache = {};

  class Fecha extends Date {
    constructor(...a) { if (a.length) super(...a); else super(c.ahora); }
    static now() { return c.ahora; }
  }

  const archivo = (id, blob, padre) => {
    const f = { padre: padre, papelera: false, desc: '', creado: new Date(c.ahora),
      getId: () => id, getName: () => blob.getName(), getMimeType: () => blob.getContentType(), getBlob: () => blob,
      isTrashed: () => f.papelera, setDescription: d => { f.desc = d; }, getDescription: () => f.desc,
      getDateCreated: () => f.creado, getSize: () => blob.tam, cambiado: new Date(c.ahora), getLastUpdated: () => f.cambiado,
      acceso: 'PRIVATE', getSharingAccess: () => f.acceso, moveTo: d => { f.padre = d.getId(); }, getParents: () => lista([c.carpetas[f.padre]]) };
    return (c.archivos[id] = f);
  };
  const crearCarpeta = nombre => {
    const id = 'carpeta-' + nombre;
    const k = { acceso: 'PRIVATE', dueno: 'casa@example.com' };
    return (c.carpetas[id] = { k: k, getId: () => id, isTrashed: () => false, createFolder: crearCarpeta,
      getOwner: () => ({ getEmail: () => k.dueno }), getSharingAccess: () => k.acceso,
      getFilesByName: x => lista(Object.values(c.archivos).filter(f => f.padre === id && f.getName() === x)),
      getFoldersByName: x => lista(c.carpetas['carpeta-' + x] ? [c.carpetas['carpeta-' + x]] : []),
      createFile: b => archivo('F' + String(++n).padStart(30, '0'), b, id),
      getFiles: () => lista(Object.values(c.archivos).filter(f => f.padre === id && !f.papelera)) });
  };

  const crearSiFalta = x => c.carpetas['carpeta-' + x] || crearCarpeta(x);

  // una página o un texto de Presentaciones: acepta cualquier llamada
  const cosa = () => {
    const p = new Proxy(function () {}, {
      get: (t, k) => k === Symbol.toPrimitive ? () => 1 : k === 'getWidth' || k === 'getHeight' ? () => 100 : p,
      apply: () => p });
    return p;
  };
  const libro = id => {
    const l = c.libros[id];
    const pagina = x => ({ x: x, remove: () => { l.paginas = l.paginas.filter(y => y !== x); }, getPageElements: () => [],
      insertTextBox: cosa, insertImage: cosa });
    return { getId: () => id, getPageWidth: () => 720, getPageHeight: () => 405, getSlides: () => l.paginas.map(pagina),
      appendSlide: () => { const x = {}; l.paginas.push(x); return pagina(x); }, saveAndClose: () => { l.guardado++; } };
  };

  const ambiente = {
    Date: Fecha, console: { log: (...a) => c.registro.push(a.join(' ')), warn: (...a) => c.avisos.push(a.join(' ')), error: (...a) => c.avisos.push(a.join(' ')) },
    PropertiesService: { getScriptProperties: () => ({
      getProperties: () => Object.assign({}, c.props),
      setProperties: o => Object.keys(o).forEach(k => { assert.ok(Buffer.byteLength(String(o[k])) <= 9216, k); c.props[k] = String(o[k]); }),
      setProperty: (k, v) => {
        v = String(v);
        if (Buffer.byteLength(v) > 9216) throw new Error('Argumento demasiado grande: ' + k);
        if (c.alEscribir) c.alEscribir(k, v);
        if (!c.candado) c.sinCandado.push(k);
        c.escrituras[k] = (c.escrituras[k] || 0) + 1;
        c.props[k] = v;
      } }) },
    CacheService: { getScriptCache: () => ({
      get: k => cache[k] && cache[k].hasta > c.ahora ? cache[k].v : null,
      put: (k, v, s) => { cache[k] = { v: v, hasta: c.ahora + s * 1000 }; } }) },
    LockService: { getScriptLock: () => ({
      waitLock() {
        const otra = c.alEsperarCandado;
        c.alEsperarCandado = null;
        if (otra) otra();
        if (c.candadoOcupado) throw new Error('Lock timeout');
        c.candado = true;
      },
      tryLock: () => !c.candadoOcupado && (c.candado = true), releaseLock() { c.candado = false; } }) },
    Utilities: { getUuid: () => crypto.randomUUID(), formatDate: (d, z, f) => fecha(d, f),
      newBlob: s => ({ getBytes: () => Buffer.from(s) }), base64Encode: b => Buffer.from(b).toString('base64'),
      DigestAlgorithm: { SHA_256: 'sha256' },
      computeDigest: (a, b) => Array.from(new Int8Array(crypto.createHash(a).update(Buffer.from(b)).digest())) },
    Session: { getScriptTimeZone: () => 'America/Bogota', getEffectiveUser: () => ({ getEmail: () => 'casa@example.com' }) },
    UrlFetchApp: { fetch: (u, o) => { if (!c.red) throw new Error('sin red en las pruebas'); return c.red(u, o); } },
    ScriptApp: { getOAuthToken: () => 'permiso-de-prueba' },
    ContentService: { MimeType: {}, createTextOutput: s => ({ setMimeType: () => JSON.parse(s) }) },
    DriveApp: { createFolder: crearCarpeta, Access: { PRIVATE: 'PRIVATE' },
      getFolderById: id => { if (!c.carpetas[id]) throw new Error('no existe'); return c.carpetas[id]; },
      getFoldersByName: x => lista(c.carpetas['carpeta-' + x] ? [c.carpetas['carpeta-' + x]] : []),
      getFileById: id => { if (!c.archivos[id]) throw new Error('no existe'); return c.archivos[id]; } },
    SlidesApp: { ParagraphAlignment: {}, PredefinedLayout: {},
      create: nombre => {
        const id = 'libro-' + (Object.keys(c.libros).length + 1);
        c.libros[id] = { nombre: nombre, paginas: [{}], guardado: 0 };
        archivo(id, imagen('application/vnd.google-apps.presentation', nombre), '');
        return libro(id);
      },
      openById: id => { if (c.fallaAbrirLibro || !c.libros[id]) throw new Error('no se pudo abrir'); return libro(id); } },
    GmailApp: { search: () => c.correos.slice() },
  };

  /** Una ejecución nueva del script: las variables globales empiezan de cero, las propiedades quedan. */
  c.correr = codigo => {
    const ctx = vm.createContext(Object.assign({}, ambiente));
    CODIGO.forEach(s => s.runInContext(ctx));
    const r = vm.runInContext(codigo, ctx);
    return r && typeof r === 'object' ? JSON.parse(JSON.stringify(r)) : r;
  };
  /** Una consulta a la aplicación web, como la hacen la tablet y los relojes. */
  c.pide = (a, b, k) => {
    const q = {};   // como en Google: todos los parámetros llegan como texto
    Object.entries(Object.assign({ a: a, k: k || c.props.CLAVE }, b)).forEach(([x, v]) => { if (v !== undefined) q[x] = String(v); });
    return c.correr('doGet({parameter:' + JSON.stringify(q) + '})');
  };
  /** Lo que manda el asistente de voz: por POST, con la clave en el cuerpo. */
  c.manda = b => c.correr('doPost({postData:{contents:' + JSON.stringify(typeof b === 'string' ? b : JSON.stringify(b)) + '}})');
  /** Sube un archivo a una carpeta de Drive, como si lo hiciera el dueño. */
  c.subir = (carpeta, nombre, bytes) => crearSiFalta(carpeta).createFile(imagen('application/octet-stream', nombre, Buffer.from(bytes)));
  c.leer = k => c.props[k] === undefined ? null : JSON.parse(c.props[k]);
  return c;
}

let nCorreo = 0;
/** o: {id, de, fotos: cuántas, fecha: 'AAAA-MM-DDTHH:MM', cambios: {método: función}} */
function correo(asunto, texto, o) {
  o = o || {};
  const id = o.id || 'correo-' + (++nCorreo);
  return Object.assign({
    getId: () => id, getTo: () => ALIAS, getCc: () => '', getFrom: () => o.de || 'Ana <ana@example.com>',
    getHeader: () => 'mx.example.com; dkim=pass header.i=@example.com; spf=pass; dmarc=pass',
    getSubject: () => asunto, getPlainBody: () => texto || '', getDate: () => new Date(hora(o.fecha || '2026-12-21T10:00')),
    getAttachments: () => Array.from({ length: o.fotos || 0 }, (_, i) => imagen('image/jpeg', 'foto' + i + '.jpg')),
  }, o.cambios);
}
const hilo = (...ms) => ({ getMessages: () => ms });

module.exports = { casa, correo, hilo, hora };
