/**
 * Cielo de esta noche: Luna, planetas, lluvias de estrellas, eclipses de Luna,
 * encuentros de la Luna con planetas y pasos visibles de la Estación Espacial sobre la casa (LAT, LON).
 *
 * Todo se calcula aquí, con fórmulas publicadas, sin librerías:
 *  - Sol, Luna y planetas: Paul Schlyter, "How to compute planetary positions" (error de minutos de arco).
 *  - Fases de la Luna y eclipses de Luna: Jean Meeus, "Astronomical Algorithms", cap. 49 y 54 (error de minutos de tiempo).
 *  - Estación Espacial: elementos medios del TLE de Celestrak, órbita de dos cuerpos con el arrastre del TLE
 *    y la deriva por el achatamiento de la Tierra (J2). No es SGP4: sirve para la hora al minuto en 1 o 2 días.
 *  - Nubes: pronóstico por hora de Open-Meteo.
 * Lo único que se pide afuera es el TLE (cada 12 h) y las nubes (cada hora).
 *
 * Archivo aparte de Codigo.gs: en el editor de Apps Script, Archivo + → Secuencia de comandos → "Cielo".
 * Los nombres empiezan por "cielo"/"CIELO_" para no chocar con Codigo.gs (comparten el mismo espacio).
 */

const CIELO_R = Math.PI / 180;
const CIELO_DT = 69;            // ΔT = TT − UT en segundos (2025–2027, aproximado)
const CIELO_RT = 6378.137;      // radio de la Tierra en el ecuador, km
const CIELO_PLANETAS = ['Mercurio', 'Venus', 'Marte', 'Júpiter', 'Saturno'];
const CIELO_DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const CIELO_MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const CIELO_RUMBOS = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];
const CIELO_MAX_AVISOS = 3;     // toques del cielo por día, en total
const CIELO_NUBES_MAX = 70;     // con más nubes que esto no se avisa
const CIELO_SILENCIO = [22, 5]; // de 10 p. m. a 5 a. m. no vibran los relojes por la Estación (sí sale en el panel)
// si hay más avisos que el tope del día, primero los raros
const CIELO_PRIORIDAD = { eclipse: 0, lluvia: 1, llena: 2, iss: 3, encuentro: 4 };

/**
 * Lluvias de estrellas principales (Organización Internacional de Meteoros, IMO):
 * nombre, mes y día en que EMPIEZA la noche del máximo (±1 día según el año), THZ (meteoros por hora con el
 * radiante en el cenit y cielo muy oscuro), declinación del radiante (°) y la mejor hora.
 */
const CIELO_LLUVIAS = [
  ['Cuadrántidas', 1, 3, 110, 49, 'antes del amanecer'],
  ['Líridas', 4, 21, 18, 34, 'antes del amanecer'],
  ['Eta Acuáridas', 5, 5, 50, -1, 'antes del amanecer'],
  ['Delta Acuáridas', 7, 29, 25, -16, 'después de medianoche'],
  ['Perseidas', 8, 12, 100, 58, 'antes del amanecer'],
  ['Oriónidas', 10, 20, 20, 16, 'después de medianoche'],
  ['Táuridas del norte', 11, 11, 5, 22, 'cerca de medianoche'],
  ['Leónidas', 11, 16, 15, 22, 'antes del amanecer'],
  ['Gemínidas', 12, 13, 150, 32, 'mejor hacia las 2 a. m.'],
];

// ------------------------------------------------------------------ tiempo y formato
function cieloRev_(x) { return x - Math.floor(x / 360) * 360; }
function cieloJd_(ms) { return ms / 86400000 + 2440587.5; }
function cieloMsDeJde_(jde) { return (jde - 2440587.5) * 86400000 - CIELO_DT * 1000; }   // TD → UT
/** Día de Schlyter: 0 = 1999-12-31 0 h UT. */
function cieloD_(ms) { return cieloJd_(ms) - 2451543.5; }

/** Minutos de diferencia con UTC en la casa (Bogotá: −300). Se recuerda por hora. */
const CIELO_ZONAS_ = {};
function cieloZona_(ms) {
  const k = Math.floor(ms / 3600000);
  if (k in CIELO_ZONAS_) return CIELO_ZONAS_[k];
  let r = -300;
  try {
    const z = String(Utilities.formatDate(new Date(ms), ZONA, 'Z'));
    const m = z.match(/^([+-])(\d\d):?(\d\d)$/);
    if (m) r = (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
  } catch (e) { /* sin zona: Bogotá */ }
  return (CIELO_ZONAS_[k] = r);
}
/** Fecha con los campos UTC iguales a la hora de la casa. */
function cieloLocal_(ms) { return new Date(ms + cieloZona_(ms) * 60000); }
/** Medianoche de la casa del día que contiene ms, más h horas. */
function cieloDiaMs_(ms, h) {
  const z = cieloZona_(ms) * 60000;
  return Math.floor((ms + z) / 86400000) * 86400000 - z + (h || 0) * 3600000;
}
function cieloFechaTxt_(ms) {
  const d = cieloLocal_(ms);
  return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
}
/** "7:10 p. m." */
function cieloHora_(ms) {
  const d = cieloLocal_(ms + 30000);
  const h = d.getUTCHours(), m = d.getUTCMinutes();
  return ((h % 12) || 12) + ':' + ('0' + m).slice(-2) + (h < 12 ? ' a. m.' : ' p. m.');
}
/** "mié 23 dic" */
function cieloDia_(ms) {
  const d = cieloLocal_(ms);
  return CIELO_DIAS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + CIELO_MESES[d.getUTCMonth()];
}
/** Un toque cabe en 80 caracteres: se corta en una palabra, nunca a la mitad. */
function cieloCorta_(t) { return t.length <= 80 ? t : t.slice(0, 80).replace(/[\s,;:.]+\S*$/, ''); }
function cieloRumbo_(az) { return CIELO_RUMBOS[Math.round(cieloRev_(az) / 45) % 8]; }
function cieloAltura_(alt) { return alt < 25 ? 'bajo' : alt < 55 ? 'a media altura' : 'alto'; }

// ------------------------------------------------------------------ Sol, Luna y planetas (Schlyter)
function cieloKepler_(Mdeg, e) {
  const M = Mdeg * CIELO_R;
  let E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
  for (let i = 0; i < 8; i++) {
    const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-10) break;
  }
  return E;
}

