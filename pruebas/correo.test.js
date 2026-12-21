const { casa, correo, hilo } = require('./arnes.js');
const test = require('node:test'), assert = require('node:assert/strict');

const textos = c => (c.leer('TAREAS') || []).map(t => t.texto);
/** Llegan estos correos, el primero es el más viejo (Gmail entrega primero los hilos nuevos). */
const llegan = (c, ...ms) => { c.correos = ms.map(m => hilo(m)).reverse(); };
const recibir = (c, ...ms) => { llegan(c, ...ms); c.correr('revisarCorreo()'); return c; };
const cumples = n => Array.from({ length: n }, (_, i) =>
  String(i % 28 + 1).padStart(2, '0') + '/03 Cumpleaños de Persona Inventada ' + i);

// ---------------------------------------------------------------- fechas de la cuenta regresiva
test('una lista larga de cumpleaños no saca a Nochebuena ni a Fin de año, y se lee completa', () => {
  const f = recibir(casa(), correo('Cumpleaños', cumples(40).join('\n'))).leer('FECHAS');
  assert.equal(f.length, 42);
  assert.ok(f.some(x => x.nombre === 'Nochebuena') && f.some(x => x.nombre === 'Fin de año'));
  assert.equal(f[41].nombre, 'Cumpleaños de Persona Inventada 39');
});

test('"cuenta:" con la lista larga tampoco saca a las que ya estaban', () => {
  const c = recibir(casa(), correo('Cumpleaños', cumples(18).map(x => x.replace('Persona Inventada', 'P')).join('\n')));
  recibir(c, correo('cuenta: 20/06/2027 Viaje'));
  const f = c.leer('FECHAS').map(x => x.nombre);
  assert.equal(f.length, 21);
  assert.ok(f.includes('Nochebuena') && f.includes('Fin de año') && f.includes('Viaje'));
});

test('con el tope lleno, las fechas que no caben no sacan a nadie y se avisan en el panel', () => {
  const c = recibir(casa(), correo('Cumpleaños', cumples(100).join('\n')));
  const f = c.leer('FECHAS');
  assert.equal(f.length, 80);
  assert.equal(f[0].nombre, 'Nochebuena');
  assert.match(c.leer('MENSAJES')[0].texto, /22 fechas/);
  recibir(c, correo('cuenta: 05/04 Cumpleaños de Persona Inventada 3'));   // cambiar una que ya está sí se puede
  assert.equal(c.leer('FECHAS').length, 80);
  assert.equal(c.leer('FECHAS').find(x => x.nombre.endsWith('Inventada 3')).fecha, '04-05');
});

test('nombres muy largos: se respeta el tope de 9 KB de Google', () => {
  const c = recibir(casa(), correo('Cuentas', Array.from({ length: 80 }, (_, i) => '10/03 ' + i + 'ñ'.repeat(70)).join('\n')));
  assert.ok(Buffer.byteLength(c.props.FECHAS) < 8500);
  assert.ok(c.leer('FECHAS').length > 40);
  assert.equal(c.leer('FECHAS')[0].nombre, 'Nochebuena');
});

test('lista corta de fechas: igual que antes', () => {
  const c = recibir(casa(), correo('Cumpleaños', '- 10/03 Cumpleaños de Ana\n* 02/08 Cumpleaños de Leo'));
  assert.deepEqual(c.leer('FECHAS'), [{ fecha: '12-24', nombre: 'Nochebuena' }, { fecha: '12-31', nombre: 'Fin de año' },
    { fecha: '03-10', nombre: 'Cumpleaños de Ana' }, { fecha: '08-02', nombre: 'Cumpleaños de Leo' }]);
  assert.equal(c.leer('MENSAJES'), null);
});

