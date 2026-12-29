/**
 * Panel de la casa: servicio en Google Apps Script.
 *
 * Corre en la cuenta de Google del dueño, sin servidor propio:
 *  - cada 5 minutos lee los correos enviados al alias del panel (mensajes, tareas y fotos)
 *  - guarda tareas y mensajes en las propiedades del script y las fotos en una carpeta de Drive
 *  - la app de la tablet lo consulta como aplicación web, con una clave secreta
 *
 * Primera vez:
 *  1. Configuración del proyecto → Propiedades del script → agregar:
 *       ALIAS       la dirección del panel (tu correo con +panel antes de la @)
 *       PERMITIDOS  los correos que pueden escribirle, separados por coma
 *       PERSONAS    quiénes usan el panel, separados por coma (por ejemplo: Ana,Leo)
 *     Opcionales:
 *       LAT, LON    coordenadas para el clima (por defecto Bogotá: 4.61, -74.08)
 *       ACCION      símbolo de una acción para mostrar su precio (por ejemplo AAPL); sin la propiedad o vacía = no se muestra
 *       TRM         "no" para ocultar el dólar en pesos colombianos (TRM oficial de Colombia)
 *       HOJA_VERSOS id de la hoja de Google con los versículos de la semana (ver docs/versiculos.csv)
 *       ALTURA_M    altura de la casa en metros, para la Estación Espacial (por defecto 2600, Bogotá)
 *       NINOS       los niños, separados por coma (por ejemplo: Sara,Tomás): galería de dibujos, sus tareas y sus mensajes
 *       APODOS      otros nombres de las mismas personas, "otro=el de PERSONAS o NINOS" (por ejemplo: Anita=Ana,Sara Lucía=Sara)
 *  2. La zona horaria del proyecto (Configuración del proyecto) debe ser la de la casa.
 *  3. Ejecutar `configurar` desde el editor y autorizar.
 */

const CARPETA = 'Panel de la casa (fotos)';
// las fotos que salen del carrusel (más de MAX_FOTOS) se guardan aquí, no se borran
const CARPETA_GUARDADAS = 'Panel de la casa (fotos guardadas)';

const CARPETA_DIBUJOS = 'Panel de la casa (dibujos)';
const ZONA = Session.getScriptTimeZone();
const MAX_FOTOS = 40, MAX_MENSAJES = 8, MAX_TAREAS = 40;

const PROPS = PropertiesService.getScriptProperties();
// Google cuenta cada lectura de propiedades contra un cupo diario (50.000 en una cuenta normal de Gmail).
// Por eso se leen todas de una vez por ejecución y se vuelven a leer solo al tomar el candado,
// para que nadie escriba sobre datos viejos.
let MEMO_ = null;
const todas_ = () => MEMO_ || (MEMO_ = PROPS.getProperties());
const releer_ = () => (MEMO_ = PROPS.getProperties());
function guardarProp_(k, s) { PROPS.setProperty(k, s); todas_()[k] = s; }
const prop_ = (k, def) => { const v = todas_()[k]; return v === undefined || v === null ? def : String(v).trim(); };
const LAT = Number(prop_('LAT', '4.61')), LON = Number(prop_('LON', '-74.08'));
// sin la propiedad, o vacía o "no": no se muestra ninguna acción
const ACCION = (/^no$/i.test(prop_('ACCION', '')) ? '' : prop_('ACCION', '')).toUpperCase();
const alias_ = () => prop_('ALIAS', '').toLowerCase();
const personas_ = () => prop_('PERSONAS', '')
  .split(',').map(x => x.trim()).filter(Boolean);
const claveNueva_ = () => Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
const permitidos_ = () => prop_('PERMITIDOS', '')
  .split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
const ninos_ = () => prop_('NINOS', '')
  .split(',').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
/** Los niños que no están también en PERSONAS: quien está en las dos cuenta como papá. */
const soloNinos_ = () => ninos_().filter(n => !persona_(n));

// ------------------------------------------------------------------ versículo de la semana
// "Puestos los ojos en Jesús" (Heb 12:2): una cita por semana del año, de enero a diciembre.
// Solo citas y temas propios; el texto de la NBLA lo pega la familia en la hoja de Drive.
const VERSOS_SEMANA = [
  ['Hebreos 12:1-2', 'Puestos los ojos en Jesús'],
  ['Colosenses 3:1-2', 'Buscar las cosas de arriba, donde está Cristo'],
  ['Juan 1:14', 'El Verbo se hizo carne y vimos su gloria'],
  ['Juan 14:6', 'Cristo es el camino, la verdad y la vida'],
  ['Filipenses 3:8', 'Nada se compara con conocer a Cristo'],
  ['2 Corintios 3:18', 'Mirando su gloria somos transformados'],
  ['Colosenses 1:15-17', 'Todo fue creado por él y para él'],
  ['Isaías 53:5', 'Herido por nuestras transgresiones'],
  ['Romanos 5:8', 'Cristo murió por nosotros siendo pecadores'],
  ['Gálatas 2:20', 'Ya no vivo yo, Cristo vive en mí'],
  ['Juan 15:5', 'Separados de él nada podemos hacer'],
  ['Mateo 11:28-29', 'Vengan a mí y hallarán descanso'],
  ['Juan 11:25-26', 'Él es la resurrección y la vida'],
  ['1 Corintios 15:3-4', 'Murió, fue sepultado y resucitó'],
  ['1 Pedro 1:3', 'Una esperanza viva por su resurrección'],
  ['Romanos 8:1', 'Ninguna condenación para los que están en Cristo'],
  ['Romanos 8:38-39', 'Nada nos separará del amor de Dios en Cristo'],
  ['Efesios 2:8-10', 'Salvos por gracia, hechura suya'],
  ['Juan 10:11', 'El buen pastor da su vida por las ovejas'],
  ['Salmos 23:1-3', 'El Señor es mi pastor'],
  ['Hechos 4:12', 'No hay otro nombre en que podamos ser salvos'],
  ['Hebreos 4:15-16', 'Un sumo sacerdote que se compadece'],
  ['Hebreos 7:25', 'Vive siempre para interceder por nosotros'],
  ['Filipenses 2:5-8', 'Se humilló hasta la muerte de cruz'],
  ['Filipenses 2:9-11', 'Toda rodilla se doblará ante Jesús'],
  ['Mateo 6:33', 'Busquen primero el reino de Dios'],
  ['Proverbios 3:5-6', 'Confiar en el Señor con todo el corazón'],
  ['Juan 6:35', 'Cristo es el pan de vida'],
  ['Juan 8:12', 'Cristo es la luz del mundo'],
  ['Mateo 5:14-16', 'Que nuestra luz glorifique al Padre'],
  ['Colosenses 3:17', 'Todo en el nombre del Señor Jesús'],
  ['Romanos 12:1-2', 'Una vida entregada como ofrenda'],
  ['2 Corintios 5:17', 'En Cristo somos nueva creación'],
  ['2 Corintios 5:21', 'Él llevó nuestro pecado; nosotros, su justicia'],
  ['1 Juan 1:9', 'Él es fiel para perdonar'],
  ['Lamentaciones 3:22-23', 'Sus misericordias son nuevas cada mañana'],
  ['Isaías 26:3', 'Paz para quien persevera en él'],
  ['Filipenses 4:6-7', 'La paz de Dios guarda el corazón en Cristo'],
  ['Juan 14:27', 'Su paz no es como la del mundo'],
  ['Salmos 27:4', 'Contemplar la hermosura del Señor'],
  ['Salmos 16:11', 'En su presencia hay plenitud de gozo'],
  ['Juan 16:33', 'Cristo ha vencido al mundo'],
  ['2 Corintios 4:17-18', 'Mirar lo que no se ve, lo eterno'],
  ['Romanos 1:16-17', 'El evangelio es poder de Dios'],
  ['Efesios 1:3', 'Toda bendición espiritual en Cristo'],
  ['Efesios 3:20-21', 'Poderoso para hacer mucho más'],
  ['Salmos 100:4-5', 'Entrar a su presencia con gratitud'],
  ['Colosenses 2:6-7', 'Andar en él, arraigados y agradecidos'],
  ['Isaías 7:14', 'Emanuel, Dios con nosotros'],
  ['Isaías 9:6', 'Admirable Consejero, Príncipe de paz'],
  ['Miqueas 5:2', 'De Belén saldrá el que gobernará'],
  ['Lucas 2:10-11', 'Les ha nacido un Salvador, que es Cristo'],
  ['Apocalipsis 22:20', 'Ven, Señor Jesús'],
];

function semana_() {
  const dia = Number(Utilities.formatDate(new Date(), ZONA, 'D'));  // día del año
  return Math.min(53, Math.floor((dia - 1) / 7) + 1);
}

