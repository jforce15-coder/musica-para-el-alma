/* Del tarareo a notas (T2): YIN por ventanas → pista de tono → notas cuantizadas a la escala y al compás. También la
   escalera de notas, cómo suena cada capa (octava natural del instrumento y articulación) y la frase tarareada de
   «Simular voz». Puro: sin Web Audio ni página, así se prueba con node (pruebas/director.test.js). */
(function (raiz, fabrica) {
  var m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m; else raiz.Notas = m;
})(this, function () {
  'use strict';

  var ESCALAS = { pentatonica: [0, 2, 4, 7, 9], mayor: [0, 2, 4, 5, 7, 9, 11], menor: [0, 3, 5, 7, 10] };
  var NOMBRES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
  var PASO = 0.25;   // la cuadrícula: semicorcheas (un cuarto de pulso)

  function aMidi(f) { return 69 + 12 * Math.log2(f / 440); }
  function hz(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function nombre(n) { return NOMBRES[((Math.round(n) % 12) + 12) % 12]; }
  function mod(a, b) { return ((a % b) + b) % b; }

  /* YIN (de prototipo/banco-musica.html): x de largo 2W, busca el periodo entre minF y maxF. → { f, clar } o null */
  var YD = null;
  function yin(x, sr, minF, maxF) {
    var W = x.length >> 1, tMin = Math.max(2, Math.floor(sr / maxF)), tMax = Math.min(W - 2, Math.ceil(sr / minF)), run = 0, tau, j, s, df;
    if (!YD || YD.length < tMax + 2) YD = new Float32Array(tMax + 2);
    YD[0] = 1;
    for (tau = 1; tau <= tMax + 1; tau++) { s = 0; for (j = 0; j < W; j++) { df = x[j] - x[j + tau]; s += df * df; } run += s; YD[tau] = run ? s * tau / run : 1; }
    var t = -1;
    for (tau = tMin; tau <= tMax; tau++) if (YD[tau] < 0.15) { while (tau + 1 <= tMax && YD[tau + 1] < YD[tau]) tau++; t = tau; break; }
    if (t < 0) { var mn = tMin; for (tau = tMin; tau <= tMax; tau++) if (YD[tau] < YD[mn]) mn = tau; if (YD[mn] > 0.35) return null; t = mn; }
    var a = YD[t - 1], b = YD[t], c = YD[t + 1], den = a + c - 2 * b, sh = den ? (a - c) / (2 * den) : 0;
    return { f: sr / (t + Math.max(-1, Math.min(1, sh))), clar: 1 - b };
  }

  /* La pista de tono de una grabación: una ventana cada ~21 ms. → [{ t (s), midi o null, rms }] */
  var MIN_F = 70, MAX_F = 1100;
  function pista(muestras, sr) {
    var dec = sr >= 32000 ? 2 : 1, tasa = sr / dec, n = Math.floor(muestras.length / dec), d = new Float32Array(n), i;
    for (i = 0; i < n; i++) { var s = 0; for (var k = 0; k < dec; k++) s += muestras[i * dec + k]; d[i] = s / dec; }
    var V = 1024, salto = Math.round(tasa * 0.0213), out = [];
    var ventana = new Float32Array(V);
    for (var p = 0; p + V <= n; p += salto) {
      var e = 0; for (i = 0; i < V; i++) { ventana[i] = d[p + i]; }
      for (i = V >> 1; i < V; i++) e += d[p + i] * d[p + i];
      var rms = Math.sqrt(e / (V >> 1)), r = rms > 0.01 ? yin(ventana, tasa, MIN_F, MAX_F) : null;
      out.push({ t: (p + V * 0.75) / tasa, midi: r && r.clar > 0.6 ? aMidi(r.f) : null, rms: rms });
    }
    return out;
  }

  function ajustarAEscala(midi, tonica, escala) {
    var g = ESCALAS[escala] || ESCALAS.pentatonica, best = null, bd = 99;
    for (var o = -1; o <= 1; o++) g.forEach(function (x) {
      var cand = Math.floor((midi - tonica) / 12) * 12 + tonica + x + o * 12, dd = Math.abs(cand - midi);
      if (dd < bd - 1e-9) { bd = dd; best = cand; }
    });
    return best;
  }
  /* La tónica que mejor explica las notas (la que menos las mueve al ajustarlas a la escala) */
  function mejorTonica(midis, escala) {
    var mejor = 0, menor = Infinity;
    for (var k = 0; k < 12; k++) {
      var err = 0; midis.forEach(function (m) { var dd = ajustarAEscala(m, k, escala) - m; err += dd * dd; });
      if (err < menor - 1e-9) { menor = err; mejor = k; }
    }
    return mejor;
  }
  function mediana(l) { var s = l.slice().sort(function (a, b) { return a - b; }), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; }

  /* Cuantiza la pista: cada cuarto de pulso toma la mediana de su tono; las celdas iguales seguidas son una nota, salvo que
     el volumen caiga en medio (otro ataque). opc: { bpm, pulsos, escala, tonica (opcional) } → { notas: [{t,d,n,v}], tonica } */
  function cuantizar(pis, opc) {
    var bpm = opc.bpm, pulsos = opc.pulsos, escala = opc.escala || 'pentatonica', nc = Math.round(pulsos / PASO), celdas = [];
    var maxRms = 0; pis.forEach(function (f) { if (f.rms > maxRms) maxRms = f.rms; });
    for (var c = 0; c < nc; c++) celdas.push({ fr: [], midis: [] });
    pis.forEach(function (f) {
      var b = f.t * bpm / 60, c = Math.floor(b / PASO + 1e-9); if (c < 0 || c >= nc) return;
      celdas[c].fr.push(f); if (f.midi != null && f.rms > maxRms * 0.12) celdas[c].midis.push(f.midi);
    });
    celdas.forEach(function (x) { x.m = x.fr.length && x.midis.length / x.fr.length >= 0.4 ? mediana(x.midis) : null; });
    var voz = celdas.filter(function (x) { return x.m != null; }).map(function (x) { return x.m; });
    if (!voz.length) return { notas: [], tonica: opc.tonica != null ? opc.tonica : 0 };
    var tonica = opc.tonica != null ? opc.tonica : mejorTonica(voz, escala);
    celdas.forEach(function (x) { x.n = x.m == null ? null : ajustarAEscala(x.m, tonica, escala); });
    /* Ataques: el volumen sube a más del triple de lo que era hace menos de 90 ms → una nota empieza en la celda más cercana */
    var ataque = {}, ultimo = -1;
    pis.forEach(function (f, i) {
      if (f.rms < maxRms * 0.15) return;
      var mn = Infinity, k = i, tMin = f.t;
      for (var j = i - 1; j >= 0 && f.t - pis[j].t <= 0.09; j--) if (pis[j].rms < mn) { mn = pis[j].rms; k = j; tMin = pis[j].t; }
      if (mn < f.rms * 0.33 && (ultimo < 0 || f.t - ultimo > 0.08)) {
        ultimo = f.t; ataque[Math.round((tMin * bpm / 60) / PASO)] = true;
      }
    });
    var notas = [], cur = null;
    celdas.forEach(function (x, i) {
      var pico = x.fr.reduce(function (a, f) { return Math.max(a, f.rms); }, 0);
      if (x.n == null) { cur = null; return; }
      if (cur && cur.n === x.n && !ataque[i]) { cur.d += PASO; cur.pico = Math.max(cur.pico, pico); return; }
      /* Sin ataque y a un tono o menos: es el deslizamiento de la voz, no otra nota (al entrar o al soltar) */
      var sigue = cur && !ataque[i] && Math.abs(cur.n - x.n) <= 2, sig = celdas[i + 1];
      if (sigue && cur.d === PASO) { cur.n = x.n; cur.d += PASO; cur.pico = Math.max(cur.pico, pico); return; }
      if (sigue && (!sig || sig.n == null || ataque[i + 1])) { cur.d += PASO; return; }
      cur = { t: i * PASO, d: PASO, n: x.n, pico: pico }; notas.push(cur);
    });
    return { tonica: tonica, notas: notas.map(function (x) {
      return { t: x.t, d: x.d, n: x.n, v: Math.round(Math.max(0.45, Math.min(1, 0.45 + 0.55 * x.pico / (maxRms || 1))) * 100) / 100 };
    }) };
  }
  function analizar(muestras, sr, opc) { return cuantizar(pista(muestras, sr), opc); }

  /* ── Cómo suena cada capa ── */
  /* El centro cómodo de cada instrumento: la frase tarareada se mueve por octavas hasta ahí (un bajo no suena en la voz) */
  var CENTRO = { piano: 64, chelo: 50, violin: 74, trompeta: 66, flauta: 77, kalimba: 72, bajo: 38, organo: 62, voz: 60, grabacion: 0 };
  function octavaNatural(notas, inst) {
    if (!notas || !notas.length || !CENTRO[inst]) return 0;
    var med = mediana(notas.map(function (n) { return n.n; }));
    return Math.round((CENTRO[inst] - med) / 12);
  }
  /* Las notas como suenan: con la octava natural y la del director, y la articulación aplicada a las duraciones.
     capa: { inst, notas, oct, art, largo } → [{ t, d, n, v }] */
  function paraTocar(capa) {
    var ns = (capa.notas || []).slice().sort(function (a, b) { return a.t - b.t; }), largo = capa.largo || 8;
    var sube = (octavaNatural(ns, capa.inst) + (capa.oct || 0)) * 12;
    return ns.map(function (x, i) {
      var d = x.d, sig = ns[i + 1] ? ns[i + 1].t : largo + (ns[0] ? ns[0].t : 0);
      if (capa.art === 'staccato') d = Math.min(x.d * 0.45, 0.22);
      else if (capa.art === 'pizzicato') d = Math.min(x.d, 0.3);
      else if (capa.art === 'legato') d = Math.max(x.d, sig - x.t + 0.04);
      return { t: x.t, d: Math.max(0.06, Math.round(d * 1000) / 1000), n: Math.max(21, Math.min(108, x.n + sube)), v: x.v };
    });
  }

  /* ── Escalera de notas: de 5 a 8 zonas de la pentatónica de la tónica ── */
  function escalera(tonica, zonas, base) {
    zonas = Math.max(5, Math.min(8, zonas || 7)); base = base || 60;
    var g = ESCALAS.pentatonica, out = [], raiz = base + mod(tonica - base, 12);
    if (raiz - base > 6) raiz -= 12;
    for (var i = 0; out.length < zonas; i++) out.push(raiz + Math.floor(i / g.length) * 12 + g[i % g.length]);
    return out;
  }
  /* La zona más cercana a un tono (doblado por octavas al rango de la escalera) */
  function zona(midi, esc) {
    if (midi == null || !esc.length) return -1;
    var lo = esc[0], hi = esc[esc.length - 1], m = midi;
    while (m < lo - 1.5) m += 12;
    while (m > hi + 1.5) m -= 12;
    var best = 0; esc.forEach(function (z, i) { if (Math.abs(z - m) < Math.abs(esc[best] - m)) best = i; });
    return best;
  }

  /* ── «Simular voz»: frases tarareadas sintetizadas (oscilador con armónicos, vibrato, deslizamiento y respiración) ── */
  var FRASES = [
    { nombre: 'Melodía', notas: [[0, 1, 64], [1, 1, 67], [2, 0.5, 69], [2.5, 0.5, 67], [3, 1, 64], [4, 1.5, 62], [5.5, 0.5, 64], [6, 2, 60]] },
    { nombre: 'Línea grave', notas: [[0, 0.5, 48], [0.5, 0.5, 48], [1, 1, 55], [2, 1, 57], [3, 1, 55], [4, 1, 52], [5, 1, 50], [6, 1.5, 48], [7.5, 0.5, 50]] },
    { nombre: 'Contracanto', notas: [[0, 0.5, 72], [0.5, 0.5, 74], [1, 1, 76], [2, 2, 79], [4, 0.5, 76], [4.5, 0.5, 74], [5, 1, 72], [6, 1, 69], [7, 1, 72]] }
  ];
  /* Las notas de la frase k para un largo en pulsos (1 compás = la primera mitad; 4 compases = dos veces, la segunda con final distinto) */
  function notasDeFrase(k, pulsos) {
    var base = FRASES[mod(k, FRASES.length)].notas, out = [];
    for (var vuelta = 0; vuelta * 8 < pulsos; vuelta++) base.forEach(function (x, i) {
      var t = vuelta * 8 + x[0]; if (t >= pulsos) return;
      var n = x[2]; if (vuelta % 2 === 1 && i === base.length - 1) n = base[i - 1][2];   // la segunda vez cierra distinto
      out.push([t, Math.min(x[1], pulsos - t), n]);
    });
    return out;
  }
  function azar(sem) { var s = sem >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function frasePrueba(k, sr, bpm, pulsos) {
    var notas = notasDeFrase(k, pulsos), spb = 60 / bpm, largo = Math.round(pulsos * spb * sr), out = new Float32Array(largo);
    var r = azar(7 + k * 31), desaf = 0.18;   // un poco desafinada, como quien tararea
    var ph = 0, prevF = hz(notas[0][2] + desaf), ruido = azar(99);
    notas.forEach(function (x, i) {
      var t0 = x[0] * spb + (r() - 0.5) * 0.04, t1 = (x[0] + x[1]) * spb - 0.06, f = hz(x[2] + desaf + (r() - 0.5) * 0.12);
      var i0 = Math.max(0, Math.round(t0 * sr)), i1 = Math.min(largo, Math.round(t1 * sr)), ataque = 0.03 * sr, suelta = 0.05 * sr;
      var desde = i > 0 && notas[i - 1][0] + notas[i - 1][1] >= x[0] - 1e-6 ? prevF : f;
      for (var j = i0; j < i1; j++) {
        var tt = (j - i0) / sr, des = Math.min(1, tt / 0.05), fr = desde + (f - desde) * des;
        var vib = Math.min(1, Math.max(0, (tt - 0.15) / 0.2)) * 0.3, fv = fr * Math.pow(2, vib * Math.sin(2 * Math.PI * 5.5 * tt) / 12);
        ph += 2 * Math.PI * fv / sr; if (ph > 1e6) ph -= 2e5 * Math.PI;
        var env = Math.min(1, (j - i0) / ataque) * Math.min(1, (i1 - j) / suelta);
        out[j] = env * (0.42 * Math.sin(ph) + 0.2 * Math.sin(2 * ph) + 0.09 * Math.sin(3 * ph) + 0.04 * Math.sin(4 * ph)) + (ruido() - 0.5) * 0.004;
      }
      prevF = f;
    });
    return out;
  }

  return { ESCALAS: ESCALAS, PASO: PASO, FRASES: FRASES, CENTRO: CENTRO, aMidi: aMidi, hz: hz, nombre: nombre, yin: yin, pista: pista,
    ajustarAEscala: ajustarAEscala, mejorTonica: mejorTonica, cuantizar: cuantizar, analizar: analizar, octavaNatural: octavaNatural,
    paraTocar: paraTocar, escalera: escalera, zona: zona, notasDeFrase: notasDeFrase, frasePrueba: frasePrueba };
});
