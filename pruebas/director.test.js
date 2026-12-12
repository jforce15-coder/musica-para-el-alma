/* Pruebas del Modo Director (node, sin dependencias): el intérprete de órdenes, su validación y cómo se aplican, y del
   tarareo a notas (YIN + cuantización a la escala y al compás). Correr: node pruebas/director.test.js */
'use strict';
var Ordenes = require('../src/ordenes.js'), Notas = require('../src/notas.js');
var bien = 0, mal = 0;
function prueba(nombre, f) {
  try { f(); bien++; } catch (e) { mal++; console.log('✗ ' + nombre + '\n    ' + e.message); }
}
function igual(a, b, que) {
  var x = JSON.stringify(a), y = JSON.stringify(b);
  if (x !== y) throw new Error((que ? que + ': ' : '') + 'esperaba ' + y + ' y salió ' + x);
}
function o(capa, orden, valor) { return { capa: capa, orden: orden, valor: valor }; }

/* ── 1. El intérprete: frase → órdenes { capa, orden, valor } ── */
var FRASES = [
  /* las de las referencias */
  ['más suave', [o('actual', 'volumen', 'suave')]],
  ['staccato', [o('actual', 'articulacion', 'staccato')]],
  ['una octava más arriba', [o('actual', 'octava', 1)]],
  ['lo mismo al revés', [o('actual', 'reves', true)]],
  ['que suene como chelo pizzicato', [o('actual', 'instrumento', 'chelo'), o('actual', 'articulacion', 'pizzicato')]],
  /* instrumento */
  ['que suene como piano', [o('actual', 'instrumento', 'piano')]],
  ['Que suene como un violín', [o('actual', 'instrumento', 'violin')]],
  ['ahora como trompeta', [o('actual', 'instrumento', 'trompeta')]],
  ['cámbialo a flauta', [o('actual', 'instrumento', 'flauta')]],
  ['kalimba', [o('actual', 'instrumento', 'kalimba')]],
  ['que suene como bajo', [o('actual', 'instrumento', 'bajo')]],
  ['pásalo a órgano', [o('actual', 'instrumento', 'organo')]],
  ['que sea un coro de voces', [o('actual', 'instrumento', 'voz')]],
  ['que suene como mi voz', [o('actual', 'instrumento', 'grabacion')]],
  ['que el piano suene como chelo', [o('inst:piano', 'instrumento', 'chelo')]],
  ['cambia el bajo a chelo', [o('inst:bajo', 'instrumento', 'chelo')]],
  /* articulación y volumen */
  ['más legato, por favor', [o('actual', 'articulacion', 'legato')]],
  ['pizzicato', [o('actual', 'articulacion', 'pizzicato')]],
  ['más fuerte', [o('actual', 'volumen', 'fuerte')]],
  ['más bajito', [o('actual', 'volumen', 'suave')]],
  ['más bajo', [o('actual', 'volumen', 'suave')]],
  ['que el chelo suene más suave', [o('inst:chelo', 'volumen', 'suave')]],
  ['el piano staccato', [o('inst:piano', 'articulacion', 'staccato')]],
  ['órgano y más fuerte', [o('actual', 'instrumento', 'organo'), o('actual', 'volumen', 'fuerte')]],
  /* octava */
  ['una octava más abajo', [o('actual', 'octava', -1)]],
  ['sube dos octavas', [o('actual', 'octava', 2)]],
  ['más arriba', [o('actual', 'octava', 1)]],
  ['más grave', [o('actual', 'octava', -1)]],
  ['la flauta una octava más arriba', [o('inst:flauta', 'octava', 1)]],
  /* al revés y tempo */
  ['al revés', [o('actual', 'reves', true)]],
  ['tócalo hacia atrás', [o('actual', 'reves', true)]],
  ['la mitad de rápido', [o('actual', 'tempo', 0.5)]],
  ['más lento', [o('actual', 'tempo', 0.5)]],
  ['el doble de rápido', [o('actual', 'tempo', 2)]],
  /* callar, solo y todas */
  ['calla los violines', [o('inst:violin', 'callar', true)]],
  ['calla la capa 2', [o('n:2', 'callar', true)]],
  ['silencio todos', [o('todas', 'callar', true)]],
  ['que vuelva el piano', [o('inst:piano', 'callar', false)]],
  ['solo el bajo', [o('inst:bajo', 'solo', true)]],
  ['solo la capa 1', [o('n:1', 'solo', true)]],
  ['solo esta capa', [o('actual', 'solo', true)]],
  ['que suenen todas', [o('todas', 'solo', false)]],
  ['todos menos el bajo', [o('inst:bajo', 'callar', true)]],
  ['la primera capa más fuerte', [o('n:1', 'volumen', 'fuerte')]],
  ['la última capa staccato', [o('ultima', 'articulacion', 'staccato')]],
  /* lo que no es una orden */
  ['hola, qué tal', []],
  ['', []]
];
FRASES.forEach(function (f) {
  prueba('interpretar «' + f[0] + '»', function () {
    var r = Ordenes.interpretar(f[0]);
    igual(r.ordenes, f[1], f[0]);
    igual(r.entendi, f[1].length > 0, 'entendí');
    r.ordenes.forEach(function (x) { igual(Ordenes.validar(x), { ok: true }, 'válida'); });
  });
});
if (FRASES.length < 25) { mal++; console.log('✗ hacen falta por lo menos 25 frases'); }