/** La hoja de versículos se lee como CSV con el permiso de Drive que el script ya tiene. */
function filasVersos_() {
  const id = prop_('HOJA_VERSOS', '');
  if (!id) return [];
  const r = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + encodeURIComponent(id) + '/export?format=csv',
    { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('hoja ' + r.getResponseCode());
  return Utilities.parseCsv(r.getContentText('UTF-8'));
}

function verso_() {
  const sem = semana_();
  const v = VERSOS_SEMANA[sem - 1];
  let cita = v[0], tema = v[1], texto = '';
  try {
    const fila = filasVersos_()[sem] || [];
    cita = String(fila[2] || cita).trim();
    tema = String(fila[3] || tema).trim();
    texto = String(fila[4] || '').trim();
  } catch (e) { console.warn('hoja de versículos: ' + e); }
  return { semana: sem, cita: cita, tema: tema, texto: texto.slice(0, 600) };
}

// ------------------------------------------------------------------ cuenta regresiva
// Fechas anuales ('MM-DD') o únicas ('YYYY-MM-DD'); se agregan por correo con "cuenta: 24/12 Nochebuena".
const FECHAS_INICIALES = [{ fecha: '12-24', nombre: 'Nochebuena' }, { fecha: '12-31', nombre: 'Fin de año' }];
const MAX_FECHAS = 80;

function hoyCero_() { return new Date(Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd') + 'T00:00:00'); }

function cuentas_() { return fechas_(60).slice(0, 2); }   // las del inicio
/** Las que vienen en los próximos `dias`, de la más cercana a la más lejana. */
function fechas_(dias) {
  const hoy = hoyCero_();
  return leer_('FECHAS', FECHAS_INICIALES).map(f => {
    let d;
    if (/^\d{2}-\d{2}$/.test(f.fecha)) {
      d = new Date(hoy.getFullYear() + '-' + f.fecha + 'T00:00:00');
      if (d < hoy) d.setFullYear(d.getFullYear() + 1);
    } else {
      d = new Date(f.fecha + 'T00:00:00');
    }
    return { nombre: f.nombre, dias: Math.round((d - hoy) / 86400000) };
  }).filter(x => x.dias >= 0 && x.dias <= dias).sort((a, b) => a.dias - b.dias);
}

/** "24/12 Nochebuena", "20/06/2027 Viaje", "2027-06-20 Viaje" → {fecha, nombre}; null si no es una fecha que exista. */
function leerFecha_(txt) {
  txt = String(txt || '').trim();
  let a, mes, dia, nombre;
  let m = txt.match(/^(\d{4})-(\d{1,2})-(\d{1,2})\s+(.+)$/);
  if (m) { a = m[1]; mes = m[2]; dia = m[3]; nombre = m[4]; }
  else {
    m = txt.match(/^(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{4}))?\s+(.+)$/);
    if (!m) return null;
    a = m[3] || ''; mes = m[2]; dia = m[1]; nombre = m[4];
  }
  // sin año se prueba con uno bisiesto: el 29/02 existe
  const d = new Date(Date.UTC(Number(a || 2028), mes - 1, dia));
  if (d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== Number(dia)) return null;
  return { fecha: (a ? a + '-' : '') + ('0' + mes).slice(-2) + '-' + ('0' + dia).slice(-2), nombre: nombre.trim().slice(0, 60) };
}

/** Agrega fechas (o cambia las que tengan el mismo nombre). Ninguna guardada sale para darle campo a otra: devuelve las que no cupieron. */
function guardarFechas_(nuevas) {
  let fs = leer_('FECHAS', FECHAS_INICIALES);
  const sobran = [];
  nuevas.forEach(f => {
    const con = fs.filter(x => x.nombre.toLowerCase() !== f.nombre.toLowerCase()).concat([f]);
    if (con.length <= MAX_FECHAS && cabe_(con)) fs = con;
    else sobran.push(f);
  });
  escribir_('FECHAS', fs);
  return sobran;
}

/** Deja en el panel un mensaje con lo que no se pudo guardar. */
function avisarFechas_(sobran, imposibles) {
  const partes = [];
  if (sobran.length) partes.push('No cupieron ' + sobran.length + (sobran.length === 1 ? ' fecha: ' : ' fechas: ') + sobran.map(f => f.nombre).join(', '));
  if (imposibles.length) partes.push('No existen (escribe día/mes): ' + imposibles.join(', '));
  if (!partes.length) return;
  console.warn('fechas: ' + partes.join('. '));
  const ms = leer_('MENSAJES', []);
  ms.unshift({ id: nuevoId_(), de: 'Panel', asunto: 'Fechas sin guardar', texto: partes.join('\n').slice(0, 600),
               fecha: Utilities.formatDate(new Date(), ZONA, 'HH:mm') });
  escribir_('MENSAJES', ms.slice(0, MAX_MENSAJES));
}

// ------------------------------------------------------------------ configuración
function configurar() {
  if (!alias_() || !permitidos_().length) {
    throw new Error('Faltan las propiedades ALIAS y PERMITIDOS (Configuración del proyecto → Propiedades del script).');
  }
  releer_();
  if (!prop_('CLAVE', '')) guardarProp_('CLAVE', claveNueva_());
  // una clave por persona, para su reloj: se puede quitar una sin tocar las demás
  const claves = leer_('CLAVES', {});
  personas_().forEach(n => { if (!Object.values(claves).includes(n)) claves[claveNueva_()] = n; });
  escribir_('CLAVES', claves);
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('revisarCorreo').timeBased().everyMinutes(5).create();
  carpeta_();
  revisarCorreo();
  console.log('Versículo: ' + JSON.stringify(verso_()));
  console.log('Listo. Clave de la tablet: ' + prop_('CLAVE', ''));
  Object.keys(claves).forEach(k => console.log('Clave del reloj de ' + claves[k] + ': ' + k));
}

/**
 * Si la clave de la tablet se filtra (por ejemplo, alguien se llevó panel.apk): ejecutar desde el editor.
 * La clave vieja deja de servir al instante. Luego: poner la nueva en google/despliegue.env (CLAVE=),
 * reconstruir la app (android/construir.sh) e instalarla en la tablet.
 */
function cambiarClaveTablet() {
  conCandado_(() => guardarProp_('CLAVE', claveNueva_()));
  console.log('Clave nueva de la tablet: ' + prop_('CLAVE', ''));
}

// ------------------------------------------------------------------ guardado
function leer_(k, def) {
  const v = todas_()[k];
  return v ? JSON.parse(v) : def;
}
function escribir_(k, v) { guardarProp_(k, JSON.stringify(v)); }
/** Google guarda hasta 9 KB por propiedad: las listas que crecen se revisan antes de guardar. */
function cabe_(v) { return Utilities.newBlob(JSON.stringify(v)).getBytes().length < 8500; }
let EN_CANDADO_ = false;
function conCandado_(fn) {
  if (EN_CANDADO_) return fn();   // ya lo tiene esta misma ejecución (revisarCorreo)
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  EN_CANDADO_ = true;
  releer_();   // dentro del candado se trabaja con lo último guardado
  try { return fn(); } finally { EN_CANDADO_ = false; lock.releaseLock(); }
}
function nuevoId_() { return Utilities.getUuid().slice(0, 8); }
function hoy_() { return Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd'); }

function carpetaGuardadas_() {
  const id = prop_('CARPETA_GUARDADAS_ID', '');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* la borraron: se crea otra */ } }
  const c = DriveApp.createFolder(CARPETA_GUARDADAS);
  guardarProp_('CARPETA_GUARDADAS_ID', c.getId());
  return c;
}

/** Fotos de un año (las del carrusel y las guardadas), para el modo fiesta. Hasta `max`, al azar si hay más. */
function fotosDelAnio_(anio, max) {
  anio = Number(anio) || Number(Utilities.formatDate(new Date(), ZONA, 'yyyy'));
  const ids = [];
  [carpeta_(), carpetaGuardadas_()].forEach(c => {
    const it = c.getFiles();
    while (it.hasNext()) {
      const f = it.next();
      if (Number(Utilities.formatDate(f.getDateCreated(), ZONA, 'yyyy')) === anio && /^image\//.test(f.getMimeType())) ids.push(f.getId());
    }
  });
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
  return { anio: anio, fotos: ids.slice(0, max || 40) };
}

function carpeta_() {
  const id = prop_('CARPETA_ID', '');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* la borraron: se crea otra */ } }
  const c = DriveApp.createFolder(CARPETA);
  guardarProp_('CARPETA_ID', c.getId());
  return c;
}

// ------------------------------------------------------------------ web: la tablet pregunta aquí
// Quién hace esta consulta: decide qué se le muestra. Sin consulta (desde el editor) se ve todo, como la tablet.
let PIDE_ = { quien: 'Panel', tablet: true, v2: true };

function doGet(e) {
  const p = (e && e.parameter) || {};
  const quien = quienEs_(p.k);
  if (!quien) return json_({ error: 'clave' });
  PIDE_ = { quien: quien, tablet: iguales_(prop_('CLAVE', ''), String(p.k)), v2: p.v === '2' };
  try {
    switch (p.a) {
      case 'datos': return json_(datos_());
      case 'foto': return json_(foto_(p.id));
      case 'fotos_anio': return json_(fotosDelAnio_(p.anio, 40));

      case 'dibujos': return json_(dibujosDe_(p.nino, p.anio));
      case 'tarea_nueva': return json_(tareaNueva_(p, quien));
      // tareas que se aprenden: "+" agrega la sugerida, "×" la esconde por hoy
      case 'sugerida_aceptar': return json_(cambiarTareas_(ts => {
        const s = sugeridas_(ts).find(x => x.id === String(p.id || ''));
        if (s && ts.length < MAX_TAREAS) {
          ts.push({ id: nuevoId_(), texto: s.texto, hecha: false, para: s.para, de: quien });
          if (!cabe_(ts)) ts.pop();
          else anotarHist_([ts[ts.length - 1]]);
        }
      }));
      case 'sugerida_descartar': conCandado_(() => {
        const dia = hoy_(), id = String(p.id || '').slice(0, 20);
        const no = leer_('TAREAS_NO', {});
        const ids = no.dia === dia ? (no.ids || []) : [];
        if (id && ids.indexOf(id) < 0) ids.push(id);
        escribir_('TAREAS_NO', { dia: dia, ids: ids.slice(-20) });
      }); return json_(datos_());
      case 'tarea_marcar': return json_(cambiarTareas_(ts => ts.forEach(t => {
        if (t.id !== p.id) return;
        // hecha=1 o 0: así debe quedar, y repetirlo no la devuelve; sin eso (relojes, app anterior) cambia de estado
        const hecha = p.hecha === '1' ? true : p.hecha === '0' ? false : !t.hecha;
        if (hecha !== !!t.hecha) { t.hecha = hecha; t.dia = hoy_(); t.por = quien; }
      })));
      case 'tarea_borrar': return json_(cambiarTareas_(ts => {
        const i = ts.findIndex(t => t.id === p.id); if (i >= 0) ts.splice(i, 1);
      }, () => recordarId_(p.id)));
      case 'tarea_fecha': return json_(tareaFecha_(p));
      case 'charla_enviar': return json_(charlaEnviar_(p));
      case 'version': return json_(PIDE_.tablet ? version_() : { error: 'clave' });
      case 'app_parte': return json_(PIDE_.tablet ? appParte_(p) : { error: 'clave' });
      case 'mensaje_nuevo': conCandado_(() => {
        const texto = String(p.texto || '').trim().slice(0, 600);
        if (!texto) return;
        const ms = leer_('MENSAJES', []);
        ms.unshift({ id: nuevoId_(), de: quien === 'Panel' ? 'Panel' : quien,
                     asunto: String(p.asunto || '').slice(0, 120), texto: texto,
                     fecha: Utilities.formatDate(new Date(), ZONA, 'HH:mm') });
        escribir_('MENSAJES', ms.slice(0, MAX_MENSAJES));
      }); return json_(datos_());
      // toques: el panel o un reloj le deja uno a otra persona; su reloj los recoge cada ~10 minutos y vibra
      case 'toque': conCandado_(() => {
        const texto = String(p.texto || 'Te mando un abrazo').trim().slice(0, 80);
        const ps = personas_();
        let de = quien;
        if (quien === 'Panel') de = ps.length === 2 && ps.indexOf(paraQuien_(p.para)) >= 0
          ? ps.find(x => x !== paraQuien_(p.para)) : 'La casa';
        const para = paraQuien_(p.para);
        const ts = leer_('TOQUES', {});
        dejarToque_(ts, para === 'Ambos' ? ps.filter(x => x !== de) : [para], de, texto);
        escribir_('TOQUES', ts);
      }); return json_({ ok: true });
      case 'toques': return json_({ toques: PIDE_.tablet ? [] : PIDE_.v2 ? toquesPendientes_() : toquesEntregar_() });
      case 'toques_recibidos': toquesRecibidos_(p.ids); return json_({ ok: true });
      case 'mensaje_borrar': conCandado_(() => {
        escribir_('MENSAJES', leer_('MENSAJES', []).filter(m => m.id !== p.id));
      }); return json_(datos_());
      default: return json_({ error: 'accion' });
    }
  } catch (err) {
    console.error(err);
    return json_({ error: 'interno' });
  }
}

// ------------------------------------------------------------------ web: Lázaro, el asistente de voz
// Su clave solo sirve aquí y solo para tareas: leerlas, agregar y deshacer una que él mismo agregó.
// No ve mensajes, fotos ni dibujos, y no abre doGet. En el script queda la huella (SHA-256), no la clave.
const LAZARO = 'Lázaro';
function doPost(e) {
  let p;
  try { p = JSON.parse(e.postData.contents) || {}; } catch (x) { return json_({ error: 'clave' }); }
  if (!iguales_(prop_('LAZARO_HUELLA', ''), huella_(String(p.k || '')))) return json_({ error: 'clave' });
  PIDE_ = { quien: LAZARO, tablet: false, v2: true };
  try {
    let extra = {};
    switch (p.a) {
      case 'tareas': break;
      case 'tarea_nueva':
        if (!ID_TABLETA_.test(String(p.id || ''))) return json_({ error: 'id' });   // sin id, repetirla la duplicaría
        extra = agregarTarea_({ id: p.id, texto: textoCharla_(p.texto), desde: p.desde }, LAZARO);
        break;
      case 'tarea_deshacer': {
        const id = String(p.id || '');
        if (!ID_TABLETA_.test(id)) return json_({ error: 'id' });
        // también recuerda el id que no encontró: si la tarea venía en camino, ya no entra
        guardarTareas_(ts => {
          const i = ts.findIndex(t => t.id === id);
          if (i >= 0 && ts[i].de !== LAZARO) { extra.rechazo = { id: id, motivo: 'ajena' }; return; }
          if (i < 0) return;
          const t = ts.splice(i, 1)[0];
          if (!esFutura_(t) && !ts.some(x => !esFutura_(x) && claveTarea_(x.texto) === claveTarea_(t.texto))) olvidarHoy_(t.texto);
        }, () => { if (!extra.rechazo) recordarId_(id); });
        break;
      }
      default: return json_({ error: 'accion' });
    }
    const tareas = tareasVista_().map(t => ({ id: t.id, texto: t.texto, para: t.para, desde: t.desde || '', hecha: !!t.hecha }));
    return json_(Object.assign({ v: 1, dia: hoy_(), tareas: tareas }, extra));
  } catch (err) {
    console.error(err);
    return json_({ error: 'interno' });
  }
}

