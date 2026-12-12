/* El motor del Modo Director: un reloj a tempo fijo, la cuenta de entrada, la grabación de 1, 2 o 4 compases (T1), el
   bucle sin salto (AudioBufferSourceNode con loop y fundido de 5 ms en las puntas), las capas que suenan con su
   instrumento (T2) y las órdenes que esperan a la siguiente vuelta (T3). Usa Ordenes, Notas y Sintes. */
(function (raiz) {
  'use strict';
  var Ordenes = raiz.Ordenes, Notas = raiz.Notas, Sintes = raiz.Sintes;
  var ADELANTE = 0.12, CADA = 25, FUNDIDO = 0.005, PASO = 0.25;
  function mod(a, b) { return ((a % b) + b) % b; }

  function crear(opc) {
    opc = opc || {};
    var avisar = opc.aviso || function () {}, cambio = opc.cambio || function () {};
    var M = {
      ctx: null, sint: null, bpm: 90, compases: 2, tonica: null, instNuevo: 'grabacion',
      estado: { capas: [], actual: null }, nodos: {}, audios: {}, pendientes: [], n: 0,
      on: false, t0: 0, cursor: 0, iv: 0, adelante: ADELANTE, rec: null, eventos: [], sim: 0, mic: null, vivo: null
    };

    /* ── Audio: se crea con el primer toque (Safari no deja antes) ── */
    function audio() {
      if (M.ctx) { if (M.ctx.state === 'suspended') { try { M.ctx.resume(); } catch (e) {} } return M.ctx; }
      var C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}   // suena con el iPhone en silencio
      try { M.ctx = new C(); } catch (e) { return null; }
      M.sint = Sintes.crear(M.ctx);
      try { var s = M.ctx.createBufferSource(); s.buffer = M.ctx.createBuffer(1, 1, 22050); s.connect(M.ctx.destination); s.start(0); } catch (e) {}   // iOS: desbloquea
      if (M.ctx.state === 'suspended') { try { M.ctx.resume(); } catch (e) {} }
      return M.ctx;
    }
    function spb() { return 60 / M.bpm; }
    function tDe(b) { return M.t0 + b * spb(); }
    function bDe(t) { return (t - M.t0) / spb(); }
    function ahora() { return M.ctx ? M.ctx.currentTime : 0; }
    function capa(id) { return M.estado.capas.filter(function (c) { return c.id === id; })[0]; }
    function haySolo() { return M.estado.capas.some(function (c) { return c.solo; }); }
    function suena(c) { return !c.mudo && (!haySolo() || c.solo); }
    function base() { return M.estado.capas[0]; }

    /* ── El reloj: un solo setInterval mientras suena, que programa ADELANTE segundos por delante ── */
    function arrancar(desdePulso) {
      if (M.on) return;
      M.on = true; M.cursor = desdePulso; M.t0 = ahora() + 0.12 - desdePulso * spb();
      M.estado.capas.forEach(function (c) { refrescar(c, tDe(Math.max(0, desdePulso))); });
      M.iv = setInterval(tic, CADA); tic(); cambio();
    }
    function parar() {
      if (!M.on) return;
      M.on = false; clearInterval(M.iv); M.iv = 0;
      if (M.rec) cancelarRec('Grabación cancelada.');
      Object.keys(M.nodos).forEach(function (id) { pararFuente(M.nodos[id], ahora()); });
      if (M.sint) M.sint.callarTodo();
      M.eventos = [];
      if (M.pendientes.length) aplicarAhora(M.pendientes.splice(0), ahora());
      cambio();
    }
    function tic() {
      if (!M.on) return;
      var hasta = bDe(ahora() + M.adelante), g = 0;
      while (M.cursor < hasta && g++ < 256) { programar(M.cursor); M.cursor += PASO; }
    }
    function esVuelta(b) {
      var c = base(); if (!c) return mod(b, 4) === 0;
      return b >= c.inicio && mod(b - c.inicio, c.largo) === 0;
    }
    function programar(b) {
      var t = tDe(b), R = M.rec, entero = Math.abs(b - Math.round(b)) < 1e-6;
      if (R && entero) {
        if (b >= R.inicio - 4 && b < R.inicio) M.sint.clic(t, b === R.inicio - 4);
        else if (b >= R.inicio && b < R.inicio + R.largo) M.sint.clic(t, mod(b - R.inicio, 4) === 0, R.pulsoBus);
      }
      if (R && b === R.inicio && R.fuente === 'sim') {
        var s = M.ctx.createBufferSource(); s.buffer = R.simBuf; s.connect(R.simBus); s.start(t); R.simNodo = s;
      }
      if (R && b === R.inicio + R.largo) {
        if (R.fuente === 'sim') terminarRec(t);
        else setTimeout(function () { if (M.rec === R) terminarRec(ahora() + 0.03); }, Math.max(0, (t - ahora() + 0.16) * 1000));
      }
      if (b >= 0 && esVuelta(b) && M.pendientes.length) aplicarAhora(M.pendientes.splice(0), t);
      M.estado.capas.forEach(function (c) { programarCapa(c, b, b + PASO); });
    }
    /* Las notas de una capa entre los pulsos b0 y b1 (las de la grabación no suenan: solo se ven en la escalera) */
    function programarCapa(c, b0, b1) {
      if (!c.tocar || !c.tocar.length) return;
      var oye = suena(c) && c.inst !== 'grabacion', nd = M.nodos[c.id];
      for (var b = Math.max(b0, c.inicio + c.largo), fin; b < b1 - 1e-6; b = fin) {
        fin = Math.min(b1, Math.floor(b / PASO + 1e-6) * PASO + PASO);
        var pos = mod(b - c.inicio, c.largo), w = fin - b;
        for (var i = 0; i < c.tocar.length; i++) {
          var x = c.tocar[i]; if (x.t < pos - 1e-6 || x.t >= pos + w - 1e-6) continue;
          var t = tDe(b + x.t - pos), d = x.d * spb();
          if (t < ahora()) continue;
          if (oye) M.sint.nota(c.inst, x.n, t, d, x.v, nd.bus, c.art);
          if (suena(c)) M.eventos.push({ t: t, fin: t + Math.max(d, 0.12), capa: c.id, n: x.n });
        }
      }
      if (M.eventos.length > 400) { var a = ahora() - 1; M.eventos = M.eventos.filter(function (e) { return e.fin > a; }); }
    }

    /* ── Los nodos de cada capa: su bus (volumen) y, si suena la grabación, su fuente en bucle ── */
    function nodos(c) {
      var nd = M.nodos[c.id];
      if (!nd) { nd = M.nodos[c.id] = { bus: M.sint.bus((Sintes.INFO[c.inst] || Sintes.INFO.piano).rev), fuente: null, reves: false }; nd.bus.gain.value = 0; }
      return nd;
    }
    function pararFuente(nd, t) { if (nd && nd.fuente) { try { nd.fuente.stop(Math.max(t, ahora())); } catch (e) {} nd.fuente = null; } }
    /* La grabación en bucle: sample a sample, con su fase en el compás (sin salto en la vuelta) */
    function iniciarFuente(c, nd, t) {
      var A = M.audios[c.id]; if (!A) return;
      var buf = c.reves ? (A.rev || (A.rev = voltear(A.audio))) : A.audio, s = M.ctx.createBufferSource();
      s.buffer = buf; s.loop = true; s.loopStart = 0; s.loopEnd = buf.duration;
      var fase = mod(bDe(t) - c.inicio, A.largo) * spb();
      s.connect(nd.bus); s.start(Math.max(t, ahora()), Math.min(buf.duration - 0.001, fase));
      nd.fuente = s; nd.reves = c.reves;
    }
    function refrescar(c, t) {
      if (!M.ctx) return;
      var nd = nodos(c);
      c.tocar = Notas.paraTocar(c);
      var g = suena(c) ? (c.vol == null ? 1 : c.vol) * 0.9 : 0;
      nd.bus.gain.cancelScheduledValues(t); nd.bus.gain.setTargetAtTime(g, Math.max(t, ahora()), 0.012);
      var quiere = c.inst === 'grabacion' && M.on;
      if (!quiere) pararFuente(nd, t);
      else if (!nd.fuente || nd.reves !== c.reves) { pararFuente(nd, t); iniciarFuente(c, nd, t); }
    }

    /* ── T1 · Grabar: cuenta de entrada de 4 y 1, 2 o 4 compases ── */
    function cantar(fuente) {
      if (!audio()) { avisar('Este navegador no tiene audio.'); return; }
      if (M.rec) { cancelarRec('Grabación cancelada.'); return; }
      var largo = M.compases * 4;
      var empezar = function () {
        var R = { estado: 'cuenta', fuente: fuente, largo: largo, inicio: 0, sr: M.ctx.sampleRate };
        R.muestras = new Float32Array(Math.round(largo * spb() * R.sr));
        R.pulsoBus = M.ctx.createGain(); R.pulsoBus.gain.value = fuente === 'mic' ? 0.25 : 0.5; R.pulsoBus.connect(M.sint.maestro);
        if (fuente === 'sim') {
          var k = M.sim++, x = Notas.frasePrueba(k, R.sr, M.bpm, largo);
          R.muestras.set(x.subarray(0, R.muestras.length)); R.simNombre = Notas.FRASES[k % Notas.FRASES.length].nombre;
          R.simBuf = M.ctx.createBuffer(1, x.length, R.sr); R.simBuf.getChannelData(0).set(x);
          R.simBus = M.ctx.createGain(); R.simBus.gain.value = 0.9; R.simBus.connect(M.sint.maestro);
        }
        if (!M.on) { R.inicio = 0; M.rec = R; arrancar(-4); }
        else { R.inicio = Math.ceil((bDe(ahora()) + 4.2) / 4) * 4; M.rec = R; }
        if (fuente === 'mic') escucharMic(R);
        avisar('Cuenta de 4 y ' + (fuente === 'sim' ? 'suena la frase tarareada' : 'canta') + ': ' + M.compases + (M.compases === 1 ? ' compás.' : ' compases.'));
        cambio();
      };
      if (fuente === 'mic') pedirMic().then(empezar, function () { avisar('El micrófono no está disponible aquí. Toca «Simular voz» para probar con una frase tarareada.'); });
      else empezar();
    }
    function cancelarRec(txt) {
      var R = M.rec; if (!R) return; M.rec = null;
      if (R.simNodo) { try { R.simNodo.stop(); } catch (e) {} }
      soltarMic(); avisar(txt); cambio();
    }
    function pedirMic() {
      return new Promise(function (ok, no) {
        if (M.mic && M.mic.src) return ok();
        var md = navigator.mediaDevices; if (!md || !md.getUserMedia) return no();
        try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) {}
        var listo = false, to = setTimeout(function () { if (!listo) { listo = true; no(); } }, 8000);
        md.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true } }).then(function (s) {
          if (listo) { s.getTracks().forEach(function (k) { k.stop(); }); return; }
          listo = true; clearTimeout(to); M.mic = { stream: s, src: M.ctx.createMediaStreamSource(s) }; ok();
        }, function () { if (!listo) { listo = true; clearTimeout(to); no(); } });
      });
    }
    function escucharMic(R) {
      var c = M.ctx, N = 1024, p = c.createScriptProcessor(N, 1, 1), z = c.createGain(); z.gain.value = 0;
      M.mic.src.connect(p); p.connect(z); z.connect(c.destination); M.mic.proc = p; M.mic.z = z;
      p.onaudioprocess = function (e) {
        if (M.rec !== R) return;
        var x = e.inputBuffer.getChannelData(0), t0 = e.playbackTime - 2 * N / R.sr - (c.baseLatency || 0), i0 = Math.round((t0 - tDe(R.inicio)) * R.sr);
        for (var i = 0; i < N; i++) { var k = i0 + i; if (k >= 0 && k < R.muestras.length) R.muestras[k] = x[i]; }
        R.llegado = Math.max(R.llegado || 0, i0 + N);
      };
    }
    function soltarMic() {
      if (M.mic && M.mic.proc) { try { M.mic.src.disconnect(M.mic.proc); M.mic.proc.disconnect(); M.mic.z.disconnect(); } catch (e) {} M.mic.proc.onaudioprocess = null; M.mic.proc = null; }
      if (M.mic && M.mic.stream) { M.mic.stream.getTracks().forEach(function (k) { k.stop(); }); M.mic = null; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {} }
    }
    function voltear(buf) {
      var r = M.ctx.createBuffer(1, buf.length, buf.sampleRate), a = buf.getChannelData(0), b = r.getChannelData(0), n = a.length;
      for (var i = 0; i < n; i++) b[i] = a[n - 1 - i];
      return r;
    }
    /* El bucle sin salto: el largo exacto del compás y 5 ms de fundido en cada punta */
    function conFundido(m, sr) {
      var f = Math.max(1, Math.round(FUNDIDO * sr)), n = m.length;
      for (var i = 0; i < f && i < n; i++) { var g = i / f; m[i] *= g; m[n - 1 - i] *= g; }
      return m;
    }
    function terminarRec(tBucle) {
      var R = M.rec; if (!R) return; M.rec = null; soltarMic();
      var pico = 0; for (var i = 0; i < R.muestras.length; i += 16) pico = Math.max(pico, Math.abs(R.muestras[i]));
      if (pico < 0.02) { avisar('No se oyó nada. Canta más cerca del micrófono, o toca «Simular voz».'); cambio(); return; }
      var m = conFundido(R.muestras, R.sr), buf = M.ctx.createBuffer(1, m.length, R.sr); buf.getChannelData(0).set(m);
      M.n++;
      var c = { id: 'c' + M.n, nombre: 'Capa ' + (M.estado.capas.length + 1), inst: 'grabacion', vol: 1, mudo: false, solo: false, art: 'normal', oct: 0,
        reves: false, largo: R.largo, inicio: R.inicio, notas: [], ultima: R.simNombre ? 'Simulada: ' + R.simNombre.toLowerCase() : 'Recién grabada', tieneAudio: true };
      M.audios[c.id] = { audio: buf, rev: null, largo: R.largo };
      M.estado.capas.push(c); M.estado.actual = c.id;
      refrescar(c, tBucle);   // la grabación queda en bucle desde ya
      cambio();
      setTimeout(function () { analizarCapa(c.id, m, R.sr); }, 0);
    }
    /* El tarareo a notas: puede tardar unas décimas, así que antes se programa más adelante (y nada se queda sin sonar) */
    function analizarCapa(id, m, sr) {
      var c = capa(id); if (!c) return;
      M.adelante = 1.5; tic();
      var r = Notas.analizar(m, sr, { bpm: M.bpm, pulsos: c.largo, escala: 'pentatonica', tonica: M.tonica });
      M.adelante = ADELANTE;
      c = capa(id); if (!c) return;
      if (M.tonica == null && r.notas.length) M.tonica = r.tonica;
      c.notas = r.notas;
      if (M.instNuevo !== 'grabacion' && r.notas.length) { c.inst = M.instNuevo; c.ultima = Ordenes.NOMBRE[c.inst]; }
      refrescar(c, ahora() + 0.03);
      programarCapa(c, bDe(ahora() + 0.03), M.cursor);
      avisar(r.notas.length ? 'En bucle. Oí ' + r.notas.length + ' notas en ' + Notas.nombre(M.tonica) + ' pentatónica. Dile cómo debe sonar.' : 'En bucle. No oí notas claras: la capa queda como grabación.');
      cambio();
    }

    /* ── T3 · Órdenes: se entienden ya y se aplican en la siguiente vuelta ── */
    function ordenar(frase) {
      var r = Ordenes.interpretar(frase);
      if (!String(frase || '').trim()) return r;
      if (!r.entendi) { avisar('No entendí «' + String(frase).trim().slice(0, 60) + '». Prueba «más suave», «staccato» o «que suene como chelo».'); return r; }
      if (!M.estado.capas.length) { avisar('Primero canta una frase: las órdenes son para las capas.'); return r; }
      var faltan = r.ordenes.filter(function (o) { return !Ordenes.resolver(o.capa, M.estado).length; });
      if (faltan.length) { avisar(Ordenes.aplicar(M.estado, faltan[0]).error); r.ordenes = r.ordenes.filter(function (o) { return faltan.indexOf(o) < 0; }); if (!r.ordenes.length) return r; }
      var txt = r.ordenes.map(Ordenes.describir).join(' · ');
      if (M.on) {
        r.ordenes.forEach(function (o) { M.pendientes.push(o); Ordenes.resolver(o.capa, M.estado).forEach(function (id) { var c = capa(id); if (c) c.espera = true; }); });
        avisar('Entendí: ' + txt + '. Suena en la siguiente vuelta.');
      } else { aplicarAhora(r.ordenes, ahora()); avisar('Entendí: ' + txt + '.'); }
      cambio();
      return r;
    }
    function aplicarAhora(ordenes, t) {
      var avisos = [];
      ordenes.forEach(function (o) {
        var r = Ordenes.aplicar(M.estado, o);
        if (r.ok) { M.estado = r.estado; avisos = avisos.concat(r.avisos || []); } else avisos.push(r.error);
      });
      M.estado.capas.forEach(function (c) { c.espera = false; refrescar(c, t); });
      if (avisos.length) setTimeout(function () { avisar(avisos.join(' ')); }, Math.max(0, (t - ahora()) * 1000));
      setTimeout(cambio, Math.max(0, (t - ahora()) * 1000));
    }

    /* ── Lo que se ve: el pulso, la cuenta, la zona de la escalera que sigue la voz ── */
    function mirar() {
      var t = ahora(), b = M.on ? bDe(t) : null, R = M.rec, out = { b: b, on: M.on, cuenta: 0, grabando: false, prog: 0, zonaVoz: -1, capas: {} };
      if (R && b != null) {
        if (b < R.inicio && b >= R.inicio - 4) out.cuenta = Math.ceil(R.inicio - b);
        else if (b >= R.inicio) { out.grabando = true; out.prog = Math.min(1, (b - R.inicio) / R.largo); R.estado = 'graba'; }
        if (out.grabando) {
          var idx = Math.floor((t - tDe(R.inicio)) * R.sr) - (R.fuente === 'mic' ? Math.round(0.12 * R.sr) : 0), f = vozEn(R.muestras, idx, R.sr);
          if (f) { out.vozMidi = Notas.aMidi(f); }
        } else if (R.fuente === 'mic' && R.estado === 'cuenta') out.esperando = true;
      }
      M.estado.capas.forEach(function (c) { if (b != null && b >= c.inicio) out.capas[c.id] = mod(b - c.inicio, c.largo) / c.largo; });
      var ev = null; for (var i = M.eventos.length - 1; i >= 0; i--) { var e = M.eventos[i]; if (e.capa === M.estado.actual && e.t <= t && e.fin > t) { ev = e; break; } }
      if (ev) out.notaCapa = ev.n;
      return out;
    }
    var VEN = null;
    function vozEn(m, idx, sr) {
      var dec = sr >= 32000 ? 2 : 1, W = 1024, need = W * dec; if (idx < need || idx > m.length) return null;
      if (!VEN) VEN = new Float32Array(W);
      var e = 0; for (var i = 0; i < W; i++) { var s = 0; for (var k = 0; k < dec; k++) s += m[idx - need + i * dec + k]; VEN[i] = s / dec; if (i >= W / 2) e += VEN[i] * VEN[i]; }
      if (Math.sqrt(e / (W / 2)) < 0.01) return null;
      var r = Notas.yin(VEN, sr / dec, 70, 1100); return r && r.clar > 0.6 ? r.f : null;
    }

    /* ── La escalera: tocar una zona suena con el instrumento de la capa elegida ── */
    function escalera() { return Notas.escalera(M.tonica == null ? 0 : M.tonica, 7, 60); }
    function tocarZona(i) {
      if (!audio()) return;
      var c = capa(M.estado.actual), inst = c ? (c.inst === 'grabacion' ? 'voz' : c.inst) : (M.instNuevo === 'grabacion' ? 'piano' : M.instNuevo);
      var n = escalera()[i]; if (n == null) return;
      n += Math.round(((Notas.CENTRO[inst] || 64) - 66) / 12) * 12;
      if (!M.vivo) M.vivo = M.sint.bus(0.2);
      M.sint.nota(inst, n, ahora() + 0.005, 0.45, 0.85, M.vivo, c ? c.art : 'normal');
    }

    function elegir(id) { if (capa(id)) { M.estado.actual = id; cambio(); } }
    function borrar(id) {
      var c = capa(id); if (!c) return;
      pararFuente(M.nodos[id], ahora());
      if (M.nodos[id]) { try { M.nodos[id].bus.disconnect(); } catch (e) {} }
      delete M.nodos[id]; delete M.audios[id];
      M.estado.capas = M.estado.capas.filter(function (x) { return x.id !== id; });
      M.estado.capas.forEach(function (x, i) { x.nombre = 'Capa ' + (i + 1); });
      if (M.estado.actual === id) M.estado.actual = M.estado.capas.length ? M.estado.capas[M.estado.capas.length - 1].id : null;
      if (!M.estado.capas.length) { M.tonica = null; parar(); }
      cambio();
    }
    function ponerBpm(v) { if (M.estado.capas.length || M.rec) return false; M.bpm = v; cambio(); return true; }
    function ponerCompases(n) { if ([1, 2, 4].indexOf(n) < 0) return; M.compases = n; cambio(); }
    function ponerInst(k) { if (Ordenes.INSTRUMENTOS.indexOf(k) >= 0) { M.instNuevo = k; cambio(); } }
    function seguir() { if (!audio()) return; if (M.on) parar(); else if (M.estado.capas.length) arrancar(0); }

    return { M: M, audio: audio, cantar: cantar, ordenar: ordenar, parar: parar, seguir: seguir, mirar: mirar, escalera: escalera,
      tocarZona: tocarZona, elegir: elegir, borrar: borrar, ponerBpm: ponerBpm, ponerCompases: ponerCompases, ponerInst: ponerInst };
  }

  raiz.Motor = { crear: crear };
})(this);
