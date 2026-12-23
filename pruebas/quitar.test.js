/** Quitar una foto la esconde en la tablet y se puede devolver; nunca le pide a nadie borrar la original. */
const { panel } = require('./pantalla.js'), test = require('node:test'), assert = require('node:assert/strict');
const datos = { fotos: [{ id: 'f1', titulo: 'Playa' }, { id: 'f2', titulo: 'Parque' }], dibujos: { lista: [{ id: 'd1', titulo: 'Gato', nino: 'Leo', fecha: '2026-12-01' }] } };
const cielo = { hay: true, titulo: 'Cielo estrellado', lineas: ['Tomada ayer'], img: '', mirando: false, foto: 'file:///x/cielo/1797993482011.jpg' };

test('quitar, deshacer y devolver una foto de la familia', () => {
  const p = panel('2026-12-22T10:00', { datos }), n = p.pedidos.length;
  p.hacer('go:fotos'); p.hacer('ver:f0'); p.hacer('quitarver');
  assert.doesNotMatch(p.pagina('fotos'), /Playa/); assert.match(p.pagina('fotos'), /Parque/);
  assert.deepEqual(JSON.parse(p.guardado.fotosQuitadas), ['f1']);
  p.hacer('des'); assert.match(p.pagina('fotos'), /Playa/);
  p.hacer('ver:f1'); p.hacer('quitarver'); assert.doesNotMatch(p.pagina('fotos'), /Parque/);
  assert.match(p.pagina('ajustes'), /1 foto escondida/); p.hacer('devolverfotos');
  assert.match(p.pagina('fotos'), /Parque/); assert.doesNotMatch(p.pagina('ajustes'), /Devolver todas/);
  assert.ok(!p.pedidos.slice(n).some(q => /borrar|quitar/.test(q.a)));
});
test('la foto quitada sigue quitada al volver a abrir, y sin fotos no falla', () => {
  const p = panel('2026-12-22T10:00', { datos, guardado: { fotosQuitadas: '["f1","f2","d1"]' } });
  assert.match(p.pagina('fotos'), /aparecen aquí/); p.hacer('ver:f0'); p.hacer('quitarver'); p.hacer('mov:1'); p.corre(300);
});
test('la foto del cielo se quita, y la siguiente sí sale', () => {
  const p = panel('2026-12-22T20:00', { datos }); p.js('VENT=' + JSON.stringify(cielo) + ';ventT=+new Date()');
  assert.match(p.pagina('cielo'), /Quitar foto/); p.hacer('quitarcielo'); assert.doesNotMatch(p.pagina('cielo'), /Cielo estrellado/);
  p.js('VENT.foto="file:///x/cielo/1797999999999.jpg"'); assert.match(p.pagina('cielo'), /Cielo estrellado/);
});
test('la foto del cielo se queda si el celular se apaga; lo que está mirando en vivo no', () => {
  const g = { ventana: JSON.stringify(cielo) }, p = panel('2026-12-23T09:00', { datos, guardado: g });
  assert.match(p.pagina('cielo'), /Cielo estrellado/);
  p.js('VENT.mirando=true;VENT.foto="file:///x/cielo/1797993482011v.jpg";ventT=+new Date()-21*60000'); assert.doesNotMatch(p.pagina('cielo'), /Cielo estrellado/);
});