function huella_(k) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, k).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}

/** Ejecutar desde el editor para darle clave al asistente, o para cambiarla: la anterior deja de servir. Se ve una sola vez. */
function crearClaveLazaro() {
  const k = claveNueva_();
  conCandado_(() => guardarProp_('LAZARO_HUELLA', huella_(k)));
  console.log('Clave de Lázaro: ' + k);
}

function iguales_(a, b) {  // comparación de tiempo constante
  if (!a || a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

/** 'Panel' para la tablet, el nombre de la persona para su reloj, o null. */
function quienEs_(k) {
  k = String(k || '');
  let quien = null;
  if (iguales_(prop_('CLAVE', ''), k)) quien = 'Panel';
  const claves = leer_('CLAVES', {});
  Object.keys(claves).forEach(c => { if (iguales_(c, k)) quien = claves[c]; });
  return quien;
}

/** La primera persona de PERSONAS que aparezca como palabra en el texto, o 'Ambos'. */
function personaEn_(txt) {
  const esta = p => new RegExp('(^|[^\\wáéíóúñ])' + p + '($|[^\\wáéíóúñ])', 'i').test(txt || '');
  const n = personas_().find(esta);
  if (n) return n;
  const a = apodos_().find(x => persona_(x[1]) && esta(x[0]));
  return a ? persona_(a[1]) : 'Ambos';
}

/** El nombre de PERSONAS tal como está escrito allá, o null. */
function persona_(x) {
  const busca = y => personas_().find(p => p.toLowerCase() === y);
  x = String(x || '').trim().toLowerCase();
  return busca(x) || busca(String(apodo_(x) || '').toLowerCase()) || null;
}

/** APODOS: [otro nombre, nombre de hoy]. Sirven para lo que llega por correo y para cambiar un nombre sin perder nada. */
function apodos_() {
  return prop_('APODOS', '').split(',').map(x => x.split('=').map(y => y.replace(/\s+/g, ' ').trim())).filter(x => x.length === 2 && x[0] && x[1]);
}
function apodo_(x) {
  const k = sinTildes_(nfc_(String(x || '').replace(/\s+/g, ' ').trim()));
  const a = apodos_().find(y => sinTildes_(nfc_(y[0])) === k);
  return a ? a[1] : null;
}

/**
 * Para cambiar cómo se llama alguien: poner APODOS (viejo=nuevo) y ejecutar esto desde el editor.
 * Cambia el nombre en PERSONAS y NINOS y en todo lo guardado; las claves de los relojes y las carpetas siguen siendo las mismas.
 */
function aplicarApodos() {
  const pares = apodos_(), nuevo = n => { const a = pares.find(x => x[0] === n); return a ? a[1] : n; };
  const unicos = l => l.filter((x, i) => l.indexOf(x) === i);
  const llaves = (o, f) => { const r = {}; Object.keys(o).forEach(k => { r[f(k)] = o[k]; }); return r; };
  const campos = (l, cs) => l.map(x => { cs.forEach(c => { if (typeof x[c] === 'string') x[c] = nuevo(x[c]); }); return x; });
  conCandado_(() => {
    const todos = personas_().concat(ninos_()), quedan = todos.map(nuevo);
    if (unicos(quedan).length !== unicos(todos).length) throw new Error('Dos personas quedarían con el mismo nombre. No se cambió nada.');
    const cambios = {
      TAREAS: v => campos(v, ['para', 'de', 'por']),
      TAREAS_HIST: v => v.map(h => [h[0], nuevo(h[1]), h[2]]),
      MENSAJES: v => campos(v, ['de']),
      CHARLA: v => campos(v, ['de']).map(m => { m.para = m.para.map(nuevo); ['rec', 'ent'].forEach(k => { if (m[k]) m[k] = llaves(m[k], nuevo); }); return m; }),
      TOQUES: v => { const r = llaves(v, nuevo); Object.keys(r).forEach(k => campos(r[k], ['de'])); return r; },
      DIBUJOS: v => campos(v, ['nino']),
      DIBUJOS_CARPETAS: v => llaves(v, nuevo),
      LIBROS_DIBUJOS: v => llaves(v, k => nuevo(k.slice(0, -5)) + k.slice(-5)),   // "Sara 2026"
      CLAVES: v => { Object.keys(v).forEach(k => { v[k] = nuevo(v[k]); }); return v; }
    };
    const listos = {};
    Object.keys(cambios).forEach(k => { const v = leer_(k, null); if (v) listos[k] = JSON.stringify(cambios[k](v)); });
    ['PERSONAS', 'NINOS'].forEach(k => { if (prop_(k, '')) listos[k] = (k === 'PERSONAS' ? personas_() : ninos_()).map(nuevo).join(','); });
    PROPS.setProperties(listos);   // todo junto: o cambia todo o no cambia nada
    releer_();
  });
  console.log('Papás: ' + personas_().join(', ') + '. Niños: ' + ninos_().join(', '));
}
function paraQuien_(x) { return persona_(x) || 'Ambos'; }
/** Las tareas también pueden ser de un niño. */
function paraTarea_(x) { return persona_(x) || ninoDe_(x) || 'Ambos'; }

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// La tablet le pone un id a cada tarea nueva. Si la respuesta se pierde, la vuelve a mandar con el mismo id:
// los ids recibidos se recuerdan aunque la tarea ya se haya marcado, borrado o limpiado, para que no vuelva.
const ID_TABLETA_ = /^t[a-z0-9]{9,30}$/;
const MAX_IDS = 300;
function recordarId_(id) {
  id = String(id || '');
  if (ID_TABLETA_.test(id)) recordarIds_('TAREAS_IDS', [id]);
}
function recordarIds_(k, nuevos) {
  let ids = leer_(k, []);
  nuevos = nuevos.filter(id => ids.indexOf(id) < 0);
  if (!nuevos.length) return;
  ids = ids.concat(nuevos).slice(-MAX_IDS);
  while (!cabe_(ids)) ids.shift();
  escribir_(k, ids);
}

/**
 * Agrega una tarea. Con el id de la tablet, la respuesta trae además `recibida` (ya está guardada, ahora o antes)
 * o `rechazo` {id, motivo}: 'lleno' (no cabe) o 'id' (no tiene la forma esperada). Sin id, como siempre.
 */
function tareaNueva_(p, quien) {
  const extra = agregarTarea_(p, quien);
  return Object.assign(datos_(), extra);
}
function agregarTarea_(p, quien) {
  const texto = String(p.texto || '').trim().slice(0, 120), id = String(p.id || ''), extra = {};
  const rechazar = motivo => { extra.rechazo = { id: id.slice(0, 40), motivo: motivo }; };
  guardarTareas_(ts => {
    if (id && !ID_TABLETA_.test(id)) { rechazar('id'); return; }
    if (id && (ts.some(t => t.id === id) || leer_('TAREAS_IDS', []).indexOf(id) >= 0)) { extra.recibida = id; return; }
    if (!texto) return;
    const t = { id: id || nuevoId_(), texto: texto, hecha: false, para: paraTarea_(p.para), de: quien };
    const desde = desdeDe_(p.desde);
    if (desde) t.desde = desde;   // si no se entiende, queda para hoy: es mejor verla antes que perderla
    if (ts.length >= MAX_TAREAS || !cabe_(ts.concat([t]))) { rechazar('lleno'); return; }
    ts.push(t);
    if (!desde) anotarHist_([t]);   // solo se aprende de las de hoy
    if (id) extra.recibida = id;
  }, () => { if (extra.recibida) recordarId_(id); });
  return extra;
}

/** Desde qué día se ve: '' (hoy), 'yyyy-MM-dd' (más adelante) o 'despues'; null si no se entiende. */
function desdeDe_(x) {
  x = String(x || '').trim();
  if (!x || x === 'despues') return x;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(x)) return null;
  const d = new Date(x + 'T12:00:00Z');
  if (isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== x) return null;   // 2026-02-30
  return x > hoy_() ? x : '';
}
/** ¿Es para otro día? Cuando llega su fecha pasa a ser de hoy sin que nadie la toque. */
function esFutura_(t) { return !!t.desde && (t.desde === 'despues' || t.desde > hoy_()); }

/** Cambia el día de una tarea. Una fecha que no existe no cambia nada. */
function tareaFecha_(p) {
  const desde = desdeDe_(p.desde), extra = {};
  if (desde === null) return datos_();
  const datos = cambiarTareas_(ts => {
    const t = ts.find(x => x.id === p.id);
    if (!t) return;
    const antes = t.desde, eraDeHoy = !esFutura_(t);
    if (desde) t.desde = desde; else delete t.desde;
    if (desde && !cabe_(ts)) {
      if (antes) t.desde = antes; else delete t.desde;
      extra.rechazo = { id: t.id, motivo: 'lleno' };
      return;
    }
    if (desde && eraDeHoy && !ts.some(x => x !== t && !esFutura_(x) && claveTarea_(x.texto) === claveTarea_(t.texto))) olvidarHoy_(t.texto);
  });
  return Object.assign(datos, extra);
}

/** Las tareas para quien pregunta. El reloj viejo no sabe de fechas: solo recibe las de hoy. */
function tareasVista_() {
  const dia = hoy_();
  // las tareas tachadas se van al día siguiente
  return leer_('TAREAS', []).filter(t => (!t.hecha || t.dia === dia) && (PIDE_.tablet || PIDE_.v2 || !esFutura_(t)))
    .map(t => { if (t.desde && !esFutura_(t)) delete t.desde; return t; });
}

/** Cambia la lista dentro del candado; `despues` corre cuando ya quedó guardada. */
function cambiarTareas_(fn, despues) { guardarTareas_(fn, despues); return datos_(); }
function guardarTareas_(fn, despues) {
  const dia = hoy_();
  conCandado_(() => {
    const ts = leer_('TAREAS', []).filter(t => !t.hecha || t.dia === dia);
    fn(ts);
    escribir_('TAREAS', ts);
    if (despues) despues();
  });
}

// ------------------------------------------------------------------ mensajes de la casa
// Papás (PERSONAS, con reloj) y niños (NINOS, leen en el panel). La propiedad CHARLA guarda, del más viejo al más nuevo,
// {id, de, para: [nombres], texto, t} y, cuando los hay, re (a cuál responde), resp (la respuesta que recibió),
// rec {nombre: ms} (lo confirmó el reloj nuevo) y ent {nombre: ms} (se le entregó a un reloj viejo, que no confirma).
const HORA_ = 3600000;
const MAX_CHARLA = 40, CHARLA_VIDA = 7 * 24 * HORA_, CHARLA_ENTREGA = 48 * HORA_;
const ESPERA_NINO = 30 * 60000, ESPERA_PAPA = 10 * 60000;
const ID_CHARLA_ = /^[A-Za-z0-9_-]{8,40}$/;

function charlaVive_(m) { return Date.now() - m.t < CHARLA_VIDA; }

/** ¿Falta entregárselo al reloj de esa persona? A los niños no se les entrega: leen en el panel. */
function sinEntregar_(m, quien) {
  return m.para.indexOf(quien) >= 0 && !!persona_(quien) && Date.now() - m.t < CHARLA_ENTREGA &&
    !(m.rec && m.rec[quien]) && !(m.ent && m.ent[quien]);
}

/** La tablet ve todos los mensajes; un reloj, solo los que mandó o recibió su dueño. */
function charlaVista_() {
  return leer_('CHARLA', []).filter(m => charlaVive_(m) && (PIDE_.tablet || m.de === PIDE_.quien || m.para.indexOf(PIDE_.quien) >= 0))
    .map(m => Object.assign({}, m, { rec: m.rec || {}, ent: m.ent || {} }));
}

/** ¿Cabe la lista, contando la confirmación que falta por cada reloj? Así confirmar nunca choca con el tope de Google. */
function cabeCharla_(ms) {
  return cabe_(ms.map(m => {
    const rec = Object.assign({}, m.rec);
    m.para.forEach(x => { if (persona_(x) && !(m.ent && m.ent[x])) rec[x] = m.t; });
    return Object.assign({}, m, { rec: rec });
  }));
}

/** Una sola línea, sin caracteres de control ni los que voltean la escritura. Quien lo muestra lo escapa. */
function textoCharla_(x) {
  return String(x || '').replace(/[\s\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim();
}

/**
 * Guarda un mensaje. Repetir el mismo id no lo guarda dos veces, aunque el primero ya haya salido de la lista.
 * Responde {ok: true, charla} o {ok: false, motivo: 'espera', hasta, texto} (texto: el mensaje anterior que lo hace esperar),
 * {ok: false, motivo: 'lleno'} si no cabe sin botar uno que falta entregar, o {ok: false, motivo: 'datos'}.
 */
function charlaEnviar_(p) {
  const id = String(p.id || ''), texto = textoCharla_(p.texto);
  // el reloj solo puede escribir como su dueño
  const de = PIDE_.tablet ? persona_(p.de) || ninoDe_(p.de) : persona_(PIDE_.quien);
  if (!ID_CHARLA_.test(id) || !de || !texto || texto.length > 80) return { ok: false, motivo: 'datos' };
  const no = conCandado_(() => guardarCharla_(id, de, texto, p));
  return no || { ok: true, charla: charlaVista_() };
}

/** Dentro del candado. Devuelve la negativa, o null si quedó guardado (ahora o antes). */
function guardarCharla_(id, de, texto, p) {
  const datos = { ok: false, motivo: 'datos' }, ahora = Date.now(), todos = leer_('CHARLA', []);
  const ya = todos.find(m => m.id === id);
  if (ya) return ya.de === de ? null : datos;   // el id de otra persona: este mensaje no se guardó
  if (leer_('CHARLA_IDS', []).indexOf(id) >= 0) return null;

  let ms = todos.filter(charlaVive_);
  const nuevo = { id: id, de: de, para: [], texto: texto, t: ahora };
  if (p.re) {
    const original = ms.find(m => m.id === String(p.re));
    if (!original || original.para.indexOf(de) < 0) return datos;
    if (!persona_(de)) {   // un niño responde cada mensaje una vez cada 30 minutos
      const ultima = ms.filter(m => m.de === de && m.re === original.id).pop();
      if (ultima && ahora - ultima.t < ESPERA_NINO) return { ok: false, motivo: 'espera', hasta: ultima.t + ESPERA_NINO, texto: ultima.texto };
    }
    nuevo.para = [original.de];   // siempre vuelve a quien lo mandó
    nuevo.re = original.id;
    if (!original.resp) original.resp = id;
  } else {
    // sin `re` solo se les escribe a los papás, y nadie a sí mismo
    const para = String(p.para || '').split(',').map(persona_);
    if (para.some(x => !x || x === de)) return datos;
    nuevo.para = para.filter((x, i) => para.indexOf(x) === i);
    const papa = !!persona_(de), espera = papa ? ESPERA_PAPA : ESPERA_NINO;
    if (!(papa && p.igual === '1')) {
      const frena = ms.filter(m => m.de === de && !m.resp && ahora - m.t < espera && m.para.some(x => nuevo.para.indexOf(x) >= 0)).pop();
      if (frena) return { ok: false, motivo: 'espera', hasta: frena.t + espera, texto: frena.texto };
    }
  }

  const salen = todos.filter(m => !charlaVive_(m));
  ms.push(nuevo);
  while (ms.length > MAX_CHARLA || !cabeCharla_(ms)) {
    const i = ms.findIndex(m => m !== nuevo && !m.para.some(x => sinEntregar_(m, x)));
    if (i < 0) { console.warn('charla: no cabe otro mensaje sin botar uno que falta entregar'); return { ok: false, motivo: 'lleno' }; }
    salen.push(ms.splice(i, 1)[0]);
  }
  if (salen.length) recordarIds_('CHARLA_IDS', salen.map(m => m.id));   // antes de sacarlos: un reintento tardío no los repite
  escribir_('CHARLA', ms);
  return null;
}

// ------------------------------------------------------------------ entrega a los relojes
// TOQUES guarda por persona los avisos que esperan a su reloj: {id, de, texto, t}. Los dejan la acción `toque`
// (la app anterior, la batería y la fiesta de la tablet) y cieloToques_ (Cielo.gs), siempre con dejarToque_.
// Los de la batería tienen su propio cupo: ningún otro aviso los saca, aunque el reloj pase días apagado.
const MAX_TOQUES = 15, MAX_TOQUES_BATERIA = 5;
/** Así los manda la tablet (panel.html, revisarBateria). Un reloj no puede firmar como "La casa". */
function esBateria_(x) { return x.de === 'La casa' && /^Panel: la batería /.test(x.texto); }

/**
 * Le deja el aviso a cada destino en `ts` (dentro del candado; quien llama lo escribe). Nunca se rechaza:
 * si no hay campo salen los más viejos, y uno de batería solo sale para meter otro de batería.
 */
function dejarToque_(ts, destinos, de, texto) {
  const t = { id: nuevoId_(), de: de, texto: texto, t: Date.now() }, bateria = esBateria_(t);
  destinos.forEach(d => {
    const l = (ts[d] || []).concat([t]), clase = l.filter(x => esBateria_(x) === bateria);
    const salen = clase.slice(0, Math.max(0, clase.length - (bateria ? MAX_TOQUES_BATERIA : MAX_TOQUES)));
    ts[d] = l.filter(x => salen.indexOf(x) < 0);
  });
  while (!cabe_(ts)) {   // textos muy largos: sale el más viejo de todos
    let viejo = null, donde = '';
    Object.keys(ts).forEach(d => ts[d].forEach(x => {
      if (x !== t && (bateria || !esBateria_(x)) && (!viejo || (esBateria_(viejo) && !esBateria_(x)) ||
          (esBateria_(viejo) === esBateria_(x) && x.t < viejo.t))) { viejo = x; donde = d; }
    }));
    if (!viejo) break;
    ts[donde] = ts[donde].filter(x => x !== viejo);
  }
}

/** Los avisos guardados por la versión anterior no tienen id: se les calcula siempre el mismo. */
function idToque_(x) { return x.id || 'v' + Number(x.t || 0).toString(36) + idSugerida_(x.de + '|' + x.texto); }

/** Lo que espera al reloj de quien pregunta, del más viejo al más nuevo. No cambia nada. */
function toquesPendientes_() {
  const quien = PIDE_.quien;
  return (leer_('TOQUES', {})[quien] || []).map(x => ({ id: idToque_(x), de: x.de, texto: x.texto, t: x.t, charla: false }))
    .concat(leer_('CHARLA', []).filter(m => sinEntregar_(m, quien))
      .map(m => ({ id: m.id, de: m.de, texto: m.texto, t: m.t, charla: true })))
    .sort((a, b) => a.t - b.t);
}

/** Reloj viejo: no sabe confirmar, así que lo entregado se borra (avisos) o se anota en `ent` (mensajes). */
function toquesEntregar_() {
  return conCandado_(() => {
    const r = toquesPendientes_();
    anotarEntrega_(r.map(x => x.id), 'ent');
    return r.map(x => ({ de: x.de, texto: x.texto, t: x.t }));
  });
}

/** Reloj nuevo: ya mostró estos. Repetirlo no hace daño. */
function toquesRecibidos_(ids) {
  ids = String(ids || '').split(',').filter(Boolean);
  if (PIDE_.tablet || !ids.length) return;
  conCandado_(() => anotarEntrega_(ids, 'rec'));
}

/** Solo toca lo que es para quien pregunta. Dentro del candado. */
function anotarEntrega_(ids, campo) {
  const quien = PIDE_.quien, ahora = Date.now(), ms = leer_('CHARLA', []), ts = leer_('TOQUES', {});
  const suyos = ms.filter(m => ids.indexOf(m.id) >= 0 && m.para.indexOf(quien) >= 0 && !(m.rec && m.rec[quien]));
  suyos.forEach(m => {
    if (m.ent) delete m.ent[quien];
    m[campo] = Object.assign({}, m[campo]);
    m[campo][quien] = ahora;
  });
  if (suyos.length) escribir_('CHARLA', ms);
  const antes = ts[quien] || [], quedan = antes.filter(x => ids.indexOf(idToque_(x)) < 0);
  if (quedan.length === antes.length) return;
  if (quedan.length) ts[quien] = quedan; else delete ts[quien];
  escribir_('TOQUES', ts);
}

// ------------------------------------------------------------------ actualización de la app sin el computador
// La carpeta tiene panel.apk y version.json {codigo, nombre, tam, sha256}. La tablet pide la versión y luego el
// archivo por trozos; ella revisa el sha256. Aquí se compara solo el tamaño, para no cargar el archivo entero.
const CARPETA_APP = 'Panel de la casa (app)';
const TROZO_APP = 393216;            // múltiplo de 3: cada trozo en base64 termina completo
const MAX_APP = 48 * 1024 * 1024;    // Apps Script no maneja archivos de más de 50 MB

function esMio_(f) {
  const d = f.getOwner();
  return !!d && String(d.getEmail()).toLowerCase() === Session.getEffectiveUser().getEmail().toLowerCase();
}

/** Solo una carpeta del dueño: alguien podría compartirle otra con el mismo nombre. */
function carpetaApp_() {
  const it = DriveApp.getFoldersByName(CARPETA_APP);
  while (it.hasNext()) { const c = it.next(); if (!c.isTrashed() && esMio_(c)) return c; }
  return null;
}

/** Drive deja tener varios archivos con el mismo nombre: vale el último que se subió. */
function masNuevo_(carpeta, nombre) {
  const it = carpeta.getFilesByName(nombre);
  let r = null;
  while (it.hasNext()) {
    const f = it.next();
    if (!f.isTrashed() && (!r || f.getLastUpdated().getTime() > r.getLastUpdated().getTime())) r = f;
  }
  return r;
}

/** {codigo, nombre, tam, sha256, id, fecha} de lo que hay en Drive, o {codigo: 0, por} con la razón. */
function leerApp_() {
  const nada = por => ({ codigo: 0, por: por });
  const c = carpetaApp_();
  if (!c) return nada('no está la carpeta "' + CARPETA_APP + '"');
  const apk = masNuevo_(c, 'panel.apk'), fv = masNuevo_(c, 'version.json');
  if (!apk || !fv) return nada('falta ' + (apk ? 'version.json' : 'panel.apk'));
  if (fv.getSize() > 5000) return nada('version.json es demasiado grande');
  let v = null;
  try { v = JSON.parse(fv.getBlob().getDataAsString()); } catch (e) { /* dañado o a medio subir */ }
  const entero = (n, max) => Number.isInteger(n) && n > 0 && n <= max;
  if (!v || !entero(v.codigo, 2147483647) || !entero(v.tam, MAX_APP) || !/^[0-9a-f]{64}$/i.test(String(v.sha256))) {
    return nada('version.json no trae codigo, tam y sha256 válidos');
  }
  if (apk.getSize() !== v.tam) return nada('panel.apk mide ' + apk.getSize() + ' y version.json dice ' + v.tam);
  return { codigo: v.codigo, nombre: String(v.nombre || '').slice(0, 40), tam: v.tam, sha256: String(v.sha256).toLowerCase(),
           id: apk.getId(), fecha: apk.getLastUpdated().getTime() };
}

/** Se recuerda 5 minutos: son varias consultas a Drive, y la tablet pide muchos trozos seguidos. */
function infoApp_(fresca) {
  const c = CacheService.getScriptCache(), v = fresca ? null : c.get('app_info');
  if (v) return JSON.parse(v);
  const r = leerApp_();
  c.put('app_info', JSON.stringify(r), 5 * 60);
  return r;
}

function version_() {
  const i = infoApp_();
  if (!i.codigo) return { codigo: 0 };
  return { codigo: i.codigo, nombre: i.nombre, tam: i.tam, sha256: i.sha256, partes: Math.ceil(i.tam / TROZO_APP), trozo: TROZO_APP };
}

function appParte_(p) {
  if (!/^\d{1,10}$/.test(String(p.codigo || '')) || !/^\d{1,4}$/.test(String(p.n || ''))) return { ok: false, motivo: 'datos' };
  const codigo = Number(p.codigo), n = Number(p.n);
  let i = infoApp_(), f = null;
  // si subieron otro archivo después de leer la versión, lo recordado ya no sirve
  const igual = () => {
    if (!i.codigo) return false;
    try { f = DriveApp.getFileById(i.id); } catch (e) { return false; }
    return !f.isTrashed() && f.getLastUpdated().getTime() === i.fecha;
  };
  if (i.codigo !== codigo || !igual()) {
    i = infoApp_(true);
    if (i.codigo !== codigo || !igual()) return { ok: false, motivo: 'cambio' };
  }
  const ini = n * TROZO_APP;
  if (ini >= i.tam) return { ok: false, motivo: 'datos' };
  return { n: n, codigo: codigo, datos: Utilities.base64Encode(trozoApp_(f, ini, Math.min(TROZO_APP, i.tam - ini))) };
}

/** Pide a Drive solo ese pedazo; si Drive no lo da así, carga el archivo y lo corta. */
function trozoApp_(f, ini, largo) {
  let b = null;
  try {
    const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(f.getId()) + '?alt=media', {
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), Range: 'bytes=' + ini + '-' + (ini + largo - 1) },
      muteHttpExceptions: true });
    if (r.getResponseCode() === 206) b = r.getContent();
    else console.warn('trozo de la app: Drive respondió ' + r.getResponseCode());
  } catch (e) { console.warn('trozo de la app: ' + e); }
  if (!b || b.length !== largo) b = f.getBlob().getBytes().slice(ini, ini + largo);
  if (b.length !== largo) throw new Error('el archivo de la app cambió de tamaño');
  return b;
}