test('leerFecha_ rechaza fechas imposibles y acepta las buenas', () => {
  const c = casa(), leer = t => c.correr('leerFecha_(' + JSON.stringify(t) + ')');
  ['12/25 Navidad', '31/04 Nada', '00/05 Nada', '30/02 Nada', '29/02/2027 Nada', '2027-13-01 Nada', '2027-02-30 Nada']
    .forEach(t => assert.equal(leer(t), null, t));
  assert.equal(leer('25/12 Navidad').fecha, '12-25');
  assert.equal(leer('29/02 Bisiesto').fecha, '02-29');
  assert.equal(leer('29/02/2028 Bisiesto').fecha, '2028-02-29');
  assert.equal(leer('20/06/2027 Viaje').fecha, '2027-06-20');
  assert.equal(leer('2027-6-20 Viaje').fecha, '2027-06-20');
});

test('una fecha imposible no se guarda callada: queda a la vista en el panel', () => {
  const c = recibir(casa(), correo('cuenta: 12/25 Navidad'));
  assert.equal(c.leer('FECHAS'), null);
  assert.equal(c.leer('MENSAJES')[0].asunto, 'cuenta: 12/25 Navidad');
  const d = recibir(casa(), correo('Cuentas', '12/25 Navidad\n10/03 Cumpleaños de Ana'));
  assert.equal(d.leer('FECHAS').length, 3);
  assert.match(d.leer('MENSAJES')[0].texto, /12\/25 Navidad/);
});

// ---------------------------------------------------------------- firmas del correo
const FIRMAS = ['Enviado desde mi iPhone', 'Sent from my iPhone', 'Enviado desde mi Samsung Galaxy S25+', 'Enviado desde mi celular',
  'Obtener Outlook para Android<https://aka.ms/xyz>', 'Obtener Outlook para iOS', 'Get Outlook for iOS', 'Enviado desde Outlook para Android',
  'Enviado desde Yahoo Mail para iPhone', 'Sent from Mail for Windows', 'Enviado desde mi iPhone de Ana', "Sent from Ana's iPhone",
  'Enviado desde mi HUAWEI Mate 20 lite', 'Enviado desde mi celular Claro', 'Mandado desde mi celular', 'Enviado desde mi Redmi Note 12 Pro 5G',
  'El lun, 21 dic 2026 a la(s) 9:00 a.m., Leo Pérez (<leo@example.com>)\nescribió:\n> hola',
  'On Mon, Dec 21, 2026 at 9:00 AM Leo Pérez\n<leo@example.com>\nwrote:\n\n> hola',
  '[image: IMG_1.jpeg]', '[image: un nombre muy largo que Gmail parte\nen dos.jpeg]'];

for (const firma of FIRMAS) test('no es una tarea ni un mensaje: ' + JSON.stringify(firma), () => {
  assert.deepEqual(textos(recibir(casa(), correo('Tarea Ana: comprar pan', '\n\n' + firma))), ['comprar pan']);
  assert.deepEqual(textos(recibir(casa(), correo('Tarea comprar pan', firma))), ['comprar pan']);
  const c = recibir(casa(), correo('Navidad', firma, { fotos: 1 }));
  assert.equal(c.leer('MENSAJES'), null);
  assert.equal(c.leer('FOTOS')[0].titulo, 'Navidad');
});

test('el texto de verdad que menciona esas palabras se queda', () => {
  const lineas = ['Revisar el correo enviado desde mi iPhone', 'Enviado desde mi casa va el paquete', 'Buscar "Sent from my iPhone" en Gmail',
    'Enviado desde mi celular el recibo de la luz', 'Obtener Outlook para la abuela', 'Get Outlook working',
    'Enviado desde el colegio: recoger notas', 'Enviado desde mi celular de la oficina', 'Descargar Outlook para Windows en el PC', 'Pagar el celular Claro',
    'El 3 de enero', 'lo que Ana escribió:', 'leer en voz alta'];
  assert.deepEqual(textos(recibir(casa(), correo('Tareas', lineas.join('\n')))), lineas);
  assert.deepEqual(textos(recibir(casa(), correo('Tareas', '[image: pan.jpg] comprar pan'))), ['comprar pan']);
});