/** Elementos de Schlyter: [N, i, w, a, e, M] en grados y UA (la Luna en radios terrestres). */
function cieloElementos_(cuerpo, d) {
  switch (cuerpo) {
    case 'Luna': return [125.1228 - 0.0529538083 * d, 5.1454, 318.0634 + 0.1643573223 * d, 60.2666, 0.054900, 115.3654 + 13.0649929509 * d];
    case 'Mercurio': return [48.3313 + 3.24587e-5 * d, 7.0047 + 5.00e-8 * d, 29.1241 + 1.01444e-5 * d, 0.387098, 0.205635 + 5.59e-10 * d, 168.6562 + 4.0923344368 * d];
    case 'Venus': return [76.6799 + 2.46590e-5 * d, 3.3946 + 2.75e-8 * d, 54.8910 + 1.38374e-5 * d, 0.723330, 0.006773 - 1.302e-9 * d, 48.0052 + 1.6021302244 * d];
    case 'Marte': return [49.5574 + 2.11081e-5 * d, 1.8497 - 1.78e-8 * d, 286.5016 + 2.92961e-5 * d, 1.523688, 0.093405 + 2.516e-9 * d, 18.6021 + 0.5240207766 * d];
    case 'Júpiter': return [100.4542 + 2.76854e-5 * d, 1.3030 - 1.557e-7 * d, 273.8777 + 1.64505e-5 * d, 5.20256, 0.048498 + 4.469e-9 * d, 19.8950 + 0.0830853001 * d];
    case 'Saturno': return [113.6634 + 2.38980e-5 * d, 2.4886 - 1.081e-7 * d, 339.3939 + 2.97661e-5 * d, 9.55475, 0.055546 - 9.499e-9 * d, 316.9670 + 0.0334442282 * d];
  }
  throw new Error('cuerpo ' + cuerpo);
}

/** Posición en la órbita: longitud y latitud eclípticas (°) y distancia, sin perturbaciones. */
function cieloOrbita_(el) {
  const N = el[0] * CIELO_R, i = el[1] * CIELO_R, w = el[2] * CIELO_R, a = el[3], e = el[4];
  const E = cieloKepler_(el[5], e);
  const xv = a * (Math.cos(E) - e), yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const v = Math.atan2(yv, xv), r = Math.sqrt(xv * xv + yv * yv);
  const x = r * (Math.cos(N) * Math.cos(v + w) - Math.sin(N) * Math.sin(v + w) * Math.cos(i));
  const y = r * (Math.sin(N) * Math.cos(v + w) + Math.cos(N) * Math.sin(v + w) * Math.cos(i));
  const z = r * Math.sin(v + w) * Math.sin(i);
  return { lon: cieloRev_(Math.atan2(y, x) / CIELO_R), lat: Math.atan2(z, Math.sqrt(x * x + y * y)) / CIELO_R, r: r };
}

/** Sol geocéntrico: longitud eclíptica (°), distancia (UA) y anomalía media (°). */
function cieloSol_(d) {
  const w = 282.9404 + 4.70935e-5 * d, e = 0.016709 - 1.151e-9 * d, M = cieloRev_(356.0470 + 0.9856002585 * d);
  const E = cieloKepler_(M, e);
  const xv = Math.cos(E) - e, yv = Math.sqrt(1 - e * e) * Math.sin(E);
  return { lon: cieloRev_(Math.atan2(yv, xv) / CIELO_R + w), lat: 0, r: Math.sqrt(xv * xv + yv * yv), M: M, L: cieloRev_(M + w) };
}

/** Luna geocéntrica con las perturbaciones principales: lon, lat (°) y r (radios terrestres). */
function cieloLuna_(d) {
  const el = cieloElementos_('Luna', d), o = cieloOrbita_(el), s = cieloSol_(d);
  const Mm = el[5], Ms = s.M, Lm = cieloRev_(el[0] + el[2] + el[5]), D = Lm - s.L, F = Lm - el[0];
  const sn = x => Math.sin(x * CIELO_R), cs = x => Math.cos(x * CIELO_R);
  const lon = o.lon - 1.274 * sn(Mm - 2 * D) + 0.658 * sn(2 * D) - 0.186 * sn(Ms) - 0.059 * sn(2 * Mm - 2 * D)
    - 0.057 * sn(Mm - 2 * D + Ms) + 0.053 * sn(Mm + 2 * D) + 0.046 * sn(2 * D - Ms) + 0.041 * sn(Mm - Ms)
    - 0.035 * sn(D) - 0.031 * sn(Mm + Ms) - 0.015 * sn(2 * F - 2 * D) + 0.011 * sn(Mm - 4 * D);
  const lat = o.lat - 0.173 * sn(F - 2 * D) - 0.055 * sn(Mm - F - 2 * D) - 0.046 * sn(Mm + F - 2 * D)
    + 0.033 * sn(F + 2 * D) + 0.017 * sn(2 * Mm + F);
  const r = o.r - 0.58 * cs(Mm - 2 * D) - 0.46 * cs(2 * D);
  return { lon: cieloRev_(lon), lat: lat, r: r };
}

/** Planeta geocéntrico: lon, lat (°) y distancia (UA). Júpiter y Saturno con sus perturbaciones mutuas. */
function cieloPlaneta_(nombre, d) {
  const h = cieloOrbita_(cieloElementos_(nombre, d));
  let lon = h.lon, lat = h.lat;
  if (nombre === 'Júpiter' || nombre === 'Saturno') {
    const Mj = cieloElementos_('Júpiter', d)[5], Ms = cieloElementos_('Saturno', d)[5];
    const sn = x => Math.sin(x * CIELO_R), cs = x => Math.cos(x * CIELO_R);
    if (nombre === 'Júpiter') {
      lon += -0.332 * sn(2 * Mj - 5 * Ms - 67.6) - 0.056 * sn(2 * Mj - 2 * Ms + 21) + 0.042 * sn(3 * Mj - 5 * Ms + 21)
        - 0.036 * sn(Mj - 2 * Ms) + 0.022 * cs(Mj - Ms) + 0.023 * sn(2 * Mj - 3 * Ms + 52) - 0.016 * sn(Mj - 5 * Ms - 69);
    } else {
      lon += 0.812 * sn(2 * Mj - 5 * Ms - 67.6) - 0.229 * cs(2 * Mj - 4 * Ms - 2) + 0.119 * sn(Mj - 2 * Ms - 3)
        + 0.046 * sn(2 * Mj - 6 * Ms - 69) + 0.014 * sn(Mj - 3 * Ms + 32);
      lat += -0.020 * cs(2 * Mj - 4 * Ms - 2) + 0.018 * sn(2 * Mj - 6 * Ms - 49);
    }
  }
  const s = cieloSol_(d);
  const x = h.r * Math.cos(lat * CIELO_R) * Math.cos(lon * CIELO_R) + s.r * Math.cos(s.lon * CIELO_R);
  const y = h.r * Math.cos(lat * CIELO_R) * Math.sin(lon * CIELO_R) + s.r * Math.sin(s.lon * CIELO_R);
  const z = h.r * Math.sin(lat * CIELO_R);
  const g = { lon: cieloRev_(Math.atan2(y, x) / CIELO_R), lat: Math.atan2(z, Math.sqrt(x * x + y * y)) / CIELO_R,
              r: Math.sqrt(x * x + y * y + z * z) };
  g.elong = cieloSeparacion_(g, { lon: s.lon, lat: 0 });   // distancia al Sol en el cielo
  return g;
}

