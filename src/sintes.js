/* Los instrumentos, sintetizados con Web Audio (sin sonidos descargados). Los timbres de piano, órgano, flauta, trompeta,
   bajo, cuerdas y kalimba vienen de prototipo/banco-musica.html; chelo, violín, voz y el pizzicato son nuevos. */
(function (raiz, fabrica) {
  var m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m; else raiz.Sintes = m;
})(this, function () {
  'use strict';

  var INFO = {
    piano: { col: '#E9826A', rev: 0.16 }, chelo: { col: '#8C6A4F', rev: 0.3 }, violin: { col: '#B0823E', rev: 0.3 },
    trompeta: { col: '#B5624E', rev: 0.15 }, flauta: { col: '#5FA3A0', rev: 0.26 }, kalimba: { col: '#9C7BB8', rev: 0.3 },
    bajo: { col: '#4A5878', rev: 0.03 }, organo: { col: '#C9A24A', rev: 0.14 }, voz: { col: '#D08C5B', rev: 0.24 },
    grabacion: { col: '#7C9A82', rev: 0.08 }
  };

  /* crear(ctx): el banco de sonido sobre un AudioContext. → { maestro, bus(rev), nota(inst, n, t, dur, vel, bus, art), clic(t, fuerte) } */
  function crear(c) {
    var maestro = c.createGain(); maestro.gain.value = 0.8;
    var comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    maestro.connect(comp); comp.connect(c.destination);
    var rev = c.createConvolver(), len = Math.floor(c.sampleRate * 1.8), ir = c.createBuffer(2, len, c.sampleRate), i;
    for (var ch = 0; ch < 2; ch++) { var d = ir.getChannelData(ch); for (i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    rev.buffer = ir; var rg = c.createGain(); rg.gain.value = 0.5; rev.connect(rg); rg.connect(maestro);
    var ruidoB = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = ruidoB.getChannelData(0); for (i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    var vivas = [];

    function bus(r) { var g = c.createGain(), s = c.createGain(); s.gain.value = r; g.connect(maestro); g.connect(s); s.connect(rev); return g; }

    /* Una nota de duración conocida (en segundos): ataque, cuerpo y suelta según el instrumento y la articulación */
    function nota(inst, n, t, dur, vel, destino, art) {
      var f = 440 * Math.pow(2, (n - 69) / 12), env = c.createGain(), src = [], lp = null, relT = 0.12, pk, fin;
      vel = vel == null ? 0.8 : vel; env.gain.setValueAtTime(0, t); var rel = c.createGain(); env.connect(rel); rel.connect(destino);
      function o(type, fr, g, det, dest) { var x = c.createOscillator(); x.type = type; x.frequency.value = fr; if (det) x.detune.value = det; var gg = c.createGain(); gg.gain.value = g; x.connect(gg); gg.connect(dest || env); x.start(t); x._g = gg; src.push(x); return x; }
      function filtro(fr, q) { lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(fr, t); lp.Q.value = q || 0.7; lp.connect(env); return lp; }
      function ruido(tipo, fr, q, g, dest) { var r = c.createBufferSource(); r.buffer = ruidoB; r.loop = true; var b = c.createBiquadFilter(); b.type = tipo; b.frequency.value = fr; b.Q.value = q; var gg = c.createGain(); gg.gain.value = g; r.connect(b); b.connect(gg); gg.connect(dest || env); r.start(t, Math.random() * 0.5); src.push(r); return gg; }
      function vibrato(hzv, cents, desde) { var l = c.createOscillator(), lg = c.createGain(); l.frequency.value = hzv; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(cents, t + desde); l.connect(lg); l.start(t); src.push(l); return lg; }
      var pulsado = art === 'pizzicato' || inst === 'kalimba' || inst === 'piano';
      if (art === 'pizzicato' && (inst === 'chelo' || inst === 'violin' || inst === 'bajo' || inst === 'voz')) {
        /* cuerda pellizcada: golpe brillante que se apaga solo */
        filtro(Math.min(9000, f * (inst === 'chelo' ? 6 : 9)), 1.2); lp.frequency.setTargetAtTime(f * 2.2, t + 0.005, 0.08);
        o('triangle', f, 0.6, 0, lp); o('sawtooth', f, 0.18, 4, lp); o('sine', f * 2, 0.12, 0, lp);
        pk = 0.62 * vel; env.gain.linearRampToValueAtTime(pk, t + 0.003); env.gain.setTargetAtTime(0.0001, t + 0.003, inst === 'chelo' ? 0.22 : 0.14);
        fin = t + 1.4; relT = 0.08;
      } else if (inst === 'organo') { [[1, 0.5], [2, 0.36], [3, 0.2], [4, 0.16], [6, 0.08]].forEach(function (p) { o('sine', f * p[0], p[1] * 0.5); }); pk = 0.42 * vel; env.gain.linearRampToValueAtTime(pk, t + 0.012); relT = 0.07; }
      else if (inst === 'flauta') {
        filtro(Math.min(9000, f * 5), 0.5);
        var x = o('sine', f, 0.62, 0, lp); o('triangle', f * 2, 0.06, 0, lp); vibrato(5, f * 0.006, 0.35).connect(x.frequency);
        ruido('bandpass', f * 2, 2, 0.07);
        pk = 0.48 * vel; env.gain.linearRampToValueAtTime(pk, t + 0.07); relT = 0.12;
      } else if (inst === 'trompeta') {
        filtro(350, 1.6); lp.frequency.linearRampToValueAtTime(900 + 2400 * vel, t + 0.07); lp.frequency.setTargetAtTime(1500 + 600 * vel, t + 0.07, 0.2);
        o('sawtooth', f, 0.3, -6, lp); o('sawtooth', f, 0.3, 6, lp);
        pk = 0.42 * vel; env.gain.linearRampToValueAtTime(pk, t + 0.05); env.gain.setTargetAtTime(pk * 0.82, t + 0.05, 0.2); relT = 0.14;
      } else if (inst === 'bajo') {
        filtro(1400 * vel + 200, 4); lp.frequency.setTargetAtTime(380, t + 0.01, 0.12); o('sawtooth', f, 0.45, 0, lp); o('sine', f, 0.6, 0, lp);
        pk = 0.7 * vel; env.gain.linearRampToValueAtTime(pk, t + 0.006); env.gain.setTargetAtTime(pk * 0.6, t + 0.006, 0.3); relT = 0.08;
      } else if (inst === 'chelo' || inst === 'violin') {
        /* cuerdas frotadas: dos sierras desafinadas, vibrato que llega tarde y el arco que entra despacio */
        var chelo = inst === 'chelo';
        filtro(chelo ? 1500 : 3200, chelo ? 0.9 : 0.6); var vb = vibrato(chelo ? 5 : 5.8, chelo ? 9 : 12, 0.3);
        [o('sawtooth', f, 0.2, -6, lp), o('sawtooth', f, 0.2, 6, lp), o(chelo ? 'triangle' : 'sawtooth', chelo ? f / 2 : f * 2, chelo ? 0.12 : 0.04, 0, lp)].forEach(function (y) { vb.connect(y.detune); });
        ruido('bandpass', f * 3, 1.5, chelo ? 0.025 : 0.02);
        pk = (chelo ? 0.4 : 0.34) * vel; env.gain.linearRampToValueAtTime(pk, t + (art === 'staccato' ? 0.02 : chelo ? 0.12 : 0.09)); relT = art === 'staccato' ? 0.06 : 0.25;
      } else if (inst === 'voz') {
        /* «aaa» de coro: sierras por tres formantes de la vocal a */
        var ent = c.createGain(), vv = vibrato(5.2, 14, 0.25);
        [-7, 7].forEach(function (det) { var so = c.createOscillator(); so.type = 'sawtooth'; so.frequency.value = f; so.detune.value = det; vv.connect(so.detune); so.connect(ent); so.start(t); src.push(so); });
        [[800, 6, 1], [1150, 7, 0.5], [2900, 9, 0.18]].forEach(function (fm) { var b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fm[0]; b.Q.value = fm[1]; var g = c.createGain(); g.gain.value = fm[2] * 2.2; ent.connect(b); b.connect(g); g.connect(env); });
        pk = 0.36 * vel; env.gain.linearRampToValueAtTime(pk, t + 0.08); relT = 0.18;
      } else if (inst === 'kalimba') {
        o('sine', f, 0.6); var p2 = o('sine', f * 5.95, 0.16); p2._g.gain.setTargetAtTime(0, t + 0.002, 0.05); var p3 = o('sine', f * 16.2, 0.035); p3._g.gain.setTargetAtTime(0, t + 0.002, 0.012);
        var cl = ruido('highpass', 2500, 0.7, 0.1); cl.gain.setTargetAtTime(0, t + 0.003, 0.004);
        pk = 0.55 * vel; env.gain.linearRampToValueAtTime(pk, t + 0.002); env.gain.setTargetAtTime(0.0001, t + 0.002, 0.75); fin = t + 4.5; relT = 0.4;
      } else {   // piano
        filtro(1200 + 4200 * vel); lp.frequency.setTargetAtTime(900 + 700 * vel, t + 0.01, 0.35);
        o('triangle', f, 0.55, 0, lp); o('sine', f * 2, 0.2, 3, lp); o('sine', f * 3, 0.06, -4, lp);
        pk = 0.5 * vel; env.gain.linearRampToValueAtTime(pk, t + 0.004); env.gain.setTargetAtTime(pk * 0.32, t + 0.004, 0.2); env.gain.setTargetAtTime(0.0001, t + 0.5, 1.3); fin = t + 5; relT = 0.25;
      }
      /* La suelta: al final de la duración (lo pulsado se apaga solo, pero también se corta al terminar si es staccato) */
      var tOff = t + Math.max(0.04, dur);
      if (!pulsado || art === 'staccato') {
        rel.gain.setValueAtTime(1, tOff); rel.gain.setTargetAtTime(0.0001, tOff, relT / 3);
        fin = Math.min(fin || Infinity, tOff + relT * 3 + 0.05);
      }
      if (!fin) fin = tOff + relT * 3 + 0.05;
      src.forEach(function (y) { try { y.stop(fin); } catch (er) {} });
      if (src[0]) src[0].onended = function () { try { env.disconnect(); rel.disconnect(); } catch (er) {} };
      vivas.push({ fin: fin, src: src, env: rel });
      if (vivas.length > 48) { var ahora = c.currentTime; vivas = vivas.filter(function (v) { return v.fin > ahora; }); while (vivas.length > 48) cortar(vivas.shift()); }
      return fin;
    }
    function cortar(v) { var t3 = c.currentTime; try { v.env.gain.cancelScheduledValues(t3); v.env.gain.setValueAtTime(v.env.gain.value, t3); v.env.gain.linearRampToValueAtTime(0, t3 + 0.02); } catch (er) {} v.src.forEach(function (y) { try { y.stop(t3 + 0.03); } catch (er) {} }); }
    function callarTodo() { vivas.forEach(cortar); vivas = []; }

    /* El clic de la cuenta de entrada y del pulso */
    function clic(t, fuerte, destino) {
      var g = c.createGain(), osc = c.createOscillator(); osc.type = 'sine'; osc.frequency.setValueAtTime(fuerte ? 2200 : 1500, t);
      g.gain.setValueAtTime(fuerte ? 0.3 : 0.18, t); g.gain.exponentialRampToValueAtTime(0.0002, t + 0.05);
      osc.connect(g); g.connect(destino || maestro); osc.start(t); osc.stop(t + 0.07);
    }
    return { maestro: maestro, bus: bus, nota: nota, clic: clic, callarTodo: callarTodo };
  }

  return { INFO: INFO, crear: crear };
});
