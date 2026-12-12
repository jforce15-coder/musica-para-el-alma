/* La pantalla del Modo Director: las franjas de las capas, la escalera, Canta y Simular voz, la orden escrita o dicha y
   el dock (Director · Capas · Ayuda). Un solo bucle de animación, y solo mientras algo se mueve. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var each = function (sel, f) { Array.prototype.forEach.call(typeof sel === 'string' ? document.querySelectorAll(sel) : sel, f); };
  var Ordenes = window.Ordenes, Notas = window.Notas, Sintes = window.Sintes;
  var motor = window.Motor.crear({ aviso: aviso, cambio: pintar });
  var M = motor.M, raf = 0, toque = { zona: -1, hasta: 0 }, ancho = {};
  window.director = motor;   // para revisar desde la consola

  function col(inst) { return (Sintes.INFO[inst] || Sintes.INFO.piano).col; }
  function aviso(t) { $('aviso').textContent = t; }

  /* ── Pintar (solo cuando algo cambia; lo que se mueve va en cuadro()) ── */
  function pintar() {
    $('tempo').textContent = M.bpm + ' pulsos · ' + M.compases + (M.compases === 1 ? ' compás' : ' compases') + (M.tonica != null ? ' · ' + Notas.nombre(M.tonica) : '');
    pintarCapas(); pintarEscalera(); pintarDock();
    var rec = M.rec, canta = $('canta');
    canta.classList.toggle('graba', !!rec);
    $('canta-txt').textContent = rec ? 'Cancelar' : 'Canta';
    canta.setAttribute('aria-label', rec ? 'Cancelar la grabación' : 'Canta: graba una frase con el micrófono');
    var sg = $('seguir'); sg.disabled = !M.estado.capas.length;
    sg.querySelector('span').textContent = M.on ? 'Parar' : 'Seguir';
    sg.querySelector('svg').innerHTML = M.on ? '<rect x="5" y="5" width="10" height="10" rx="2" fill="currentColor"/>' : '<path d="M6 4v12l10-6z" fill="currentColor"/>';
    arrancarCuadro();
  }
  function rollo(c) {
    var ns = c.notas || []; if (!ns.length) return '';
    var lo = Infinity, hi = -Infinity; ns.forEach(function (x) { lo = Math.min(lo, x.n); hi = Math.max(hi, x.n); });
    var rango = Math.max(6, hi - lo + 1), L = c.largo;
    return '<svg class="rollo" viewBox="0 0 ' + L * 10 + ' ' + rango + '" preserveAspectRatio="none" aria-hidden="true">' + ns.map(function (x) {
      return '<rect x="' + (x.t * 10).toFixed(1) + '" y="' + (hi - x.n + (rango - (hi - lo + 1)) / 2).toFixed(2) + '" width="' + Math.max(1, x.d * 10 - 1).toFixed(1) + '" height="1" rx=".4"/>';
    }).join('') + '</svg>';
  }
  function detalle(c) {
    var p = [];
    if (c.art && c.art !== 'normal') p.push(c.art);
    if (c.oct) p.push('octava ' + (c.oct > 0 ? '+' : '') + c.oct);
    if (c.vol != null && Math.abs(c.vol - 1) > 0.01) p.push('vol ' + Math.round(c.vol * 100) + '%');
    if (c.reves) p.push('al revés');
    p.push((c.largo / 4) + (c.largo === 4 ? ' compás' : ' compases'));
    return p.join(' · ');
  }
  var ICO = {
    mudo: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6h3l4-3v10l-4-3H2z" fill="currentColor"/><path d="M11 6l4 4M15 6l-4 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    son: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6h3l4-3v10l-4-3H2z" fill="currentColor"/><path d="M11 5.5c1 1.4 1 3.6 0 5" stroke="currentColor" fill="none" stroke-width="1.4" stroke-linecap="round"/></svg>'
  };
  function pintarCapas() {
    var ol = $('capas'), cs = M.estado.capas;
    if (!cs.length) { ol.innerHTML = '<li class="vacio">Aquí aparecen las capas: cada frase que cantas queda en bucle como una franja de color.</li>'; return; }
    var haySolo = cs.some(function (c) { return c.solo; });
    ol.innerHTML = cs.map(function (c, i) {
      var calla = c.mudo || (haySolo && !c.solo);
      return '<li class="capa' + (c.id === M.estado.actual ? ' sel' : '') + (calla ? ' calla' : '') + '" data-id="' + c.id + '" style="--c:' + col(c.inst) + '">' +
        '<span class="tira"></span>' +
        '<button type="button" class="tocar" data-elegir="' + c.id + '" aria-label="Elegir la capa ' + (i + 1) + '">' +
        '<b>' + (i + 1) + ' · ' + Ordenes.NOMBRE[c.inst] + '</b>' +
        '<small>' + (c.espera ? '<em>Siguiente vuelta…</em> ' : '') + 'Última: ' + esc(c.ultima || '—') + ' · ' + detalle(c) + '</small>' +
        '<span class="pista">' + rollo(c) + '<span class="cabezal" data-cab="' + c.id + '"></span></span></button>' +
        '<span class="btns"><button type="button" class="mini" data-frase="' + (c.mudo ? 'que vuelva la capa ' : 'calla la capa ') + (i + 1) + '" aria-pressed="' + c.mudo + '" aria-label="' + (c.mudo ? 'Que vuelva' : 'Callar') + ' la capa ' + (i + 1) + '">' + (c.mudo ? ICO.mudo : ICO.son) + '</button>' +
        '<button type="button" class="mini" data-frase="' + (c.solo ? 'que suenen todas' : 'solo la capa ' + (i + 1)) + '" aria-pressed="' + c.solo + '" aria-label="Solo la capa ' + (i + 1) + '">S</button></span></li>';
    }).join('');
    ancho = {};
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (x) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]; }); }
  var ZCOL = ['#E9826A', '#C9A24A', '#7C9A82', '#5FA3A0', '#6F7FB0', '#9C7BB8', '#B5624E', '#D08C5B'];
  var escHecha = '';
  function pintarEscalera() {
    var esc2 = motor.escalera(), k = esc2.join(',');
    if (k === escHecha) return; escHecha = k;
    $('escalera').innerHTML = esc2.map(function (n, i) {
      return '<button type="button" class="zona" data-zona="' + i + '" style="--z:' + ZCOL[i % ZCOL.length] + '" aria-label="Nota ' + Notas.nombre(n) + '">' + Notas.nombre(n) + '</button>';
    }).join('');
  }
  function pintarDock() {
    each('[data-compases]', function (b) { b.setAttribute('aria-pressed', String(+b.dataset.compases === M.compases)); });
    var fijo = M.estado.capas.length > 0 || !!M.rec;
    each('[data-bpm]', function (b) { b.setAttribute('aria-pressed', String(+b.dataset.bpm === M.bpm)); b.disabled = fijo && +b.dataset.bpm !== M.bpm; });
    var insts = $('insts');
    if (!insts.children.length) insts.innerHTML = Ordenes.INSTRUMENTOS.map(function (k) { return '<button type="button" class="op" data-inst="' + k + '" aria-pressed="false">' + Ordenes.NOMBRE[k] + '</button>'; }).join('');
    each('[data-inst]', function (b) { b.setAttribute('aria-pressed', String(b.dataset.inst === M.instNuevo)); });
    var el = $('elegir'), cs = M.estado.capas;
    el.innerHTML = cs.length ? cs.map(function (c, i) { return '<button type="button" class="op" data-elegir="' + c.id + '" aria-pressed="' + (c.id === M.estado.actual) + '">' + (i + 1) + ' · ' + Ordenes.NOMBRE[c.inst] + '</button>'; }).join('') : '<button type="button" class="op" disabled>Sin capas</button>';
  }

  /* ── Lo que se mueve: un solo requestAnimationFrame, vivo solo mientras suena, cuenta o graba ── */
  function arrancarCuadro() { if (!raf) raf = requestAnimationFrame(cuadro); }
  var ultimoPulso = -1, ultimaZona = '';
  function cuadro() {
    raf = 0;
    var v = motor.mirar(), t = performance.now();
    var cu = $('cuenta');
    if (v.cuenta > 0) { cu.textContent = v.cuenta; cu.classList.add('ver'); } else cu.classList.remove('ver');
    $('aro').style.setProperty('--p', v.prog.toFixed(3));
    var p = v.b == null || v.b < 0 ? -1 : Math.floor(v.b) % 4;
    if (p !== ultimoPulso) { ultimoPulso = p; each('#pulsos i', function (x, i) { x.classList.toggle('on', i === p); }); }
    each('[data-cab]', function (el) {
      var id = el.dataset.cab, f = v.capas[id];
      if (f == null) { el.style.opacity = '0'; return; }
      if (!ancho[id]) ancho[id] = el.parentNode.clientWidth - 2;
      el.style.opacity = ''; el.style.transform = 'translateX(' + (f * ancho[id]).toFixed(1) + 'px)';
    });
    var esc2 = motor.escalera(), zv = v.vozMidi != null ? Notas.zona(v.vozMidi, esc2) : -1, zc = v.notaCapa != null ? Notas.zona(v.notaCapa, esc2) : -1;
    var zt = t < toque.hasta ? toque.zona : -1, clave = zv + '|' + zc + '|' + zt;
    if (clave !== ultimaZona) {
      ultimaZona = clave;
      each('.zona', function (z, i) { z.classList.toggle('voz', i === zv); z.classList.toggle('capa-n', i === zc && zv < 0); z.classList.toggle('toca', i === zt); });
    }
    if (v.on || M.rec || t < toque.hasta) raf = requestAnimationFrame(cuadro);
    else { ultimoPulso = -1; each('#pulsos i', function (x) { x.classList.remove('on'); }); each('[data-cab]', function (el) { el.style.opacity = '0'; }); }
  }

  /* ── Lo que se toca ── */
  function dirigir(frase) {
    frase = String(frase || '').trim(); if (!frase) return;
    motor.audio(); motor.ordenar(frase);
  }
  function accion(a) {
    if (a === 'canta') motor.cantar('mic');
    else if (a === 'simular') motor.cantar('sim');
    else if (a === 'seguir') motor.seguir();
    else if (a === 'borrar') { if (M.estado.actual) motor.borrar(M.estado.actual); }
    else if (a === 'ayuda') abrirAyuda();
    else if (a === 'lista') aviso('Entiendo: instrumento (piano, chelo, violín, trompeta, flauta, kalimba, bajo, órgano, voz), staccato, legato, pizzicato, más suave o fuerte, octava arriba o abajo, al revés, la mitad o el doble de rápido, calla o solo.');
  }
  $('canta').addEventListener('click', function () { accion('canta'); });
  $('simular').addEventListener('click', function () { accion('simular'); });
  $('seguir').addEventListener('click', function () { accion('seguir'); });
  $('orden').addEventListener('submit', function (e) { e.preventDefault(); var f = $('frase'); dirigir(f.value); f.value = ''; f.blur(); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.acc) accion(b.dataset.acc);
    else if (b.dataset.frase) dirigir(b.dataset.frase);
    else if (b.dataset.elegir) motor.elegir(b.dataset.elegir);
    else if (b.dataset.compases) motor.ponerCompases(+b.dataset.compases);
    else if (b.dataset.bpm) { if (!motor.ponerBpm(+b.dataset.bpm)) aviso('El tempo queda fijo mientras haya capas.'); }
    else if (b.dataset.inst) { motor.ponerInst(b.dataset.inst); aviso('La próxima capa nace como ' + Ordenes.NOMBRE[b.dataset.inst].toLowerCase() + '.'); }
  });
  each('.tabs [role=tab]', function (t) {
    t.addEventListener('click', function () {
      each('.tabs [role=tab]', function (x) { x.setAttribute('aria-selected', String(x === t)); var p = $(x.dataset.tab); if (p) p.classList.toggle('on', x === t); });
    });
  });

  /* La escalera: tocar o deslizar el dedo; cada zona nueva suena */
  var esc3 = $('escalera'), dedo = null;
  function zonaEn(x, y) { var el = document.elementFromPoint(x, y); el = el && el.closest && el.closest('.zona'); return el ? +el.dataset.zona : -1; }
  function sonarZona(i) { if (i < 0) return; motor.tocarZona(i); toque.zona = i; toque.hasta = performance.now() + 260; arrancarCuadro(); }
  esc3.addEventListener('pointerdown', function (e) { e.preventDefault(); dedo = e.pointerId; var i = zonaEn(e.clientX, e.clientY); toque.ult = i; sonarZona(i); });
  esc3.addEventListener('pointermove', function (e) { if (dedo !== e.pointerId) return; var i = zonaEn(e.clientX, e.clientY); if (i >= 0 && i !== toque.ult) { toque.ult = i; sonarZona(i); } });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (k) { esc3.addEventListener(k, function (e) { if (dedo === e.pointerId) dedo = null; }); });

  /* La orden dicha: el reconocimiento de voz del navegador, si existe (si no, solo escrita) */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, oyendo = null;
  if (SR) {
    $('dilo').hidden = false;
    $('dilo').addEventListener('click', function () {
      if (oyendo) { try { oyendo.stop(); } catch (e) {} return; }
      var r; try { r = new SR(); } catch (e) { aviso('El reconocimiento de voz no está disponible aquí: escribe la orden.'); return; }
      r.lang = 'es-ES'; r.interimResults = false; r.maxAlternatives = 3; r.continuous = false;
      r.onresult = function (ev) {
        var alts = ev.results[0], elegida = alts[0].transcript;
        for (var i = 0; i < alts.length; i++) if (Ordenes.interpretar(alts[i].transcript).entendi) { elegida = alts[i].transcript; break; }
        $('frase').value = elegida; dirigir(elegida); setTimeout(function () { $('frase').value = ''; }, 1600);
      };
      r.onerror = function (ev) { aviso(ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'Aquí no puedo oír la orden (el micrófono está bloqueado). Escríbela.' : 'No te entendí bien. Dila otra vez o escríbela.'); };
      r.onend = function () { oyendo = null; $('dilo').classList.remove('oye'); };
      try { r.start(); oyendo = r; $('dilo').classList.add('oye'); aviso('Te escucho: di la orden.'); } catch (e) { aviso('No pude empezar a oír: escribe la orden.'); }
    });
  } else $('frase').placeholder = 'Escribe la orden: «más suave», «staccato»…';

  var dlg = $('ayuda');
  function abrirAyuda() { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
  $('ayuda-abrir').addEventListener('click', abrirAyuda);
  $('ayuda-cerrar').addEventListener('click', function () { try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); } });
  window.addEventListener('resize', function () { ancho = {}; });
  pintar();
})();