/**
 * Para ejecutar desde el editor si olvidaron el PIN para salir del panel: en menos de un minuto la tablet lo borra
 * y pide crear otro. El PIN nunca llega a Google; solo se manda la orden, con la hora.
 */
function quitarPinPanel() {
  PROPS.setProperty('PIN_BORRADO', String(Date.now()));
  console.log('Listo. La tablet borra el PIN la próxima vez que consulte (de noche, hasta 3 minutos).');
}

/**
 * Para ejecutar desde el editor después de subir una versión: crea la carpeta si falta y dice en el registro si
 * panel.apk es de verdad el de version.json. Es lo único que carga el archivo entero.
 */
function revisarApp() {
  if (!carpetaApp_()) { DriveApp.createFolder(CARPETA_APP); console.log('Se creó la carpeta "' + CARPETA_APP + '". Sube ahí panel.apk y version.json.'); }
  const i = infoApp_(true);
  if (!i.codigo) { console.warn('La tablet no verá ninguna versión: ' + i.por); return false; }
  const f = DriveApp.getFileById(i.id);
  const sha = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, f.getBlob().getBytes())
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
  const bien = sha === i.sha256;
  if (bien) console.log('Bien: panel.apk es la versión ' + i.nombre + ' (' + i.codigo + '), ' + i.tam + ' bytes.');
  else console.warn('panel.apk NO es el de version.json (el sha256 no coincide): sube los dos otra vez. La tablet lo va a rechazar.');
  // el archivo lleva adentro las claves de la casa
  if ([f, carpetaApp_()].some(x => x && x.getSharingAccess() !== DriveApp.Access.PRIVATE)) {
    console.warn('OJO: la carpeta o panel.apk se pueden abrir con un enlace. Déjalos en "Restringido".');
  }
  return bien;
}