/* ── 2. La validación: solo { capa, orden, valor } de la lista cerrada ── */
prueba('validar rechaza lo que no está en la lista', function () {
  igual(Ordenes.validar(o('actual', 'instrumento', 'guitarra')).ok, false, 'guitarra');
  igual(Ordenes.validar(o('actual', 'octava', 3)).ok, false, 'octava 3');
  igual(Ordenes.validar(o('actual', 'tempo', 1.5)).ok, false, 'tempo 1.5');
  igual(Ordenes.validar(o('capa 9', 'reves', true)).ok, false, 'capa rara');
  igual(Ordenes.validar(o('actual', 'borrar', true)).ok, false, 'orden fuera de la lista');
  igual(Ordenes.validar({ capa: 'actual', orden: 'reves', valor: true, extra: 1 }).ok, false, 'llave de más');
  igual(Ordenes.validar(JSON.parse('{"capa":"inst:chelo","orden":"solo","valor":true}')).ok, true, 'JSON bueno');
});

/* ── 3. Aplicar órdenes al estado de las capas ── */
function estado() {
  return { actual: 'b', capas: [
    { id: 'a', nombre: 'Capa 1', inst: 'piano', vol: 1, mudo: false, solo: false, art: 'normal', oct: 0, reves: false, largo: 8, notas: [{ t: 0, d: 1, n: 60, v: 0.8 }, { t: 2, d: 2, n: 64, v: 0.8 }] },
    { id: 'b', nombre: 'Capa 2', inst: 'grabacion', vol: 1, mudo: false, solo: false, art: 'normal', oct: 0, reves: false, largo: 8, tieneAudio: true, notas: [{ t: 0, d: 0.5, n: 67, v: 0.8 }, { t: 4, d: 1, n: 69, v: 0.8 }] }
  ] };
}
function aplicarFrase(e, frase) { Ordenes.interpretar(frase).ordenes.forEach(function (x) { var r = Ordenes.aplicar(e, x); if (!r.ok) throw new Error(r.error); e = r.estado; }); return e; }
prueba('chelo pizzicato sobre la grabación: chelo con las mismas notas', function () {
  var e0 = estado(), e = aplicarFrase(e0, 'que suene como chelo pizzicato');
  igual([e.capas[1].inst, e.capas[1].art, e.capas[1].ultima], ['chelo', 'pizzicato', 'Pizzicato']);
  igual(e.capas[1].notas, e0.capas[1].notas, 'mismas notas');
  igual(e0.capas[1].inst, 'grabacion', 'no cambia el estado de entrada');
});
prueba('más suave baja el volumen y más fuerte lo sube', function () {
  var e = aplicarFrase(estado(), 'más suave'); igual(e.capas[1].vol, 0.6);
  e = aplicarFrase(e, 'más fuerte'); igual(e.capas[1].vol, 0.9);
});
prueba('octava arriba sobre la grabación pasa a voz y sube', function () {
  var e = aplicarFrase(estado(), 'una octava más arriba'); igual([e.capas[1].inst, e.capas[1].oct], ['voz', 1]);
});
prueba('al revés da la vuelta a las notas en el largo de la capa', function () {
  var e = aplicarFrase(estado(), 'lo mismo al revés');
  igual(e.capas[1].notas.map(function (n) { return [n.t, n.n]; }), [[3, 69], [7.5, 67]]);
  e = aplicarFrase(e, 'al revés'); igual(e.capas[1].notas.map(function (n) { return [n.t, n.n]; }), [[0, 67], [4, 69]], 'dos veces vuelve');
});
prueba('la mitad de rápido alarga la capa y el doble la repite', function () {
  var e = aplicarFrase(estado(), 'el piano la mitad de rápido');
  igual([e.capas[0].largo, e.capas[0].notas.map(function (n) { return [n.t, n.d]; })], [16, [[0, 2], [4, 4]]]);
  e = aplicarFrase(estado(), 'el piano el doble de rápido');
  igual([e.capas[0].largo, e.capas[0].notas.map(function (n) { return n.t; })], [8, [0, 1, 4, 5]]);
});
prueba('callar, solo y todas', function () {
  var e = aplicarFrase(estado(), 'calla el piano'); igual(e.capas[0].mudo, true);
  e = aplicarFrase(e, 'que vuelva el piano'); igual(e.capas[0].mudo, false);
  e = aplicarFrase(e, 'solo la capa 2'); igual([e.capas[0].solo, e.capas[1].solo], [false, true]);
  e = aplicarFrase(e, 'que suenen todas'); igual([e.capas[0].solo, e.capas[1].solo], [false, false]);
});
prueba('una capa que no existe se dice, no se inventa', function () {
  var r = Ordenes.aplicar(estado(), o('inst:trompeta', 'callar', true));
  igual([r.ok, r.error], [false, 'No hay una capa de trompeta.']);
});

