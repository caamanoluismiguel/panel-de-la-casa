const { casa, correo, hilo, hora } = require('./arnes.js');
const test = require('node:test'), assert = require('node:assert/strict');

const dia = (c, cuando) => { c.ahora = hora(cuando); c.correr('revisarCorreo()'); };
const dibujar = (c, nino, titulo, cuando, fotos) => {
  c.correos.unshift(hilo(correo('dibujo ' + nino + ': ' + titulo, '', { fotos: fotos || 1, fecha: cuando })));
  dia(c, cuando);
};
const nombres = c => Object.values(c.libros).map(l => l.nombre);
const dibujosEn = (c, id) => c.libros[id].paginas.length - 1;   // sin la portada

test('el libro se pone al día cuando llegan dibujos, en la misma presentación y una vez al día', () => {
  const c = casa({ NINOS: 'Ana,Leo' });
  dibujar(c, 'Ana', 'uno', '2026-12-21T10:00');
  assert.deepEqual(nombres(c), ['Dibujos de Ana 2026']);
  dibujar(c, 'Ana', 'dos', '2026-12-21T11:00', 3);
  assert.equal(dibujosEn(c, 'libro-1'), 1, 'el mismo día no se rehace');
  dia(c, '2026-12-22T08:00');
  assert.equal(dibujosEn(c, 'libro-1'), 4);
  assert.equal(Object.keys(c.libros).length, 1);
  dia(c, '2026-12-23T08:00');
  assert.equal(c.libros['libro-1'].guardado, 2, 'sin dibujos nuevos no se rehace');
});

test('dos niños que dibujan todos los días: ninguno deja al otro sin libro', () => {
  const c = casa({ NINOS: 'Ana,Leo' });
  dibujar(c, 'Ana', 'a', '2026-12-21T10:00'); dibujar(c, 'Leo', 'b', '2026-12-21T10:05'); dia(c, '2026-12-21T10:10');
  dibujar(c, 'Ana', 'c', '2026-12-22T10:00'); dibujar(c, 'Leo', 'd', '2026-12-22T10:05');
  dia(c, '2026-12-23T10:00'); dia(c, '2026-12-23T10:05'); dia(c, '2026-12-23T10:10');
  assert.deepEqual(nombres(c).sort(), ['Dibujos de Ana 2026', 'Dibujos de Leo 2026']);
  assert.deepEqual(Object.keys(c.libros).map(id => dibujosEn(c, id)), [2, 2]);
});

/** Como queda una casa que ya armó su libro con la versión anterior: solo el id, sin el número de dibujos. */
function casaVieja() {
  const c = casa({ NINOS: 'Ana' });
  dibujar(c, 'Ana', 'uno', '2026-12-05T10:00'); dibujar(c, 'Ana', 'dos', '2026-12-05T11:00');
  c.libros['libro-1'].paginas.length = 2;
  c.props.LIBROS_DIBUJOS = JSON.stringify({ 'Ana 2026': 'libro-1' });
  c.props.LIBROS_DIA = '2026-12-05';
  return c;
}

test('un libro guardado con el formato viejo se rehace en la misma presentación', () => {
  const c = casaVieja();
  dia(c, '2026-12-21T10:00');
  assert.deepEqual(Object.keys(c.libros), ['libro-1']);
  assert.equal(dibujosEn(c, 'libro-1'), 2);
});

test('formato viejo, a mano desde el editor: también la misma presentación', () => {
  const c = casaVieja();
  c.ahora = hora('2026-12-21T10:00'); c.correr('armarLibrosDibujos()');
  assert.deepEqual(Object.keys(c.libros), ['libro-1']);
  assert.equal(dibujosEn(c, 'libro-1'), 2);
});

test('si la presentación no se deja abrir ese día, no se crea otra: se intenta al siguiente', () => {
  const c = casaVieja();
  c.fallaAbrirLibro = true; dia(c, '2026-12-21T10:00');
  assert.deepEqual(Object.keys(c.libros), ['libro-1']);
  c.fallaAbrirLibro = false; dia(c, '2026-12-22T10:00');
  assert.equal(dibujosEn(c, 'libro-1'), 2);
});

test('si la borraron de Drive, se arma una nueva', () => {
  const c = casaVieja();
  c.archivos['libro-1'].papelera = true; dia(c, '2026-12-21T10:00');
  assert.deepEqual(Object.keys(c.libros), ['libro-1', 'libro-2']);
});

test('del 1 al 7 de enero entra lo de fin de diciembre, y después no', () => {
  const c = casa({ NINOS: 'Ana' });
  dibujar(c, 'Ana', 'uno', '2026-12-30T10:00');
  dibujar(c, 'Ana', 'dos', '2026-12-31T20:00');
  dibujar(c, 'Ana', 'tres', '2026-12-31T21:00');
  dia(c, '2027-01-01T10:00');
  assert.deepEqual(nombres(c), ['Dibujos de Ana 2026']);
  assert.equal(dibujosEn(c, 'libro-1'), 3);
  dibujar(c, 'Ana', 'ya es enero', '2027-01-02T10:00');
  dia(c, '2027-01-03T10:00');
  assert.deepEqual(nombres(c), ['Dibujos de Ana 2026'], 'el de 2027 espera a diciembre');
  assert.equal(dibujosEn(c, 'libro-1'), 3);
  const d = casa({ NINOS: 'Ana' });
  dibujar(d, 'Ana', 'tarde', '2027-01-08T10:00');
  assert.deepEqual(nombres(d), []);
});

test('a mano en enero también arma el del año anterior', () => {
  const c = casa({ NINOS: 'Ana' });
  dibujar(c, 'Ana', 'uno', '2026-11-20T10:00');
  assert.deepEqual(nombres(c), []);
  c.ahora = hora('2027-01-03T10:00'); c.correr('armarLibrosDibujos()');
  assert.deepEqual(nombres(c), ['Dibujos de Ana 2026']);
});