function cieloOblicuidad_(d) { return (23.4393 - 3.563e-7 * d) * CIELO_R; }
/** Vector unitario ecuatorial (equinoccio de la fecha) desde longitud y latitud eclípticas. */
function cieloEcuatorial_(lon, lat, d) {
  const l = lon * CIELO_R, b = lat * CIELO_R, ec = cieloOblicuidad_(d);
  const x = Math.cos(b) * Math.cos(l), y = Math.cos(b) * Math.sin(l), z = Math.sin(b);
  return [x, y * Math.cos(ec) - z * Math.sin(ec), y * Math.sin(ec) + z * Math.cos(ec)];
}
/** Tiempo sidéreo medio de Greenwich, en radianes. */
function cieloGmst_(ms) {
  const jd = cieloJd_(ms), T = (jd - 2451545) / 36525;
  return cieloRev_(280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * T * T) * CIELO_R;
}
/** Vertical del lugar (geodésica) en coordenadas ecuatoriales a esa hora. */
function cieloCenit_(ms) {
  const f = LAT * CIELO_R, th = cieloGmst_(ms) + LON * CIELO_R;
  return [Math.cos(f) * Math.cos(th), Math.cos(f) * Math.sin(th), Math.sin(f)];
}
/** Altura y acimut (°, acimut desde el norte hacia el este) de una dirección ecuatorial. */
function cieloAltAz_(v, ms) {
  const f = LAT * CIELO_R, th = cieloGmst_(ms) + LON * CIELO_R;
  const n = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  const x = v[0] / n, y = v[1] / n, z = v[2] / n;
  // a ejes locales: arriba, este, norte
  const arriba = Math.cos(f) * (Math.cos(th) * x + Math.sin(th) * y) + Math.sin(f) * z;
  const este = -Math.sin(th) * x + Math.cos(th) * y;
  const norte = -Math.sin(f) * (Math.cos(th) * x + Math.sin(th) * y) + Math.cos(f) * z;
  return { alt: Math.asin(Math.max(-1, Math.min(1, arriba))) / CIELO_R, az: cieloRev_(Math.atan2(este, norte) / CIELO_R) };
}
function cieloSeparacion_(a, b) {
  const c = Math.sin(a.lat * CIELO_R) * Math.sin(b.lat * CIELO_R) +
    Math.cos(a.lat * CIELO_R) * Math.cos(b.lat * CIELO_R) * Math.cos((a.lon - b.lon) * CIELO_R);
  return Math.acos(Math.max(-1, Math.min(1, c))) / CIELO_R;
}

/** Dirección ecuatorial de un cuerpo vista desde la casa (la Luna con su paralaje). */
function cieloDireccion_(cuerpo, ms) {
  const d = cieloD_(ms);
  if (cuerpo === 'Sol') { const s = cieloSol_(d); return cieloEcuatorial_(s.lon, 0, d); }
  if (cuerpo === 'Luna') {
    const l = cieloLuna_(d), u = cieloEcuatorial_(l.lon, l.lat, d), c = cieloCenit_(ms);
    return [u[0] * l.r - c[0], u[1] * l.r - c[1], u[2] * l.r - c[2]];
  }
  const p = cieloPlaneta_(cuerpo, d);
  return cieloEcuatorial_(p.lon, p.lat, d);
}
function cieloAlt_(cuerpo, ms) { return cieloAltAz_(cieloDireccion_(cuerpo, ms), ms); }

/** Primer cruce de la altura h0 del Sol entre desde y hasta (sube o baja), con búsqueda cada 10 min. */
function cieloCruceSol_(desde, hasta, h0, sube) {
  let t0 = desde, a0 = cieloAlt_('Sol', t0).alt;
  for (let t = desde + 600000; t <= hasta; t += 600000) {
    const a = cieloAlt_('Sol', t).alt;
    if (sube ? (a0 < h0 && a >= h0) : (a0 > h0 && a <= h0)) {
      let lo = t0, hi = t;
      for (let k = 0; k < 12; k++) {
        const m = (lo + hi) / 2, am = cieloAlt_('Sol', m).alt;
        if (sube ? am < h0 : am > h0) lo = m; else hi = m;
      }
      return Math.round((lo + hi) / 2);
    }
    t0 = t; a0 = a;
  }
  return null;
}
/** Salida y puesta del Sol del día de la casa que contiene ms (borde superior con refracción: −0,833°). */
function cieloSolDelDia_(ms) {
  const cero = cieloDiaMs_(ms, 0);
  return { sale: cieloCruceSol_(cero, cero + 12 * 3600000, -0.833, true),
           pone: cieloCruceSol_(cero + 12 * 3600000, cero + 24 * 3600000, -0.833, false) };
}

// ------------------------------------------------------------------ Luna: fase e iluminación
function cieloLunaHoy_(ms) {
  const d = cieloD_(ms), l = cieloLuna_(d), s = cieloSol_(d);
  const psi = cieloSeparacion_(l, { lon: s.lon, lat: 0 }) * CIELO_R;   // elongación
  const R = s.r * 149597870.7, Dl = l.r * CIELO_RT;
  const i = Math.atan2(R * Math.sin(psi), Dl - R * Math.cos(psi));
  const pct = Math.round((1 + Math.cos(i)) / 2 * 100);
  const edad = cieloRev_(l.lon - s.lon);
  const nombres = ['Luna nueva', 'Luna creciente', 'Cuarto creciente', 'Gibosa creciente',
                   'Luna llena', 'Gibosa menguante', 'Cuarto menguante', 'Luna menguante'];
  // límites: nueva y llena ±12°, cuartos ±12° (cerca de un día a cada lado)
  const lim = [12, 78, 102, 168, 192, 258, 282, 348];
  let n = 0;
  for (let k = 0; k < 8; k++) if (edad >= lim[k]) n = k + 1;
  return { nombre: nombres[n % 8], pct: pct, edad: edad };
}