/* ── 4. Cuantización de notas ── */
prueba('ajustar a la escala pentatónica de Do', function () {
  igual([61.2, 65.4, 70.2, 66.4, 59.4].map(function (m) { return Notas.ajustarAEscala(m, 0, 'pentatonica'); }), [62, 64, 69, 67, 60]);
});
prueba('la tónica que mejor explica las notas', function () {
  igual(Notas.mejorTonica([67, 69, 71, 74, 76, 79], 'pentatonica'), 7, 'Sol');
});
prueba('cuantizar una pista de tono al compás', function () {
  /* 90 pulsos: un cuadro cada 20 ms; Mi 0–1, Sol 1–2 (un poco desafinado y tarde), silencio, La 3–3.5 */
  var pis = [];
  for (var t = 0; t < 4 * 60 / 90; t += 0.02) {
    var b = t * 90 / 60, m = null, rms = 0.002;
    if (b >= 0.03 && b < 0.93) { m = 64.2; rms = 0.2; } else if (b >= 1.08 && b < 1.93) { m = 66.7; rms = 0.2; } else if (b >= 3 && b < 3.45) { m = 69.1; rms = 0.2; }
    pis.push({ t: t, midi: m, rms: rms });
  }
  var r = Notas.cuantizar(pis, { bpm: 90, pulsos: 4, escala: 'pentatonica', tonica: 0 });
  igual(r.notas.map(function (n) { return [n.t, n.d, n.n]; }), [[0, 1, 64], [1, 1, 67], [3, 0.5, 69]]);
});
prueba('del tarareo simulado a notas (YIN), en 1, 2 y 4 compases', function () {
  [[0, 4, 90], [1, 8, 90], [2, 16, 110], [0, 8, 70]].forEach(function (c) {
    var sr = 22050, x = Notas.frasePrueba(c[0], sr, c[2], c[1]), r = Notas.analizar(x, sr, { bpm: c[2], pulsos: c[1] }), esp = Notas.notasDeFrase(c[0], c[1]);
    igual(r.notas.map(function (n) { return n.n; }), esp.map(function (n) { return n[2]; }), 'notas de la frase ' + c[0]);
    r.notas.forEach(function (n, i) { if (Math.abs(n.t - esp[i][0]) > 0.25 || Math.abs(n.d - esp[i][1]) > 0.26) throw new Error('tiempo de la nota ' + i + ' de la frase ' + c[0]); });
  });
});
prueba('la octava natural lleva el bajo abajo y la flauta arriba', function () {
  var ns = [{ t: 0, d: 1, n: 57, v: 1 }, { t: 1, d: 1, n: 60, v: 1 }];
  igual([Notas.octavaNatural(ns, 'bajo'), Notas.octavaNatural(ns, 'flauta'), Notas.octavaNatural(ns, 'piano')], [-2, 2, 0]);
});
prueba('staccato acorta y legato junta las notas', function () {
  var c = { inst: 'piano', largo: 4, art: 'staccato', oct: 0, notas: [{ t: 0, d: 1, n: 60, v: 1 }, { t: 2, d: 1, n: 64, v: 1 }] };
  igual(Notas.paraTocar(c).map(function (n) { return n.d; }), [0.22, 0.22]);
  c.art = 'legato'; igual(Notas.paraTocar(c).map(function (n) { return n.d; }), [2.04, 2.04]);
});
prueba('la escalera: de 5 a 8 zonas de la pentatónica, y la zona de un tono', function () {
  igual(Notas.escalera(0, 7, 60), [60, 62, 64, 67, 69, 72, 74]);
  igual(Notas.escalera(7, 5, 60).length, 5);
  igual(Notas.escalera(0, 12, 60).length, 8);
  var e = Notas.escalera(0, 7, 60); igual([Notas.zona(64.3, e), Notas.zona(52, e), Notas.zona(86, e)], [2, 2, 6]);
});

console.log((mal ? '✗ ' : '✓ ') + bien + ' pruebas bien, ' + mal + ' mal (' + FRASES.length + ' frases de director)');
process.exit(mal ? 1 : 0);