test('tareas por correo: lo de siempre', () => {
  const c = recibir(casa(), correo('Tarea Ana: comprar pan', '- leche\n* huevos\n\nEl lun, 21 dic 2026, Leo escribió:\n> hola'));
  assert.deepEqual(textos(c), ['comprar pan', 'leche', 'huevos']);
  assert.ok(c.leer('TAREAS').every(t => t.para === 'Ana'));
  const d = recibir(casa(), correo('Pendientes', 'leche'), correo('Tarea para Leo', 'sacar la basura'));
  assert.deepEqual(d.leer('TAREAS').map(t => t.para + ' ' + t.texto), ['Ambos leche', 'Leo sacar la basura']);
});

test('una lista larga de tareas no se corta a los 600 caracteres; un mensaje sí', () => {
  const l = Array.from({ length: 20 }, (_, i) => 'tarea número ' + i + ' con un texto más bien largo');
  assert.deepEqual(textos(recibir(casa(), correo('Tareas', l.join('\n')))), l);
  assert.equal(recibir(casa(), correo('Hola', 'a'.repeat(900))).leer('MENSAJES')[0].texto.length, 600);
});

// ---------------------------------------------------------------- correos ya vistos
/** Imita que Google corta la ejecución: desde ahí nada más se guarda. */
const conCorte = c => { c.alEscribir = () => { if (c.muerta) throw new Error('tiempo agotado'); }; return c; };
const vuelta = c => { c.muerta = false; try { c.correr('revisarCorreo()'); } catch (e) { /* cortada */ } };

test('si la ejecución se corta a la mitad, lo ya leído no se repite', () => {
  const c = conCorte(casa());
  let m = 0;
  llegan(c, correo('Tarea: uno'), correo('', '', { cambios: { getSubject: () => { if (!m++) c.muerta = true; return 'Tarea: dos'; } } }));
  vuelta(c);
  assert.deepEqual(textos(c), ['uno']);
  vuelta(c); vuelta(c);
  assert.deepEqual(textos(c), ['uno', 'dos']);
});

test('un correo que falla al leer el destinatario no frena ni repite a los demás, y se deja a los 3 intentos', () => {
  const c = casa();
  let veces = 0;
  llegan(c, correo('Tarea: leche'), correo('x', '', { id: 'malo', cambios: { getTo: () => { veces++; throw new Error('Gmail'); } } }),
    correo('Tarea: pan'));
  for (let i = 0; i < 6; i++) vuelta(c);
  assert.deepEqual(textos(c), ['leche', 'pan']);
  assert.equal(veces, 3);
  assert.ok(c.leer('VISTOS').includes('malo'));
  assert.deepEqual(c.leer('FALLOS'), {});
});

test('un correo que mata la ejecución entera también cuenta como intento', () => {
  const c = conCorte(casa());
  let veces = 0;
  llegan(c, correo('x', '', { id: 'mata', cambios: { getSubject: () => { veces++; c.muerta = true; throw new Error('tiempo agotado'); } } }),
    correo('Tarea: pan'));
  for (let i = 0; i < 6; i++) vuelta(c);
  assert.equal(veces, 3);
  assert.deepEqual(textos(c), ['pan']);
});

test('un hilo o un id que no se deja leer no frena a los demás', () => {
  const c = casa(), error = () => { throw new Error('Gmail'); };
  c.correos = [hilo(correo('Tarea: pan')), { getMessages: error }, hilo(correo('y', '', { cambios: { getId: error } }))];
  vuelta(c);
  assert.deepEqual(textos(c), ['pan']);
});

test('cupo de escrituras: sin correos nuevos no se escribe nada, y cada uno nuevo cuesta pocas', () => {
  const c = recibir(casa(), correo('Tarea: uno'), correo('Tarea: dos'));
  assert.equal(c.escrituras.VISTOS, 2);
  assert.ok(c.escrituras.FALLOS <= 3);
  c.escrituras = {};
  c.correr('revisarCorreo()');
  assert.deepEqual([c.escrituras.VISTOS, c.escrituras.FALLOS], [undefined, undefined]);
});