// ------------------------------------------------------------------ tareas que se aprenden
// Cada tarea que se agrega queda en TAREAS_HIST como [texto, para, fecha]. Si una tarea se agregó
// el mismo día de la semana en al menos 3 de las últimas 5 semanas, ese día el panel la sugiere en gris.
// Para que vuelva a aprender de cero: borrar la propiedad TAREAS_HIST.
const HIST_DIAS = 56, HIST_MAX = 150, MAX_SUGERIDAS = 2;
const DIAS_PLURAL = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];

/** Para comparar: minúsculas, sin espacios de más; las tildes se dejan. */
function claveTarea_(t) { return String(t || '').replace(/\s+/g, ' ').trim().toLowerCase(); }
function idSugerida_(clave) {   // corto y estable, para que la tablet lo devuelva
  let h = 5381;
  for (let i = 0; i < clave.length; i++) h = ((h * 33) ^ clave.charCodeAt(i)) >>> 0;
  return 's' + h.toString(36);
}
/** 'yyyy-MM-dd' + n días (la fecha ya está en la zona de la casa). */
function sumarDias_(fecha, n) {
  const d = new Date(fecha + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const diaSemana_ = fecha => new Date(fecha + 'T12:00:00Z').getUTCDay();

/** Anota tareas recién agregadas ({texto, para}). Se llama dentro del candado; si falla, la tarea igual se guarda. */
function anotarHist_(tareas) {
  try { anotar_(tareas); } catch (e) { console.warn('historial: ' + e); }
}
function anotar_(tareas) {
  const dia = hoy_(), desde = sumarDias_(dia, -HIST_DIAS);
  let hs = leer_('TAREAS_HIST', []);
  hs = (Array.isArray(hs) ? hs : []).filter(h => Array.isArray(h) && h[2] >= desde);   // si se dañó, empieza de nuevo
  tareas.forEach(t => {
    const texto = String(t.texto || '').replace(/\s+/g, ' ').trim().slice(0, 120), k = claveTarea_(texto);
    if (!k || hs.some(h => h[2] === dia && claveTarea_(h[0]) === k)) return;   // una vez por día basta
    hs.push([texto, t.para || 'Ambos', dia]);
  });
  hs = hs.slice(-HIST_MAX);
  while (hs.length && !cabe_(hs)) hs.shift();
  escribir_('TAREAS_HIST', hs);
}

/** La tarea que se agregó hoy pasó a otro día: lo de hoy no cuenta para aprender. */
function olvidarHoy_(texto) {
  try {
    const dia = hoy_(), k = claveTarea_(texto), hs = leer_('TAREAS_HIST', []);
    const quedan = hs.filter(h => !(h[2] === dia && claveTarea_(h[0]) === k));
    if (quedan.length !== hs.length) escribir_('TAREAS_HIST', quedan);
  } catch (e) { console.warn('historial: ' + e); }
}

/** Hasta 2 tareas que la casa suele agregar el día de hoy y que todavía no están en la lista. */
function sugeridas_(tareas) {
  const hs = leer_('TAREAS_HIST', []);
  if (!Array.isArray(hs) || !hs.length) return [];
  const dia = hoy_(), sem = diaSemana_(dia);
  const semanas = [1, 2, 3, 4, 5].map(n => sumarDias_(dia, -7 * n));
  const semana = [1, 2, 3, 4, 5, 6, 7].map(n => sumarDias_(dia, -n));
  const no = leer_('TAREAS_NO', {});
  const descartadas = no.dia === dia ? (no.ids || []) : [];
  const yaEstan = {};
  (tareas || []).forEach(t => { yaEstan[claveTarea_(t.texto)] = true; });
  hs.forEach(h => { if (h[2] === dia) yaEstan[claveTarea_(h[0])] = true; });   // agregada hoy y borrada: no insistir
  const grupos = {};
  hs.forEach(h => {
    const k = claveTarea_(h[0]);
    const g = grupos[k] || (grupos[k] = { texto: h[0], fechas: {}, semana: {}, para: {}, ultima: '' });
    if (semanas.indexOf(h[2]) >= 0) {
      g.fechas[h[2]] = true;
      g.para[h[1]] = (g.para[h[1]] || 0) + 1;
    }
    if (semana.indexOf(h[2]) >= 0) g.semana[h[2]] = true;
    if (h[2] >= g.ultima) { g.ultima = h[2]; g.texto = h[0]; }   // se muestra como se escribió la última vez
  });
  return Object.keys(grupos).map(k => {
    const g = grupos[k], n = Object.keys(g.fechas).length;
    const para = Object.keys(g.para).sort((a, b) => g.para[b] - g.para[a])[0] || 'Ambos';
    const diario = Object.keys(g.semana).length >= 5;
    return { id: idSugerida_(k), texto: g.texto, para: paraTarea_(para), n: n, ultima: g.ultima,
             razon: diario ? 'casi todos los días' : (n === 5 ? 'todos los ' : 'casi todos los ') + DIAS_PLURAL[sem] };
  })
    .filter(s => s.n >= 3 && !yaEstan[claveTarea_(s.texto)] && descartadas.indexOf(s.id) < 0)
    .sort((a, b) => b.n - a.n || (a.ultima < b.ultima ? 1 : -1))
    .slice(0, MAX_SUGERIDAS)
    .map(s => ({ id: s.id, texto: s.texto, para: s.para, razon: s.razon }));
}

function datos_() {
  const tareas = tareasVista_();
  let sugeridas = [];
  try { sugeridas = sugeridas_(tareas); } catch (e) { console.warn('sugeridas: ' + e); }
  return {
    api: 2,   // la app nueva sabe con esto que el script conoce charla_enviar, tarea_fecha y version
    actualizado: new Date().toISOString(),
    alias: alias_(),
    personas: personas_(),
    ninos: soloNinos_(),
    charla: charlaVista_(),
    clima: conCache_('clima', 15 * 60, clima_),
    trm: prop_('TRM', 'si').toLowerCase() === 'no' ? null : conCache_('trm', 60 * 60, trm_),
    accion: ACCION ? conCache_('accion', 5 * 60, accionBolsa_) : null,
    verso: conCache_('verso', 30 * 60, verso_),
    cuentas: cuentas_(),
    fechas: fechas_(366).slice(0, 12),   // la página Fechas de la app nueva
    cielo: conCache_('cielo', 30 * 60, cielo_),   // Cielo.gs
    tareas: tareas,
    sugeridas: sugeridas,
    mensajes: leer_('MENSAJES', []),
    fotos: leer_('FOTOS', []),
    dibujos: dibujosDatos_(),
    pinBorrado: PIDE_.tablet ? prop_('PIN_BORRADO', '') : undefined,   // ver quitarPinPanel
  };
}

function conCache_(k, seg, fn) {
  const c = CacheService.getScriptCache();
  const v = c.get(k);
  if (v) return JSON.parse(v);
  try {
    const r = fn();
    const s = JSON.stringify(r);
    c.put(k, s, seg);
    if (todas_()['ULTIMO_' + k] !== s) guardarProp_('ULTIMO_' + k, s);   // solo si cambió
    return r;
  } catch (e) {
    console.warn(k + ': ' + e);
    return leer_('ULTIMO_' + k, null);  // el último dato bueno
  }
}

// ------------------------------------------------------------------ datos de afuera
const CLIMA = {
  0: 'Despejado', 1: 'Casi despejado', 2: 'Parcialmente nublado', 3: 'Nublado', 45: 'Niebla', 48: 'Niebla',
  51: 'Llovizna débil', 53: 'Llovizna', 55: 'Llovizna fuerte', 61: 'Lluvia débil', 63: 'Lluvia',
  65: 'Lluvia fuerte', 80: 'Chubascos', 81: 'Chubascos fuertes', 82: 'Aguacero', 95: 'Tormenta',
  96: 'Tormenta con granizo', 99: 'Tormenta fuerte',
};
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function getJson_(url) {
  const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (r.getResponseCode() !== 200) throw new Error(url.split('?')[0] + ' respondió ' + r.getResponseCode());
  return JSON.parse(r.getContentText());
}

function clima_() {
  const d = getJson_('https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON +
    '&timezone=America%2FBogota&forecast_days=3' +
    '&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max');
  const dd = d.daily;
  return {
    temp: Math.round(d.current.temperature_2m),
    desc: CLIMA[d.current.weather_code] || '',
    dias: dd.time.map((t, i) => ({
      nombre: i === 0 ? 'Hoy' : DIAS[new Date(t + 'T12:00:00').getDay()],
      desc: CLIMA[dd.weather_code[i]] || '',
      max: Math.round(dd.temperature_2m_max[i]), min: Math.round(dd.temperature_2m_min[i]),
      lluvia: dd.precipitation_probability_max[i],
    })),
  };
}

function trm_() {
  const d = getJson_('https://www.datos.gov.co/resource/32sa-8pi3.json?$order=vigenciadesde%20DESC&$limit=2');
  const v = parseFloat(d[0].valor), antes = parseFloat(d[1].valor);
  return { valor: v, cambio: Math.round((v - antes) * 100) / 100, fecha: d[0].vigenciadesde.slice(0, 10) };
}

function accionBolsa_() {
  const d = getJson_('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(ACCION) + '?range=1d&interval=1d');
  const m = d.chart.result[0].meta;
  const antes = m.chartPreviousClose || m.previousClose;
  const nombre = (m.longName || ACCION).replace(/,?\s*Inc\.?$/, '');
  return { simbolo: ACCION, nombre: nombre, precio: m.regularMarketPrice,
           pct: antes ? (m.regularMarketPrice - antes) / antes * 100 : 0 };
}

// ------------------------------------------------------------------ fotos
/** ¿La foto es del panel? Las del carrusel, o una guardada en las carpetas del panel. */
function fotoDelPanel_(id) {
  if (leer_('FOTOS', []).some(f => f.id === id)) return true;
  try {
    const dentro = [prop_('CARPETA_ID', ''), prop_('CARPETA_GUARDADAS_ID', '')].filter(Boolean);
    const ps = DriveApp.getFileById(String(id)).getParents();
    while (ps.hasNext()) if (dentro.indexOf(ps.next().getId()) >= 0) return true;
  } catch (e) { }
  return false;
}

function foto_(id) {
  id = String(id || '');
  if (!fotoDelPanel_(id) && !esDibujo_(id)) return { error: 'foto' };
  // Drive genera una versión reducida; la tablet es vieja y no necesita el original
  const b0 = miniatura_(id, 1024);
  if (b0) return { tipo: b0.getContentType() || 'image/jpeg', data: Utilities.base64Encode(b0.getBytes()) };
  const b = DriveApp.getFileById(id).getBlob();
  if (b.getBytes().length > 1500000) return { error: 'grande' };  // aún sin miniatura: la próxima vuelta
  return { tipo: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) };
}

/** La miniatura que Drive ya generó, del tamaño pedido (lado mayor en píxeles), o null. */
function miniatura_(id, tam) {
  const token = ScriptApp.getOAuthToken();
  try {
    const meta = JSON.parse(UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id +
      '?fields=thumbnailLink', { headers: { Authorization: 'Bearer ' + token } }).getContentText());
    if (meta.thumbnailLink) {
      const r = UrlFetchApp.fetch(meta.thumbnailLink.replace(/=s\d+$/, '=s' + tam),
        { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
      if (r.getResponseCode() === 200) return r.getBlob();
    }
  } catch (e) { console.warn('miniatura ' + id + ': ' + e); }
  return null;
}

// ------------------------------------------------------------------ galería de dibujos
// Correo con asunto "dibujo Ana: El perro volador" y las fotos de los dibujos adjuntas.
// Cada dibujo queda en Drive, en una carpeta por niño dentro de "Panel de la casa (dibujos)".
// El panel nunca borra ni mueve esos archivos: las carpetas son el archivo completo;
// la propiedad DIBUJOS es solo un índice corto de los últimos.
const TECNICA_DEF = 'Dibujo sobre papel';
const MAX_INDICE_DIBUJOS = 60, MAX_LIBRO = 100;
const MESES_ = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre',
  'octubre', 'noviembre', 'diciembre'];

/** Minúsculas y sin tildes, letra por letra (no cambia el largo del texto ya normalizado). */
function sinTildes_(s) {
  return String(s || '').toLowerCase().replace(/[áàäâã]/g, 'a').replace(/[éèëê]/g, 'e').replace(/[íìïî]/g, 'i')
    .replace(/[óòöôõ]/g, 'o').replace(/[úùüû]/g, 'u').replace(/ñ/g, 'n');
}
const nfc_ = s => (String.prototype.normalize ? String(s).normalize('NFC') : String(s));

/** El niño de NINOS con ese nombre (sin importar mayúsculas ni tildes), o null. */
function ninoDe_(x) {
  const k = sinTildes_(nfc_(String(x || '').replace(/\s+/g, ' ').trim()));
  const a = apodo_(x), k2 = a && sinTildes_(nfc_(a));
  return ninos_().find(n => sinTildes_(nfc_(n)) === k) || (k2 && ninos_().find(n => sinTildes_(nfc_(n)) === k2)) || null;
}

/** "dibujo Ana: El perro volador", "Dibujo de Ana María Mi casa" → {nino, titulo}; si no es un niño de NINOS, null. */
function leerDibujo_(asunto) {
  const m = String(asunto || '').match(/^\s*dibujos?(?:\s+de)?(?=[\s:])[\s:]*(.*)$/i);
  if (!m) return null;
  const resto = nfc_(m[1].replace(/\s+/g, ' ').trim()), r = sinTildes_(resto);
  // el nombre más largo primero: "Ana María" antes que "Ana"
  const ninos = ninos_().concat(apodos_().map(x => x[0]).filter(ninoDe_)).sort((a, b) => b.length - a.length);
  for (const n of ninos) {
    const k = sinTildes_(nfc_(n));
    if (r.indexOf(k) === 0 && (r.length === k.length || /[\s:,.;\-–—]/.test(r.charAt(k.length)))) {
      const titulo = resto.slice(k.length).replace(/^[\s:,.;\-–—]+/, '').trim().slice(0, 80);
      return { nino: ninoDe_(n), titulo: titulo || 'Sin título' };
    }
  }
  return null;
}

/** La primera línea del correo, si nombra una técnica ("crayola", "acuarela y marcador"…). */
function tecnicaDe_(texto) {
  const l = String(texto || '').split('\n')[0].trim();
  if (!l || l.length > 60) return TECNICA_DEF;
  if (!/(^|[^a-z])(crayol|crayon|colores|lapi|marcador|plumon|acuarel|tempera|vinilo|pintura|plastilina|collage|tiza|pastel|carboncillo|lapicero|esfero|oleo|acrilic|recort)/
    .test(sinTildes_(l))) return TECNICA_DEF;
  return (l.charAt(0).toUpperCase() + l.slice(1)).slice(0, 40);
}

function carpetaPorNombre_(padre, nombre) {
  const it = padre ? padre.getFoldersByName(nombre) : DriveApp.getFoldersByName(nombre);
  while (it.hasNext()) { const c = it.next(); if (!c.isTrashed()) return c; }
  return padre ? padre.createFolder(nombre) : DriveApp.createFolder(nombre);
}

function carpetaDibujos_() {
  const id = prop_('DIBUJOS_CARPETA', '');
  if (id) { try { const c = DriveApp.getFolderById(id); if (!c.isTrashed()) return c; } catch (e) { /* se busca o se crea */ } }
  const c = carpetaPorNombre_(null, CARPETA_DIBUJOS);
  guardarProp_('DIBUJOS_CARPETA', c.getId());
  return c;
}

function carpetaNino_(nino) {
  const ids = leer_('DIBUJOS_CARPETAS', {});
  if (ids[nino]) { try { const c = DriveApp.getFolderById(ids[nino]); if (!c.isTrashed()) return c; } catch (e) { /* se busca o se crea */ } }
  const c = carpetaPorNombre_(carpetaDibujos_(), nino);
  ids[nino] = c.getId();
  escribir_('DIBUJOS_CARPETAS', ids);
  return c;
}

function extension_(tipo, nombre) {
  const t = String(tipo || '').toLowerCase().split('/')[1] || '';
  if (t === 'jpeg' || t === 'jpg') return '.jpg';
  if (t) return '.' + t;
  return (String(nombre || '').match(/\.\w+$/) || ['.jpg'])[0].toLowerCase();
}

/** Guarda los dibujos en la carpeta del niño y los pone al principio del índice. Dentro del candado. */
function guardarDibujos_(d, imagenes, fecha, tecnica) {
  const c = carpetaNino_(d.nino), lista = leer_('DIBUJOS', []);
  const base = fecha + ' ' + d.titulo.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  imagenes.forEach((a, i) => {
    const f = c.createFile(a.copyBlob().setName(base + (i ? ' ' + (i + 1) : '') + extension_(a.getContentType(), a.getName())));
    try { f.setDescription(JSON.stringify({ nino: d.nino, titulo: d.titulo, fecha: fecha, tecnica: tecnica })); }
    catch (e) { console.warn('descripción del dibujo: ' + e); }
    const x = { id: f.getId(), nino: d.nino, titulo: d.titulo.slice(0, 60), fecha: fecha, t: Date.now() };
    if (tecnica !== TECNICA_DEF) x.tecnica = tecnica;
    lista.unshift(x);
  });
  escribir_('DIBUJOS', recortarIndice_(lista));
}

/** El índice guarda los últimos dibujos que quepan en una propiedad (Drive tiene todos). */
function recortarIndice_(l) {
  l = l.slice(0, MAX_INDICE_DIBUJOS);
  while (l.length > 1 && !cabe_(l)) l.pop();
  return l;
}

/** Para la tablet: el dibujo nuevo (si llegó en las últimas 48 h) y los últimos 20 para el carrusel. */
function dibujosDatos_() {
  const l = leer_('DIBUJOS', []), n = l[0];
  const nuevo = n && Date.now() - (n.t || 0) < 48 * 3600000
    ? { id: n.id, nino: n.nino, titulo: n.titulo, fecha: n.fecha, tecnica: n.tecnica || TECNICA_DEF } : null;
  return { nuevo: nuevo, lista: l.slice(0, 20).map(d => ({ id: d.id, nino: d.nino, titulo: d.titulo, fecha: d.fecha })) };
}

/** Solo imágenes del índice o de las carpetas de los niños; nunca un archivo cualquiera de Drive. */
function esDibujo_(id) {
  if (leer_('DIBUJOS', []).some(d => d.id === id)) return true;
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(id)) return false;
  const mapa = leer_('DIBUJOS_CARPETAS', {}), carpetas = Object.keys(mapa).map(k => mapa[k]);
  if (!carpetas.length) return false;
  try {
    const f = DriveApp.getFileById(id);
    if (f.isTrashed() || !/^image\//.test(f.getMimeType())) return false;
    const ps = f.getParents();
    while (ps.hasNext()) if (carpetas.indexOf(ps.next().getId()) >= 0) return true;
  } catch (e) { /* no existe o no hay permiso */ }
  return false;
}

/** Los dibujos de una carpeta hechos en ese año, del más viejo al más nuevo. */
function dibujosDeCarpeta_(c, anio) {
  const r = [], it = c.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (!/^image\//.test(f.getMimeType()) || f.isTrashed()) continue;
    let info = {};
    try { info = JSON.parse(f.getDescription() || '{}') || {}; } catch (e) { /* puesto a mano en Drive */ }
    const mm = String(f.getName()).match(/^(\d{4}-\d{2}-\d{2})\s+(.*)\.\w+$/);
    const fecha = String(info.fecha || (mm ? mm[1] : Utilities.formatDate(f.getDateCreated(), ZONA, 'yyyy-MM-dd')));
    if (fecha.slice(0, 4) !== anio) continue;
    r.push({ id: f.getId(), titulo: String(info.titulo || (mm ? mm[2] : '') || 'Sin título'), fecha: fecha,
             tecnica: String(info.tecnica || TECNICA_DEF) });
  }
  return r.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
}

/** Si son más de max, se escogen repartidos a lo largo del año (el primero y el último siempre). */
function muestra_(l, max) {
  if (l.length <= max) return l;
  const r = [];
  for (let i = 0; i < max; i++) r.push(l[Math.round(i * (l.length - 1) / (max - 1))]);
  return r;
}

/** Acción 'dibujos' (nino, anio): los dibujos de ese niño en ese año, del más viejo al más nuevo, máximo 40. */
function dibujosDe_(nino, anio) {
  const n = ninoDe_(nino);
  anio = /^\d{4}$/.test(String(anio || '')) ? String(anio) : hoy_().slice(0, 4);
  const id = n && leer_('DIBUJOS_CARPETAS', {})[n];
  if (!id) return { fotos: [] };
  const cache = CacheService.getScriptCache(), k = 'dibujos_' + anio + '_' + id, v = cache.get(k);
  if (v) return JSON.parse(v);
  const r = { fotos: muestra_(dibujosDeCarpeta_(DriveApp.getFolderById(id), anio), 40)
    .map(d => ({ id: d.id, titulo: d.titulo, fecha: d.fecha })) };
  try { cache.put(k, JSON.stringify(r), 10 * 60); } catch (e) { /* muy grande para la caché */ }
  return r;
}

// ------------------------------------------------------------------ libro del año (diciembre)
/**
 * Arma (o rehace) en la carpeta de cada niño la presentación "Dibujos de Ana 2026", un dibujo por página.
 * Se puede ejecutar a mano desde el editor; la primera vez pide el permiso de Presentaciones de Google.
 */
function armarLibrosDibujos() {
  const n = librosDibujos_(true);
  console.log(n ? 'Libros armados: ' + n : 'No hay dibujos para armar libros en las carpetas de los niños.');
}

/** Los años que tocan: en diciembre el de hoy; del 1 al 7 de enero, el que acaba de pasar. A mano, siempre también el de hoy. */
function aniosLibro_(aMano) {
  const hoy = hoy_(), anio = hoy.slice(0, 4), dia = hoy.slice(5), r = [];
  if (dia <= '01-07') r.push(String(Number(anio) - 1));
  if (aMano || dia >= '12-01') r.push(anio);
  return r;
}

/** Desde revisarCorreo: cada libro se revisa una vez al día, y se arma o se rehace si cambió el número de dibujos. */
function libroDelDia_() {
  try { librosDibujos_(false); } catch (e) { console.warn('libro de dibujos: ' + e); }
}

/** LIBROS_DIBUJOS guarda por libro {id, n}: la presentación y con cuántos dibujos quedó. Antes era solo el id. */
function libroGuardado_(k) {
  const v = leer_('LIBROS_DIBUJOS', {})[k];
  return typeof v === 'string' ? { id: v, n: -1 } : v || null;
}
function guardarLibro_(k, id, n) {
  conCandado_(() => { const h = leer_('LIBROS_DIBUJOS', {}); h[k] = { id: id, n: n }; escribir_('LIBROS_DIBUJOS', h); });
}

function librosDibujos_(aMano) {
  const dia = hoy_(), ids = leer_('DIBUJOS_CARPETAS', {});
  let armados = 0;
  aniosLibro_(aMano).forEach(anio => ninos_().forEach(n => {
    const k = n + ' ' + anio;
    if (!ids[n]) return;
    if (!aMano) {
      if (armados) return;   // uno por ejecución, para no pasarse del tiempo; el siguiente, en 5 minutos
      const rev = leer_('LIBROS_REVISADOS', {}), hoy = rev.dia === dia ? rev.libros : [];
      if (hoy.indexOf(k) >= 0) return;
      // se anota antes: si algo falla o se pasa del tiempo, se intenta mañana, no cada 5 minutos
      conCandado_(() => escribir_('LIBROS_REVISADOS', { dia: dia, libros: hoy.concat([k]) }));
    }
    const carpeta = DriveApp.getFolderById(ids[n]), hecho = libroGuardado_(k);
    const todos = dibujosDeCarpeta_(carpeta, anio);
    if (!todos.length || (!aMano && hecho && hecho.n === todos.length)) return;
    const id = armarLibro_(n, anio, muestra_(todos, MAX_LIBRO), carpeta, hecho && hecho.id);
    guardarLibro_(k, id, todos.length);
    armados++;
  }));
  return armados;
}

function fechaLarga_(f) { const p = String(f).split('-'); return Number(p[2]) + ' de ' + (MESES_[Number(p[1]) - 1] || ''); }

function cajaTexto_(pagina, s, x, y, w, h, tam, cursiva) {
  const caja = pagina.insertTextBox(s, x, y, w, h);
  const st = caja.getText().getTextStyle();
  st.setFontFamily('Georgia').setFontSize(tam).setForegroundColor('#16161A');
  if (cursiva) st.setItalic(true);
  caja.getText().getParagraphStyle().setParagraphAlignment(SlidesApp.ParagraphAlignment.CENTER);
  return caja;
}

function armarLibro_(nino, anio, dibujos, carpeta, idViejo) {
  const inicio = Date.now(), nombre = 'Dibujos de ' + nino + ' ' + anio;
  let pres = null;
  if (idViejo) {   // se rehace la misma presentación (los dibujos no se tocan)
    let esta = false;
    try { esta = !DriveApp.getFileById(idViejo).isTrashed(); } catch (e) { /* la borraron: se crea otra */ }
    if (esta) {      // si está pero hoy no se deja abrir, el error sale de aquí: se intenta mañana, sin crear una copia
      pres = SlidesApp.openById(idViejo);
      pres.getSlides().slice(1).forEach(s => s.remove());
    }
  }
  if (!pres) {
    pres = SlidesApp.create(nombre);
    guardarLibro_(nino + ' ' + anio, pres.getId(), -1);   // de una vez: si se corta, mañana se sigue con esta misma
    DriveApp.getFileById(pres.getId()).moveTo(carpeta);
  }
  const W = pres.getPageWidth(), H = pres.getPageHeight(), margen = 24, pie = 54;
  const portada = pres.getSlides()[0];
  portada.getPageElements().forEach(e => e.remove());
  cajaTexto_(portada, 'Dibujos de ' + nino, 40, H * 0.30, W - 80, 70, 44, true);
  cajaTexto_(portada, anio, 40, H * 0.30 + 76, W - 80, 44, 26, false);
  cajaTexto_(portada, dibujos.length === 1 ? '1 dibujo' : dibujos.length + ' dibujos', 40, H * 0.30 + 124, W - 80, 30, 14, false);
  for (const d of dibujos) {
    if (Date.now() - inicio > 270000) { console.warn('libro de ' + nino + ': se acabó el tiempo; ejecuta armarLibrosDibujos a mano'); break; }
    const pag = pres.appendSlide(SlidesApp.PredefinedLayout.BLANK);
    try {
      const blob = miniatura_(d.id, 1600) || DriveApp.getFileById(d.id).getBlob();
      const img = pag.insertImage(blob);
      const alto = H - margen - pie, e = Math.min((W - 2 * margen) / img.getWidth(), alto / img.getHeight());
      const w = img.getWidth() * e, h = img.getHeight() * e;
      img.setWidth(w).setHeight(h).setLeft((W - w) / 2).setTop(margen + (alto - h) / 2);
    } catch (e) { console.warn('libro, dibujo ' + d.id + ': ' + e); }
    const txt = d.titulo + ' · ' + fechaLarga_(d.fecha);
    const caja = cajaTexto_(pag, txt, margen, H - pie, W - 2 * margen, pie - 12, 18, true);
    caja.getText().getRange(d.titulo.length, txt.length).getTextStyle().setItalic(false).setFontSize(14);
  }
  pres.saveAndClose();
  return pres.getId();
}

// ------------------------------------------------------------------ correo
/** Borra de verdad las tareas tachadas en días anteriores (si no, se acumularían hasta el límite). */
function limpiarTareas_() {
  const dia = hoy_();
  conCandado_(() => {
    const ts = leer_('TAREAS', []);
    const quedan = ts.filter(t => !t.hecha || t.dia === dia);
    if (quedan.length !== ts.length) escribir_('TAREAS', quedan);
    const hoy = Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd');
    const fs = leer_('FECHAS', FECHAS_INICIALES);
    const vigentes = fs.filter(f => f.fecha.length === 5 || f.fecha >= hoy);
    if (vigentes.length !== fs.length) escribir_('FECHAS', vigentes);
    const ms = leer_('CHARLA', []), siguen = ms.filter(charlaVive_);
    if (siguen.length !== ms.length) {
      recordarIds_('CHARLA_IDS', ms.filter(m => !charlaVive_(m)).map(m => m.id));
      escribir_('CHARLA', siguen);
    }
  });
}

function revisarCorreo() {
  try { limpiarTareas_(); } catch (e) { console.warn('limpiar: ' + e); }
  try { cieloToques_(); } catch (e) { console.warn('cielo: ' + e); }   // Cielo.gs: avisos del cielo a los relojes
  const alias = alias_();
  if (!alias) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  EN_CANDADO_ = true;
  releer_();
  try {
    const yo = Session.getEffectiveUser().getEmail().toLowerCase();
    const hilos = GmailApp.search('to:' + alias + ' newer_than:7d', 0, 25);
    const vistos = leer_('VISTOS', []);
    // FALLOS cuenta los intentos de cada correo que no ha salido bien: a los 3 se deja
    const fallos = leer_('FALLOS', {});
    let pendiente = false;    // hay ids en `vistos` sin guardar
    const guardarVistos = () => { escribir_('VISTOS', vistos.slice(-300)); pendiente = false; };
    const dejar = id => { vistos.push(id); guardarVistos(); console.error('se deja el correo ' + id); };
    hilos.reverse().forEach(h => {
      let ms = [];
      try { ms = h.getMessages(); } catch (e) { console.error('hilo: ' + e); }
      ms.forEach(m => {
        let id = '';
        try { id = m.getId(); } catch (e) { console.error('correo sin id: ' + e); }
        if (!id || vistos.indexOf(id) >= 0) return;
        if (fallos[id] >= 3) { dejar(id); return; }   // la última vez se llevó por delante la ejecución entera
        let intento = 0;
        const anotarIntento = () => { intento = fallos[id] = (fallos[id] || 0) + 1; escribir_('FALLOS', fallos); };
        try {
          if ((m.getTo() + ',' + m.getCc()).toLowerCase().indexOf(alias) < 0) { vistos.push(id); pendiente = true; return; }
          anotarIntento();    // antes de procesarlo: si Google corta aquí, el intento ya quedó contado
          procesar_(m, yo);
        } catch (e) {
          if (!intento) anotarIntento();
          console.error('correo ' + id + ' (intento ' + intento + '): ' + e);
          if (intento >= 3) dejar(id);
          return;
        }
        // se guarda correo por correo: si la ejecución se corta después, este no se repite
        vistos.push(id);
        guardarVistos();
      });
    });
    if (pendiente) guardarVistos();
    const quedan = Object.keys(fallos).filter(id => vistos.indexOf(id) < 0);
    if (quedan.length !== Object.keys(fallos).length) {
      const f = {};
      quedan.forEach(id => { f[id] = fallos[id]; });
      escribir_('FALLOS', f);
    }
  } finally {
    EN_CANDADO_ = false;
    lock.releaseLock();
  }
  libroDelDia_();   // fuera del candado: puede tardar unos minutos y la tablet debe poder escribir
}

function remitente_(m) {
  const de = m.getFrom();
  const correo = ((de.match(/<([^>]+)>/) || [])[1] || de).trim().toLowerCase();
  const nombre = (de.replace(/<[^>]+>/, '').replace(/"/g, '').trim() || correo.split('@')[0]);
  return { correo: correo, nombre: nombre };
}

function confiable_(m, r, yo) {
  if (permitidos_().indexOf(r.correo) < 0) return false;
  const auth = String(m.getHeader('Authentication-Results') || '').toLowerCase();
  if (!auth) return r.correo === yo;  // sin cabecera: solo si lo mandó la propia cuenta
  if (/(dmarc|spf|dkim)=fail/.test(auth)) return false;
  if (/dmarc=pass/.test(auth)) return true;
  return dkimDelRemitente_(auth, r.correo);
}

/** Sin resultado DMARC: vale solo una firma DKIM del mismo dominio del remitente, no de cualquier dominio. */
function dkimDelRemitente_(auth, correo) {
  const dominio = correo.split('@')[1] || '';
  const re = /dkim=pass[^;]*?header\.(?:i=[^@\s;]*@|d=)([a-z0-9.-]+)/g;
  let x;
  while ((x = re.exec(auth))) {
    const d = x[1];
    if (dominio && (d === dominio || dominio.endsWith('.' + d))) return true;
  }
  return false;
}

// Lo que el programa de correo pone solo: "Enviado desde mi iPhone", "Sent from Mail for Windows", "Obtener Outlook para Android".
// Se quita únicamente si la línea entera es eso: cada palabra tiene que ser de esta lista.
const FIRMA_APARATO_ = 'iphone|ipad|ipod|mac|macbook|imac|apple|watch|ios|android|windows|samsung|galaxy|huawei|honor|xiaomi|redmi|poco|' +
  'motorola|moto|oppo|vivo|realme|oneplus|pixel|google|claro|movistar|tigo|wom|etb|nokia|lg|sony|xperia|zte|tcl|infinix|tecno|blackberry|kindle|' +
  'outlook|gmail|yahoo|hotmail|mail|correo|proton|spark|celular|m[oó]vil|tel[eé]fono|smartphone|tablet|dispositivo|computador|pc';
const FIRMA_DETALLE_ = 'mate|nova|smart|pro|max|mini|plus|ultra|air|note|lite|edge|fold|flip|neo|se|fe|phone|app|mobile|secure|email|electr[oó]nico|' +
  'para|for|de|on|con|with|via|[a-z]?\\d+[a-z]*\\+?|[a-z]';
const FIRMA_ = new RegExp('^[\\s*_]*(?:' +
  '(?:enviad[oa]|mandad[oa]|sent)\\s+(?:desde|con|from|with|via)\\s+(?:(?:mi|my|el|la|un|una|the|\\S+[\'’]s)\\s+)?(?:' + FIRMA_APARATO_ + ')' +
    '(?:\\s+(?:' + FIRMA_APARATO_ + '|' + FIRMA_DETALLE_ + '))*' +
  '|(?:obtener|obt[eé]n|obtenga|descargar|descarga|get)\\s+outlook\\s+(?:para|for)\\s+(?:ios|android|windows|mac)' +
  ')[\\s*_.]*(?:<[^>]*>|\\(?https?:\\S+)?[\\s*_.]*$', 'i');

// el nombre del dueño después del aparato ("iPhone de Ana"): solo con mayúscula; "celular de la oficina" se queda
const FIRMA_DUENO_ = /\s+de\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)?\s*$/;
// "El lun, 21 dic 2026, Leo (<leo@example.com>)" y "escribió:" en otra línea: Gmail la parte si es larga. Tiene que traer el año.
const CITA_PARTIDA_ = /^((?:El|On) [^\n]*\b20\d\d\b[^\n]*)\n((?:[^\n]+\n)?[^\n]*(?:escribió|wrote):[ \t]*)$/gm;

/** Lo que escribió la persona: sin la respuesta citada, la firma ni los "[image: foto.jpg]" que Gmail pone por cada foto. */
function textoCompleto_(m) {
  const lineas = [];
  const cuerpo = m.getPlainBody().replace(/\r\n/g, '\n').replace(/\[(?:image|imagen|cid):[^\]]{0,300}\]/gi, '')
    .replace(CITA_PARTIDA_, (x, a, b) => a + ' ' + b.replace(/\n/g, ' '));
  for (const ln of cuerpo.split('\n')) {
    if (/^>/.test(ln) || /^(El|On) .+(escribió|wrote):/.test(ln) || ln.trim() === '--') break;
    if (!FIRMA_.test(ln) && !FIRMA_.test(ln.replace(FIRMA_DUENO_, ''))) lineas.push(ln.trimEnd());
  }
  return lineas.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function procesar_(m, yo) {
  const r = remitente_(m);
  if (!confiable_(m, r, yo)) { console.log('ignorado: ' + r.correo); return; }
  const asunto = m.getSubject().replace(/^(re|rv|fw|fwd):\s*/i, '').trim();
  // las listas (fechas y tareas) se leen completas; el texto de un mensaje se corta
  const completo = textoCompleto_(m), texto = completo.slice(0, 600);
  const imagenes = m.getAttachments({ includeInlineImages: true })
    .filter(a => /^image\/(jpeg|png|gif|heic|heif|webp)$/i.test(a.getContentType()));

  // "Tarea Ana", "tarea: leche", "Pendiente Leo: llamar"... con o sin dos puntos
  const mt = asunto.match(/^\s*(?:tareas?|pendientes?|to-?do)\b(.*)$/i);

  // varias fechas de una vez: asunto "Cuentas" (o "Cumpleaños", "Fechas") y una por línea en el texto: "10/03 Cumpleaños de Ana"
  if (/^\s*(cuentas?(\s+regresivas?)?|fechas|cumplea(ñ|n)os)\s*:?\s*$/i.test(asunto) && texto) {
    const lineas = completo.split('\n').map(x => x.replace(/^[\s\-*•]+/, '').trim());
    const nuevas = lineas.map(leerFecha_).filter(Boolean);
    if (nuevas.length) {
      const imposibles = lineas.filter(x => /^\d{1,4}[\/-]\d/.test(x) && !leerFecha_(x));
      conCandado_(() => avisarFechas_(guardarFechas_(nuevas), imposibles));
      return;
    }
  }

  // "dibujo Ana: El perro volador" con imágenes: a la galería de dibujos (si el nombre no es de NINOS, son fotos)
  const dib = imagenes.length ? leerDibujo_(asunto) : null;
  if (dib) {
    const fecha = Utilities.formatDate(m.getDate(), ZONA, 'yyyy-MM-dd');
    conCandado_(() => guardarDibujos_(dib, imagenes, fecha, tecnicaDe_(texto)));
    return;
  }

  const mc = asunto.match(/^\s*cuenta(?:\s+regresiva)?\s*:?\s*(.+)$/i);
  if (mc) {
    const f = leerFecha_(mc[1]);
    if (f) {
      conCandado_(() => avisarFechas_(guardarFechas_([f]), []));
      return;
    }
  }

  conCandado_(() => {
    if (imagenes.length) {
      const c = carpeta_(), fotos = leer_('FOTOS', []);
      imagenes.forEach(a => {
        const f = c.createFile(a.copyBlob().setName((asunto || 'foto') + ' ' + a.getName()));
        fotos.unshift({ id: f.getId(), titulo: mt ? '' : asunto.slice(0, 120) });
      });
      // las que salen del carrusel se guardan en otra carpeta (antes se iban a la papelera)
      if (fotos.length > MAX_FOTOS) {
        const guardadas = carpetaGuardadas_();
        fotos.slice(MAX_FOTOS).forEach(f => { try { DriveApp.getFileById(f.id).moveTo(guardadas); } catch (e) {} });
      }
      escribir_('FOTOS', fotos.slice(0, MAX_FOTOS));
    }
    if (mt) {
      const resto = mt[1], dp = resto.indexOf(':');
      const cabeza = dp >= 0 ? resto.slice(0, dp) : resto;
      // sin dos puntos: si hay texto, las tareas son las líneas del texto; si no, el resto del asunto
      const enAsunto = dp >= 0 ? resto.slice(dp + 1) : (texto ? '' : resto);
      const para = personaEn_(cabeza);
      const ts = leer_('TAREAS', []), nuevas = [];
      [enAsunto].concat(completo.split('\n')).forEach(x => {
        x = x.replace(/^[\s\-*•]+/, '').trim();
        if (x && ts.length < MAX_TAREAS) {
          ts.push({ id: nuevoId_(), texto: x.slice(0, 120), hecha: false, para: para, de: r.nombre });
          if (!cabe_(ts)) ts.pop();   // la lista llegó al tope de Google: no se agrega
          else nuevas.push(ts[ts.length - 1]);
        }
      });
      escribir_('TAREAS', ts);
      if (nuevas.length) anotarHist_(nuevas);
      return;
    }
    // un correo con fotos y sin texto solo agrega fotos; el asunto queda como pie de foto
    if (texto || (!imagenes.length && asunto)) {
      const ms = leer_('MENSAJES', []);
      ms.unshift({ id: nuevoId_(), de: r.nombre, asunto: asunto, texto: texto,
                   fecha: Utilities.formatDate(m.getDate(), ZONA, 'HH:mm') });
      escribir_('MENSAJES', ms.slice(0, MAX_MENSAJES));
    }
  });
}