/** Meeus cap. 49: fase k (entero + 0, .25, .5, .75). Devuelve JDE (tiempo dinámico). */
function cieloFaseJde_(k) {
  const T = k / 1236.85, T2 = T * T, T3 = T2 * T, T4 = T3 * T, R = CIELO_R, s = Math.sin, c = Math.cos;
  let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T2 - 0.000000150 * T3 + 0.00000000073 * T4;
  const E = 1 - 0.002516 * T - 0.0000074 * T2, E2 = E * E;
  const M = (2.5534 + 29.10535670 * k - 0.0000014 * T2 - 0.00000011 * T3) * R;
  const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T2 + 0.00001238 * T3 - 0.000000058 * T4) * R;
  const F = (160.7108 + 390.67050284 * k - 0.0016118 * T2 - 0.00000227 * T3 + 0.000000011 * T4) * R;
  const Om = (124.7746 - 1.56375588 * k + 0.0020672 * T2 + 0.00000215 * T3) * R;
  const fr = Math.round((k - Math.floor(k)) * 4) / 4;
  if (fr === 0 || fr === 0.5) {
    const nueva = fr === 0;
    jde += (nueva ? -0.40720 : -0.40614) * s(Mp) + (nueva ? 0.17241 : 0.17302) * E * s(M)
      + (nueva ? 0.01608 : 0.01614) * s(2 * Mp) + (nueva ? 0.01039 : 0.01043) * s(2 * F)
      + (nueva ? 0.00739 : 0.00734) * E * s(Mp - M) - (nueva ? 0.00514 : 0.00515) * E * s(Mp + M)
      + (nueva ? 0.00208 : 0.00209) * E2 * s(2 * M) - 0.00111 * s(Mp - 2 * F) - 0.00057 * s(Mp + 2 * F)
      + 0.00056 * E * s(2 * Mp + M) - 0.00042 * s(3 * Mp) + 0.00042 * E * s(M + 2 * F) + 0.00038 * E * s(M - 2 * F)
      - 0.00024 * E * s(2 * Mp - M) - 0.00017 * s(Om) - 0.00007 * s(Mp + 2 * M) + 0.00004 * s(2 * Mp - 2 * F)
      + 0.00004 * s(3 * M) + 0.00003 * s(Mp + M - 2 * F) + 0.00003 * s(2 * Mp + 2 * F) - 0.00003 * s(Mp + M + 2 * F)
      + 0.00003 * s(Mp - M + 2 * F) - 0.00002 * s(Mp - M - 2 * F) - 0.00002 * s(3 * Mp + M) + 0.00002 * s(4 * Mp);
  } else {
    jde += -0.62801 * s(Mp) + 0.17172 * E * s(M) - 0.01183 * E * s(Mp + M) + 0.00862 * s(2 * Mp) + 0.00804 * s(2 * F)
      + 0.00454 * E * s(Mp - M) + 0.00204 * E2 * s(2 * M) - 0.00180 * s(Mp - 2 * F) - 0.00070 * s(Mp + 2 * F)
      - 0.00040 * s(3 * Mp) - 0.00034 * E * s(2 * Mp - M) + 0.00032 * E * s(M + 2 * F) + 0.00032 * E * s(M - 2 * F)
      - 0.00028 * E2 * s(Mp + 2 * M) + 0.00027 * E * s(2 * Mp + M) - 0.00017 * s(Om) - 0.00005 * s(Mp - M - 2 * F)
      + 0.00004 * s(2 * Mp + 2 * F) - 0.00004 * s(Mp + M + 2 * F) + 0.00004 * s(Mp - 2 * M) + 0.00003 * s(Mp + M - 2 * F)
      + 0.00003 * s(3 * M) + 0.00002 * s(2 * Mp - 2 * F) + 0.00002 * s(Mp - M + 2 * F) - 0.00002 * s(3 * Mp + M);
    const W = 0.00306 - 0.00038 * E * c(M) + 0.00026 * c(Mp) - 0.00002 * c(Mp - M) + 0.00002 * c(Mp + M) + 0.00002 * c(2 * F);
    jde += fr === 0.25 ? W : -W;
  }
  const A = [299.77 + 0.107408 * k - 0.009173 * T2, 251.88 + 0.016321 * k, 251.83 + 26.651886 * k,
    349.42 + 36.412478 * k, 84.66 + 18.206239 * k, 141.74 + 53.303771 * k, 207.14 + 2.453732 * k,
    154.84 + 7.306860 * k, 34.52 + 27.261239 * k, 207.19 + 0.121824 * k, 291.34 + 1.844379 * k,
    161.72 + 24.198154 * k, 239.56 + 25.513099 * k, 331.55 + 3.592518 * k];
  const cA = [325, 165, 164, 126, 110, 62, 60, 56, 47, 42, 40, 37, 35, 23];
  for (let j = 0; j < 14; j++) jde += cA[j] * 1e-6 * s(A[j] * R);
  return jde;
}
/** k de la primera fase (fr = 0 nueva, .5 llena) que cae después de ms. */
function cieloKDesde_(ms, fr) {
  let k = Math.floor((cieloJd_(ms) - 2451550.09766) / 29.530588861) - 1 + fr;
  while (cieloMsDeJde_(cieloFaseJde_(k)) <= ms) k += 1;
  return k;
}

/**
 * Meeus cap. 54: eclipse de Luna en la luna llena k (entero + 0,5), o null.
 * Devuelve la hora del máximo (ms UT), tipo, magnitudes y los contactos de las fases.
 */
function cieloEclipseLuna_(k) {
  const T = k / 1236.85, T2 = T * T, T3 = T2 * T, T4 = T3 * T, R = CIELO_R, s = Math.sin, c = Math.cos;
  const Fd = 160.7108 + 390.67050284 * k - 0.0016118 * T2 - 0.00000227 * T3 + 0.000000011 * T4;
  if (Math.abs(s(Fd * R)) > 0.36) return null;
  let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T2 - 0.000000150 * T3 + 0.00000000073 * T4;
  const E = 1 - 0.002516 * T - 0.0000074 * T2;
  const M = (2.5534 + 29.10535670 * k - 0.0000014 * T2 - 0.00000011 * T3) * R;
  const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T2 + 0.00001238 * T3 - 0.000000058 * T4) * R;
  const Om = (124.7746 - 1.56375588 * k + 0.0020672 * T2 + 0.00000215 * T3) * R;
  const F1 = Fd * R - 0.02665 * R * s(Om), A1 = (299.77 + 0.107408 * k - 0.009173 * T2) * R;
  jde += -0.4065 * s(Mp) + 0.1727 * E * s(M) + 0.0161 * s(2 * Mp) - 0.0097 * s(2 * F1) + 0.0073 * E * s(Mp - M)
    - 0.0050 * E * s(Mp + M) - 0.0023 * s(Mp - 2 * F1) + 0.0021 * E * s(2 * M) + 0.0012 * s(Mp + 2 * F1)
    + 0.0006 * E * s(2 * Mp + M) - 0.0004 * s(3 * Mp) - 0.0003 * E * s(M + 2 * F1) + 0.0003 * s(A1)
    - 0.0002 * E * s(M - 2 * F1) - 0.0002 * E * s(2 * Mp - M) - 0.0002 * s(Om);
  const P = 0.2070 * E * s(M) + 0.0024 * E * s(2 * M) - 0.0392 * s(Mp) + 0.0116 * s(2 * Mp) - 0.0073 * E * s(Mp + M)
    + 0.0067 * E * s(Mp - M) + 0.0118 * s(2 * F1);
  const Q = 5.2207 - 0.0048 * E * c(M) + 0.0020 * E * c(2 * M) - 0.3299 * c(Mp) - 0.0060 * E * c(Mp + M) + 0.0041 * E * c(Mp - M);
  const W = Math.abs(c(F1));
  const g = (P * c(F1) + Q * s(F1)) * (1 - 0.0048 * W), ag = Math.abs(g);
  const u = 0.0059 + 0.0046 * E * c(M) - 0.0182 * c(Mp) + 0.0004 * c(2 * Mp) - 0.0005 * c(M + Mp);
  const magPen = (1.5573 + u - ag) / 0.5450, magUmb = (1.0128 - u - ag) / 0.5450;
  if (magPen <= 0) return null;
  const n = 0.5458 + 0.0400 * c(Mp);
  const semi = x => x > ag ? 60 / n * Math.sqrt(x * x - g * g) * 60000 : 0;   // en ms
  const max = cieloMsDeJde_(jde);
  const pen = semi(1.5573 + u), par = semi(1.0128 - u), tot = semi(0.4678 - u);
  return { max: Math.round(max), tipo: tot ? 'total' : par ? 'parcial' : 'penumbral',
           magUmb: Math.round(magUmb * 1000) / 1000, magPen: Math.round(magPen * 1000) / 1000,
           p1: Math.round(max - pen), p4: Math.round(max + pen), u1: par ? Math.round(max - par) : null,
           u4: par ? Math.round(max + par) : null, u2: tot ? Math.round(max - tot) : null, u3: tot ? Math.round(max + tot) : null };
}

