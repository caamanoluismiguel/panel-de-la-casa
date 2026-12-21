const { casa, hora } = require('./arnes.js');
const test = require('node:test'), assert = require('node:assert/strict');

/** Los eventos de lluvia de estrellas que vería la tablet a esa hora. */
function lluvias(cuando) {
  const c = casa({}, { ahora: cuando }), ms = hora(cuando);
  return c.correr(`cieloEventos_({ lluvia: cieloLluvia_(${ms}, 30) }, ${ms}, null)`).map(e => e.corto);
}

test('las Cuadrántidas siguen después de medianoche, hasta el amanecer', () => {
  ['2027-01-03T20:00', '2027-01-03T23:55', '2027-01-04T00:05', '2027-01-04T04:30', '2027-01-04T05:55']
    .forEach(t => assert.deepEqual(lluvias(t), ['Cuadrántidas'], t));
  assert.deepEqual(lluvias('2027-01-04T06:05'), []);
});

test('las demás lluvias: se anuncian antes y duran su noche', () => {
  assert.deepEqual(lluvias('2026-12-10T09:00'), ['Gemínidas']);
  assert.deepEqual(lluvias('2026-12-14T02:00'), ['Gemínidas']);
  assert.deepEqual(lluvias('2026-12-14T09:00'), ['Cuadrántidas']);
});

test('el toque al reloj sale la tarde del 3 de enero y no se repite el 4', () => {
  const c = casa({}, { ahora: '2027-01-03T18:05' });
  const avisos = () => ((c.leer('TOQUES') || {}).Ana || []).filter(t => /Cuadrántidas/.test(t.texto)).length;
  c.correr('cieloToques_()');
  assert.equal(avisos(), 1);
  ['2027-01-04T00:30', '2027-01-04T18:05'].forEach(t => { c.ahora = hora(t); c.correr('cieloToques_()'); });
  assert.equal(avisos(), 1);
});