/** Eclipses de Luna entre desde y hasta, con lo que se ve desde la casa. */
function cieloEclipses_(desde, hasta) {
  const r = [];
  for (let k = cieloKDesde_(desde - 86400000, 0.5); ; k += 1) {
    const ec = cieloEclipseLuna_(k);
    if (ec && ec.max > hasta) break;
    if (!ec) { if (cieloMsDeJde_(cieloFaseJde_(k)) > hasta) break; continue; }
    if (ec.p4 < desde) continue;
    // ¿se ve? la Luna sobre el horizonte y el Sol bajo, en algún momento de la fase que importa
    const i = ec.u1 || ec.p1, f = ec.u4 || ec.p4;
    let alguna = false, todas = true;
    for (let t = i; t <= f; t += 5 * 60000) {
      const ve = cieloAlt_('Luna', t).alt > 0 && cieloAlt_('Sol', t).alt < -0.833;
      alguna = alguna || ve; todas = todas && ve;
    }
    ec.ve = alguna ? (todas ? 'todo' : 'parte') : 'no';
    ec.maxVisible = cieloAlt_('Luna', ec.max).alt > 0 && cieloAlt_('Sol', ec.max).alt < -0.833;
    r.push(ec);
  }
  return r;
}

// ------------------------------------------------------------------ planetas a una hora
/** Planetas sobre 10° con el Sol bajo −6°, del más brillante al menos. */
function cieloPlanetasA_(ms) {
  if (cieloAlt_('Sol', ms).alt > -6) return [];
  const orden = ['Venus', 'Júpiter', 'Marte', 'Saturno', 'Mercurio'];
  return orden.map(p => { const h = cieloAlt_(p, ms); return { p: p, alt: Math.round(h.alt), az: Math.round(h.az) }; })
    .filter(x => x.alt > 10);
}
function cieloPlanetaTxt_(x) {
  const a = cieloAltura_(x.alt);
  return x.p + ' al ' + cieloRumbo_(x.az) + (a === 'a media altura' ? '' : ' (' + a + ')');
}

// ------------------------------------------------------------------ lluvias de estrellas
const CIELO_LLUVIA_MS = 8 * 3600000;   // la noche del máximo se cuenta de las 10 p. m. a las 6 a. m.
/** La lluvia de esta noche (también después de medianoche, hasta el amanecer), o la próxima de aquí a `dias` días. */
function cieloLluvia_(ms, dias) {
  const hoy = cieloDiaMs_(ms, 0), y = cieloLocal_(ms).getUTCFullYear();
  let mejor = null;
  [y, y + 1].forEach(an => CIELO_LLUVIAS.forEach((l, n) => {
    const t = Date.UTC(an, l[1] - 1, l[2], 22) - cieloZona_(Date.UTC(an, l[1] - 1, l[2], 12)) * 60000;   // 10 p. m. de la casa
    if (t + CIELO_LLUVIA_MS > ms && t < hoy + dias * 86400000 && (!mejor || t < mejor.t)) mejor = { n: n, t: t };
  }));
  if (!mejor) return null;
  const l = CIELO_LLUVIAS[mejor.n];
  const altMax = 90 - Math.abs(LAT - l[4]);   // lo más alto que sube el radiante en la casa
  mejor.porHora = Math.max(1, Math.round(l[3] * Math.sin(Math.max(0, altMax) * CIELO_R) / 5) * 5 || 1);
  mejor.luna = cieloLunaHoy_(mejor.t + 5 * 3600000).pct;    // la Luna hacia las 3 a. m.
  return mejor;
}

// ------------------------------------------------------------------ encuentros (conjunciones)
/** La Luna a menos de 3° de un planeta, o dos planetas a menos de 2°, al anochecer (1 h después de la puesta). */
function cieloEncuentros_(ms, dias) {
  const pares = {};
  for (let k = 0; k < dias; k++) {
    const sol = cieloSolDelDia_(cieloDiaMs_(ms, 12) + k * 86400000);
    if (!sol.pone) continue;
    const t = sol.pone + 3600000;
    if (t < ms) continue;
    if (cieloAlt_('Sol', t).alt > -6) continue;
    const vistos = ['Luna'].concat(CIELO_PLANETAS).map(c => {
      const v = cieloDireccion_(c, t), h = cieloAltAz_(v, t);
      const n = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
      return { c: c, v: [v[0] / n, v[1] / n, v[2] / n], alt: h.alt, az: h.az };
    }).filter(x => x.alt > 10);
    for (let i = 0; i < vistos.length; i++) for (let j = i + 1; j < vistos.length; j++) {
      const a = vistos[i], b = vistos[j];
      const sep = Math.acos(Math.max(-1, Math.min(1, a.v[0] * b.v[0] + a.v[1] * b.v[1] + a.v[2] * b.v[2]))) / CIELO_R;
      if (sep > (a.c === 'Luna' ? 3 : 2)) continue;
      const id = a.c + '-' + b.c;
      if (!pares[id] || sep < pares[id].sep)
        pares[id] = { t: t, a: a.c, b: b.c, sep: Math.round(sep * 10) / 10, az: Math.round((a.az + b.az) / 2) };
    }
  }
  return Object.keys(pares).map(k => pares[k]).sort((x, y) => x.sep - y.sep).slice(0, 2).sort((x, y) => x.t - y.t);
}

// ------------------------------------------------------------------ Estación Espacial
/** El TLE de la Estación desde Celestrak (cada 12 h; si falla queda el último bueno en ULTIMO_cielo_tle). */
function cieloTle_() {
  const r = UrlFetchApp.fetch('https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE',
    { muteHttpExceptions: true, headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (r.getResponseCode() !== 200) throw new Error('celestrak ' + r.getResponseCode());
  const t = cieloLeerTle_(r.getContentText());
  if (!t) throw new Error('TLE ilegible');
  return t.lineas;
}

/** Lee las dos líneas del TLE; null si no son de la Estación o no tienen sentido. */
function cieloLeerTle_(txt) {
  const ls = String(txt || '').split(/\r?\n/).map(x => x.replace(/\s+$/, ''));
  const l1 = ls.find(x => /^1 25544/.test(x)), l2 = ls.find(x => /^2 25544/.test(x));
  if (!l1 || !l2 || l1.length < 63 || l2.length < 63) return null;
  const yy = Number(l1.substr(18, 2)), doy = Number(l1.substr(20, 12));
  const t = {
    lineas: [l1, l2],
    epoca: Date.UTC(yy < 57 ? 2000 + yy : 1900 + yy, 0, 1) + (doy - 1) * 86400000,
    ndot2: Number(l1.substr(33, 10)),
    inc: Number(l2.substr(8, 8)), raan: Number(l2.substr(17, 8)), e: Number('0.' + l2.substr(26, 7).trim()),
    w: Number(l2.substr(34, 8)), M: Number(l2.substr(43, 8)), n: Number(l2.substr(52, 11)),
  };
  if ([t.epoca, t.ndot2, t.inc, t.raan, t.e, t.w, t.M, t.n].some(x => !isFinite(x))) return null;
  if (t.n < 14 || t.n > 17 || t.inc < 50 || t.inc > 53 || t.e > 0.01) return null;
  return t;
}

/** Prepara el modelo: semieje medio (sin el término de Kozai, como en SGP4) y derivas por J2. */
function cieloIssModelo_(t) {
  const ke = 0.0743669161, k2 = 5.413080e-4, J2 = 2 * k2;
  const n0 = t.n * 2 * Math.PI / 1440, ci = Math.cos(t.inc * CIELO_R), b0 = Math.sqrt(1 - t.e * t.e);
  const a1 = Math.pow(ke / n0, 2 / 3);
  const d1 = 1.5 * k2 * (3 * ci * ci - 1) / (a1 * a1 * b0 * b0 * b0);
  const a0 = a1 * (1 - d1 / 3 - d1 * d1 - 134 / 81 * d1 * d1 * d1);
  const d0 = 1.5 * k2 * (3 * ci * ci - 1) / (a0 * a0 * b0 * b0 * b0);
  const nB = n0 / (1 + d0), aB = a0 / (1 - d0), p = aB * (1 - t.e * t.e);
  return {
    t: t, a: aB, // radios terrestres
    raanDot: -1.5 * J2 * nB * ci / (p * p),                      // rad/min
    wDot: 0.75 * J2 * nB * (5 * ci * ci - 1) / (p * p),          // rad/min
  };
}

/** Posición inercial (km, ecuador y equinoccio de la fecha, como TEME) a la hora ms. */
function cieloIssEci_(m, ms) {
  const t = m.t, dt = (ms - t.epoca) / 86400000, tmin = dt * 1440;
  const nAhora = t.n + 2 * t.ndot2 * dt;
  const M = (t.M + 360 * (t.n * dt + t.ndot2 * dt * dt)) % 360;
  const a = m.a * Math.pow(t.n / nAhora, 2 / 3) * CIELO_RT;
  const raan = t.raan * CIELO_R + m.raanDot * tmin, w = t.w * CIELO_R + m.wDot * tmin, i = t.inc * CIELO_R;
  const E = cieloKepler_(M, t.e);
  const v = Math.atan2(Math.sqrt(1 - t.e * t.e) * Math.sin(E), Math.cos(E) - t.e);
  const r = a * (1 - t.e * Math.cos(E)), u = w + v;
  return [r * (Math.cos(raan) * Math.cos(u) - Math.sin(raan) * Math.sin(u) * Math.cos(i)),
          r * (Math.sin(raan) * Math.cos(u) + Math.cos(raan) * Math.sin(u) * Math.cos(i)),
          r * Math.sin(u) * Math.sin(i)];
}

/** La casa en coordenadas fijas a la Tierra (km), elipsoide WGS84, a 2,6 km de altura si es Bogotá. */
function cieloCasaEcef_() {
  const f = LAT * CIELO_R, l = LON * CIELO_R, fl = 1 / 298.257223563, e2 = fl * (2 - fl);
  const h = Number(prop_('ALTURA_M', '2600')) / 1000 || 0;
  const N = CIELO_RT / Math.sqrt(1 - e2 * Math.sin(f) * Math.sin(f));
  return [(N + h) * Math.cos(f) * Math.cos(l), (N + h) * Math.cos(f) * Math.sin(l), (N * (1 - e2) + h) * Math.sin(f)];
}

/** Elevación y acimut de la Estación, si le da el Sol y la altura del Sol en la casa. */
function cieloIssMirar_(m, casa, ms) {
  const r = cieloIssEci_(m, ms), th = cieloGmst_(ms);
  const x = Math.cos(th) * r[0] + Math.sin(th) * r[1], y = -Math.sin(th) * r[0] + Math.cos(th) * r[1], z = r[2];
  const dx = x - casa[0], dy = y - casa[1], dz = z - casa[2], rho = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const f = LAT * CIELO_R, l = LON * CIELO_R;
  const S = Math.sin(f) * Math.cos(l) * dx + Math.sin(f) * Math.sin(l) * dy - Math.cos(f) * dz;
  const Es = -Math.sin(l) * dx + Math.cos(l) * dy;
  const Z = Math.cos(f) * Math.cos(l) * dx + Math.cos(f) * Math.sin(l) * dy + Math.sin(f) * dz;
  const el = Math.asin(Z / rho) / CIELO_R, az = cieloRev_(Math.atan2(Es, -S) / CIELO_R);
  const d = cieloD_(ms), so = cieloSol_(d), s = cieloEcuatorial_(so.lon, 0, d);
  const proy = r[0] * s[0] + r[1] * s[1] + r[2] * s[2];
  const px = r[0] - proy * s[0], py = r[1] - proy * s[1], pz = r[2] - proy * s[2];
  const luz = proy > 0 || Math.sqrt(px * px + py * py + pz * pz) > CIELO_RT;   // sombra cilíndrica de la Tierra
  return { el: el, az: az, luz: luz, sol: cieloAltAz_(s, ms).alt };
}

/** Pasos visibles: sobre 10°, la casa a oscuras (Sol bajo −6°) y la Estación al sol. Cada 20 s. */
function cieloPasos_(lineas, desde, horas) {
  const t = cieloLeerTle_((lineas || []).join('\n'));
  if (!t) return [];
  if (Math.abs(desde - t.epoca) > 5 * 86400000) return [];   // TLE muy viejo: mejor no inventar
  const m = cieloIssModelo_(t), casa = cieloCasaEcef_(), paso = 20000, r = [];
  let p = null;
  for (let ms = desde; ms <= desde + horas * 3600000; ms += paso) {
    const s = cieloIssMirar_(m, casa, ms);
    if (s.el > 10) {
      if (!p) p = { i: null };
      if (s.luz && s.sol < -6) {
        if (p.i === null) { p.i = ms; p.a = Math.round(s.az); p.m = 0; }
        p.f = ms; p.b = Math.round(s.az);
        if (s.el > p.m) p.m = Math.round(s.el);
      }
    } else {
      if (p && p.i !== null) r.push(p);
      p = null;
      // muy debajo del horizonte: se puede saltar un poco
      if (s.el < -40) ms += 4 * paso;
    }
  }
  if (p && p.i !== null) r.push(p);
  return r.map(x => ({ i: x.i, f: x.f + paso / 2, m: x.m, a: x.a, b: x.b }));
}

// ------------------------------------------------------------------ nubes (Open-Meteo)
function cieloNubes_() {
  const d = getJson_('https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON +
    '&timezone=America%2FBogota&forecast_days=3&hourly=cloud_cover&timeformat=unixtime');
  const h = d.hourly;
  if (!h || !h.time || !h.time.length) throw new Error('nubes sin datos');
  return { t0: h.time[0] * 1000, c: h.cloud_cover.map(x => x == null ? -1 : Math.round(x)) };
}
/** % de nubes en la hora que contiene ms, o null si no se sabe. */
function cieloNubesEn_(nubes, ms) {
  if (!nubes || !nubes.c) return null;
  const i = Math.floor((ms - nubes.t0) / 3600000);
  const v = i >= 0 && i < nubes.c.length ? nubes.c[i] : -1;
  return v >= 0 ? v : null;
}
/** Promedio de nubes entre dos horas, o null. */
function cieloNubesEntre_(nubes, desde, hasta) {
  const vs = [];
  for (let t = desde; t < hasta; t += 3600000) { const v = cieloNubesEn_(nubes, t); if (v !== null) vs.push(v); }
  return vs.length ? Math.round(vs.reduce((a, b) => a + b, 0) / vs.length) : null;
}

// ------------------------------------------------------------------ juntar todo
/**
 * Lo que tarda (pasos de la Estación, eclipses del año, encuentros de dos semanas): cada 3 horas.
 * Se guarda compacto para la caché y para la propiedad de respaldo.
 */
function cieloLento_(ahora) {
  ahora = ahora || Date.now();
  const tle = conCache_('cielo_tle', 12 * 3600, cieloTle_);
  const k = cieloKDesde_(ahora - 12 * 3600000, 0.5);     // la llena de anoche también cuenta "esta noche"
  return {
    hecho: ahora,
    pasos: tle ? cieloPasos_(tle, ahora, 48) : [],
    llena: Math.round(cieloMsDeJde_(cieloFaseJde_(k))),
    eclipses: cieloEclipses_(ahora, ahora + 365 * 86400000).filter(e => e.ve !== 'no').slice(0, 2)
      .map(e => ({ t: e.max, tipo: e.tipo, ve: e.ve, mv: e.maxVisible, i: e.u1 || e.p1, f: e.u4 || e.p4 })),
    lluvia: cieloLluvia_(ahora, 30),
    encuentros: cieloEncuentros_(ahora, 14),
  };
}

/** Los eventos que vienen, ya en palabras. tipo, id, t (inicio), f (fin), texto, corto, hora, aviso (toque). */
function cieloEventos_(lento, ahora, nubes) {
  const ev = [];
  const conNubes = (txt, n) => n === null || n === undefined ? txt : txt + ' · nubes ' + n + ' %';
  (lento.pasos || []).filter(p => p.f > ahora).slice(0, 4).forEach(p => {
    const min = Math.max(1, Math.round((p.f - p.i) / 60000)), n = cieloNubesEn_(nubes, p.i);
    const de = cieloRumbo_(p.a), a = cieloRumbo_(p.b);
    ev.push({ tipo: 'iss', id: 'iss-' + p.i, t: p.i, f: p.f, hora: true, nubes: n,
      corto: 'Estación',
      texto: conNubes('Estación espacial: del ' + de + ' al ' + a + ', ' + min + ' min, sube a ' + p.m + '°', n),
      aviso: cieloCorta_('¡Salgan a mirar! Estación ' + cieloHora_(p.i) + ', de ' + de + ' a ' + a + ', ' + min + ' min') });
  });
  // la noche de un eclipse no se anuncia aparte la luna llena
  const conEclipse = (lento.eclipses || []).some(e => e.tipo !== 'penumbral' && Math.abs(e.t - lento.llena) < 12 * 3600000);
  if (lento.llena && lento.llena > ahora - 12 * 3600000 && !conEclipse) {
    ev.push({ tipo: 'llena', id: 'llena-' + cieloFechaTxt_(lento.llena), t: lento.llena, f: lento.llena + 12 * 3600000,
      hora: true, corto: 'Luna llena', texto: 'Luna llena', aviso: 'Luna llena esta noche: sale por el este al anochecer' });
  }
  if (lento.lluvia) {
    const l = CIELO_LLUVIAS[lento.lluvia.n], brillante = lento.lluvia.luna > 50;
    ev.push({ tipo: 'lluvia', id: 'lluvia-' + l[0] + '-' + cieloFechaTxt_(lento.lluvia.t), t: lento.lluvia.t,
      f: lento.lluvia.t + CIELO_LLUVIA_MS, hora: false, corto: l[0],
      texto: l[0] + ': hasta ' + lento.lluvia.porHora + ' meteoros/h en cielo oscuro, ' + l[5] + (brillante ? ', con Luna' : ', sin Luna'),
      aviso: cieloCorta_('Esta noche: ' + l[0] + ', hasta ' + lento.lluvia.porHora + '/h en cielo oscuro, ' + l[5]) });
  }
  (lento.eclipses || []).forEach(e => {
    const nombre = e.tipo === 'total' ? 'Eclipse total de Luna' : e.tipo === 'parcial' ? 'Eclipse parcial de Luna' : 'Eclipse penumbral de Luna';
    const madrugada = cieloLocal_(e.t).getUTCHours() < 12;
    ev.push({ tipo: e.tipo === 'penumbral' ? 'penumbral' : 'eclipse', id: 'eclipse-' + cieloFechaTxt_(e.t), t: e.t, f: e.f, hora: true,
      corto: nombre.replace(' de Luna', ''),
      texto: nombre + (e.tipo === 'penumbral' ? ': apenas se nota' : e.ve === 'todo' ? ': se ve completo desde la casa' : ': se ve en parte desde la casa') +
        (e.mv ? '' : ' (el máximo, con la Luna bajo el horizonte)'),
      aviso: cieloCorta_(nombre + (madrugada ? ' esta madrugada' : ' esta noche') + ': máximo ' + cieloHora_(e.t)) });
  });
  (lento.encuentros || []).forEach(x => {
    const quien = x.a === 'Luna' ? 'La Luna junto a ' + x.b : x.a + ' junto a ' + x.b;
    ev.push({ tipo: 'encuentro', id: 'enc-' + x.a + x.b + '-' + cieloFechaTxt_(x.t), t: x.t, f: x.t + 3 * 3600000, hora: false,
      corto: x.a === 'Luna' ? 'Luna y ' + x.b : x.a + ' y ' + x.b,
      texto: quien + ' (' + String(x.sep).replace('.', ',') + '°), al anochecer hacia el ' + cieloRumbo_(x.az),
      aviso: cieloCorta_('Al anochecer: ' + quien.replace(/^La /, 'la ') + ', hacia el ' + cieloRumbo_(x.az)) });
  });
  return ev.filter(e => e.f > ahora).sort((a, b) => a.t - b.t);
}

/** Planetas y Luna de esta noche, en una línea. La noche va de las 7 a. m. a las 7 a. m. */
function cieloLinea_(ahora) {
  const base = cieloDiaMs_(ahora - 7 * 3600000, 12);   // mediodía del día en que empezó (o empieza) la noche
  const solHoy = cieloSolDelDia_(base), solManana = cieloSolDelDia_(base + 86400000);
  const tarde = solHoy.pone ? solHoy.pone + 3600000 : base + 7 * 3600000;
  const alba = solManana.sale ? solManana.sale - 3600000 : base + 17 * 3600000;
  // de noche se mira "ahora" (dentro de 15 min, a mitad de la caché); antes, al anochecer
  const ref = ahora < tarde ? tarde : ahora < alba ? Math.min(ahora + 15 * 60000, alba) : tarde + 86400000;
  const luna = cieloLunaHoy_(ref);
  const partes = [luna.nombre + ' ' + luna.pct + ' %'];
  const ps = cieloPlanetasA_(ref);
  ps.slice(0, 3).forEach(x => partes.push(cieloPlanetaTxt_(x)));
  if (!ps.length && ref < alba) {
    const pm = cieloPlanetasA_(alba);
    if (pm.length) partes.push('De madrugada: ' + pm.slice(0, 2).map(cieloPlanetaTxt_).join(', '));
  }
  return { linea: partes.join(' · '), solHoy: cieloSolDelDia_(ahora), tarde: ps, alba: cieloPlanetasA_(alba), refTarde: tarde, refAlba: alba };
}

/** Lo que va a la tablet (unos cientos de bytes), con 30 minutos de caché desde datos_(). */
function cielo_() {
  const ahora = Date.now();
  const lento = conCache_('cielo_calc', 3 * 3600, () => cieloLento_(ahora)) || {};
  const nubes = conCache_('cielo_nubes', 3600, cieloNubes_);
  const l = cieloLinea_(ahora);
  const eventos = cieloEventos_(lento, ahora, nubes).filter(e => e.tipo !== 'iss' || e.t < ahora + 36 * 3600000);
  // el próximo paso de la Estación (la caché dura 30 min y los pasos van a más de 90 min) y tres eventos en total
  let iss = 0;
  const lista = eventos.filter(e => e.tipo !== 'iss' || ++iss <= 1).slice(0, 3);
  return {
    linea: l.linea,
    sol: (l.solHoy.sale ? 'Amanece ' + cieloHora_(l.solHoy.sale) : '') + (l.solHoy.pone ? ' · anochece ' + cieloHora_(l.solHoy.pone) : ''),
    eventos: lista.map(e => ({ texto: e.texto, corto: e.corto, dia: cieloDia_(e.t), hora: e.hora ? cieloHora_(e.t) : '', t: e.t, f: e.f })),
  };
}

// ------------------------------------------------------------------ toques a los relojes
/**
 * Lo llama revisarCorreo() cada 5 minutos:
 *  - Estación: entre 10 y 25 minutos antes, si las nubes de esa hora son menos de 70 %.
 *  - Luna llena, lluvia de estrellas, eclipse o encuentro de esta noche: un toque hacia las 6 p. m.,
 *    si las nubes de la noche (7 a 11 p. m.) son menos de 70 %.
 *  - Cada uno una sola vez; como mucho 3 toques del cielo por día (primero eclipse, lluvia y luna llena).
 *  - Por la Estación no vibran entre las 10 p. m. y las 5 a. m.
 */
function cieloToques_(ahora) {
  ahora = ahora || Date.now();
  if (!personas_().length) return 0;
  const lento = conCache_('cielo_calc', 3 * 3600, () => cieloLento_(ahora));
  if (!lento) return 0;
  const nubes = conCache_('cielo_nubes', 3600, cieloNubes_);
  const hoy = cieloFechaTxt_(ahora), hora = cieloLocal_(ahora).getUTCHours();
  const candidatos = [];
  cieloEventos_(lento, ahora, nubes).forEach(e => {
    if (e.tipo === 'iss') {
      const falta = e.t - ahora;
      const h = cieloLocal_(e.t).getUTCHours(), silencio = h >= CIELO_SILENCIO[0] || h < CIELO_SILENCIO[1];
      if (falta >= 10 * 60000 && falta <= 25 * 60000 && !(e.nubes >= CIELO_NUBES_MAX) && !silencio) candidatos.push(e);
    } else if (e.tipo !== 'penumbral' && hora >= 18 && hora < 21) {
      const noche = cieloDiaMs_(ahora, 12);     // de este mediodía al de mañana
      if (e.t >= noche && e.t < noche + 86400000) {
        const n = cieloNubesEntre_(nubes, cieloDiaMs_(ahora, 19), cieloDiaMs_(ahora, 23));
        if (!(n >= CIELO_NUBES_MAX)) candidatos.push(e);
      }
    }
  });
  candidatos.sort((a, b) => CIELO_PRIORIDAD[a.tipo] - CIELO_PRIORIDAD[b.tipo] || a.t - b.t);
  const ya = av => av.dia === hoy ? av : { dia: hoy, n: 0, ids: (av.ids || []).slice(-20) };
  const nuevo = (av, e) => av.ids.indexOf(e.id) < 0 &&
    !(e.tipo === 'iss' && av.ids.some(x => /^iss-\d+$/.test(x) && Math.abs(Number(x.slice(4)) - e.t) < 5 * 60000));
  // primero sin candado, para no tomarlo cada 5 minutos por nada
  let av = ya(leer_('CIELO_AVISOS', {}));
  if (av.n >= CIELO_MAX_AVISOS || !candidatos.some(e => nuevo(av, e))) return 0;
  let enviados = 0;
  conCandado_(() => {
    av = ya(leer_('CIELO_AVISOS', {}));
    const ts = leer_('TOQUES', {}), ps = personas_();
    candidatos.forEach(e => {
      if (av.n >= CIELO_MAX_AVISOS || !nuevo(av, e)) return;
      ps.forEach(p => { ts[p] = (ts[p] || []).concat([{ de: 'Cielo', texto: e.aviso, t: Date.now() }]).slice(-5); });
      av.ids.push(e.id); av.n++; enviados++;
    });
    av.ids = av.ids.slice(-20);
    if (enviados) escribir_('TOQUES', ts);
    escribir_('CIELO_AVISOS', av);
  });
  return enviados;
}

/** Para probar desde el editor: muestra en el registro lo que vería la tablet y los próximos pasos. */
function probarCielo() {
  const ahora = Date.now(), lento = cieloLento_(ahora);
  console.log('Tablet: ' + JSON.stringify(cielo_()));
  console.log('Pasos visibles (48 h): ' + JSON.stringify(lento.pasos.map(p =>
    cieloDia_(p.i) + ' ' + cieloHora_(p.i) + ', ' + Math.round((p.f - p.i) / 60000) + ' min, máx ' + p.m + '°, ' +
    cieloRumbo_(p.a) + ' → ' + cieloRumbo_(p.b))));
  console.log('Eclipses de Luna en 12 meses que se ven aquí: ' + JSON.stringify(lento.eclipses));
}
