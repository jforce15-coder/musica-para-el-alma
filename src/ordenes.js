/* Órdenes de director (T3, sin IA por ahora): una frase en español → una lista de órdenes { capa, orden, valor } de una
   lista cerrada, validadas, que se aplican a las capas en la siguiente vuelta. Puro: sin Web Audio ni página, así se prueba
   con node (pruebas/director.test.js). */
(function (raiz, fabrica) {
  var m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m; else raiz.Ordenes = m;
})(this, function () {
  'use strict';

  /* La lista cerrada */
  var INSTRUMENTOS = ['piano', 'chelo', 'violin', 'trompeta', 'flauta', 'kalimba', 'bajo', 'organo', 'voz', 'grabacion'];
  var NOMBRE = { piano: 'Piano', chelo: 'Chelo', violin: 'Violín', trompeta: 'Trompeta', flauta: 'Flauta', kalimba: 'Kalimba',
    bajo: 'Bajo', organo: 'Órgano', voz: 'Voz', grabacion: 'Tu grabación' };
  var ARTICULACIONES = ['staccato', 'legato', 'pizzicato', 'normal'];
  var ORDENES = ['instrumento', 'articulacion', 'volumen', 'octava', 'reves', 'tempo', 'callar', 'solo'];

  /* Cómo se dice cada instrumento (sin tildes, en minúsculas) */
  var DICHOS = [
    ['grabacion', /\b(mi voz|mi grabacion|la grabacion|grabacion|como lo cante|como la cante|original|tal cual)\b/],
    ['chelo', /\b(violonchelos?|violoncelos?|chelos?|cellos?|celos?)\b/],
    ['violin', /\b(violin|violines|violas?)\b/],
    ['piano', /\b(pianos?|teclado)\b/],
    ['trompeta', /\b(trompetas?|metales)\b/],
    ['flauta', /\b(flautas?)\b/],
    ['kalimba', /\b(kalimbas?)\b/],
    ['bajo', /\b(contrabajos?|bajos?)\b/],
    ['organo', /\b(organos?)\b/],
    ['voz', /\b(voz|voces|coros?)\b/]
  ];
  var NUM = { un: 1, uno: 1, una: 1, primera: 1, primer: 1, dos: 2, segunda: 2, tres: 3, tercera: 3, cuatro: 4, cuarta: 4,
    cinco: 5, quinta: 5, seis: 6, sexta: 6, siete: 7, septima: 7, ocho: 8, octava: 8 };

  function normalizar(f) {
    return String(f || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  /* Dónde aparece cada instrumento en la frase: [{ inst, i, fin }] (sin el «bajo» de «más bajo») */
  function menciones(t) {
    var out = [];
    DICHOS.forEach(function (d) {
      var re = new RegExp(d[1].source, 'g'), m;
      while ((m = re.exec(t))) {
        if (d[0] === 'bajo' && /\b(mas|muy|un poco|bien)\s*$/.test(t.slice(0, m.index))) continue;
        if (d[0] === 'voz' && /\bmi\s*$/.test(t.slice(0, m.index))) continue;
        if (out.some(function (o) { return m.index < o.fin && m.index + m[0].length > o.i; })) continue;
        out.push({ inst: d[0], i: m.index, fin: m.index + m[0].length });
      }
    });
    return out.sort(function (a, b) { return a.i - b.i; });
  }

  /* La capa de la que se habla, sin contar instrumentos: «capa 2», «la primera capa», «todas», «esta» */
  function capaPorNumero(t) {
    var m = t.match(/\bcapa (\d{1,2}|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho)\b/) ||
      t.match(/\b(primera|segunda|tercera|cuarta|quinta|sexta|septima) capa\b/);
    if (m) { var n = /^\d+$/.test(m[1]) ? +m[1] : NUM[m[1]]; if (n >= 1 && n <= 99) return 'n:' + n; }
    if (/\bultima capa\b/.test(t)) return 'ultima';
    return null;
  }

  /* Interpreta una frase. contexto (opcional): nada; la capa se resuelve después con resolver(capa, estado).
     → { ordenes: [{ capa, orden, valor }], entendi: bool, texto } */
  function interpretar(frase) {
    var t = ' ' + normalizar(frase) + ' ', ordenes = [], capa = capaPorNumero(t) || 'actual', m;
    t = t.trim();
    var men = menciones(t), usados = {};
    function hay(re) { return re.test(t); }

    /* Callar, volver a sonar, solo, todas */
    var menos = t.match(/\btod[oa]s menos (?:el |la |los |las |a )?(\w+)/);
    if (menos) {
      var mm = men.filter(function (x) { return x.i >= menos.index; })[0];
      if (mm) { usados[mm.i] = 1; ordenes.push({ capa: 'inst:' + mm.inst, orden: 'callar', valor: true }); }
    }
    var callar = hay(/\b(calla|callen|callar|callate|callalo|callala|silencia|silencien|silencio|apaga|apagar|apagalo|mutea|mute|sin sonido|que no suene|deja de sonar)\b/);
    var volver = hay(/\b(que vuelva|que vuelvan|vuelve|vuelvan|regresa|que regrese|que suene otra vez|enciende|prende|activa|devuelve)\b/);
    var solo = hay(/\b(solo|solamente|unicamente|nada mas)\b/) && !hay(/\bsolo (un poco|tantito)\b/);
    var todas = hay(/\b(todos|todas|todo|todo el mundo|juntos|juntas)\b/);
    var objetivo = function () {
      var x = men.filter(function (o) { return !usados[o.i] && !esCambio(t, o); })[0] || men.filter(function (o) { return !usados[o.i]; })[0];
      if (x) { usados[x.i] = 1; return 'inst:' + x.inst; }
      return capa;
    };
    if (!menos) {
      if (callar) ordenes.push({ capa: todas && !men.length && capa === 'actual' ? 'todas' : objetivo(), orden: 'callar', valor: true });
      else if (solo && (men.length || capa !== 'actual' || hay(/\b(esta|esa|esta capa|esa capa)\b/))) ordenes.push({ capa: objetivo(), orden: 'solo', valor: true });
      else if (volver) ordenes.push({ capa: todas && !men.length ? 'todas' : objetivo(), orden: 'callar', valor: false });
      else if (todas && hay(/\b(que suenen|suenen|toquen|que toquen)\b|^(todos|todas)( juntos| juntas)?$/)) ordenes.push({ capa: 'todas', orden: 'solo', valor: false });
    }

    /* Volumen */
    if (hay(/\b(mas suave|mas suavecito|mas bajito|mas quedito|mas bajo|menos fuerte|menos volumen|baja el volumen|bajale|baja un poco|mas tranquilo|pianissimo|piano piano|mas delicado)\b/)) ordenes.push({ capa: capa, orden: 'volumen', valor: 'suave' });
    else if (hay(/\b(mas fuerte|mas alto|mas volumen|sube el volumen|subele|con fuerza|forte|fortissimo|mas duro|mas intenso)\b/)) ordenes.push({ capa: capa, orden: 'volumen', valor: 'fuerte' });

    /* Articulación */
    if (hay(/\b(staccato|stacato|estacato|estaccato|picado|picadito|cortito|cortitas|separado|separadas)\b/)) ordenes.push({ capa: capa, orden: 'articulacion', valor: 'staccato' });
    else if (hay(/\b(pizzicato|pizicato|pizzicatto|pizzicatto|pellizcado|pellizcando|punteado)\b/)) ordenes.push({ capa: capa, orden: 'articulacion', valor: 'pizzicato' });
    else if (hay(/\b(legato|ligado|ligadito|pegado|pegaditas|sostenido|largo y ligado)\b/)) ordenes.push({ capa: capa, orden: 'articulacion', valor: 'legato' });
    else if (hay(/\b(articulacion normal|sin staccato|sin pizzicato|sin legato|normalito)\b/)) ordenes.push({ capa: capa, orden: 'articulacion', valor: 'normal' });

    /* Octava */
    var cuantas = (m = t.match(/\b(una|un|uno|dos|1|2) octavas?\b/)) ? (NUM[m[1]] || +m[1]) : 1;
    if (hay(/\boctavas?\b/)) {
      if (hay(/\b(arriba|sube|subir|subela|subelo|mas aguda|mas agudo|mas alta|mas alto|encima)\b/)) ordenes.push({ capa: capa, orden: 'octava', valor: cuantas });
      else if (hay(/\b(abajo|baja|bajar|bajala|bajalo|mas grave|mas baja|debajo)\b/)) ordenes.push({ capa: capa, orden: 'octava', valor: -cuantas });
    } else if (hay(/\b(mas arriba|mas agudo|mas aguda|mas agudito)\b/)) ordenes.push({ capa: capa, orden: 'octava', valor: 1 });
    else if (hay(/\b(mas abajo|mas grave|mas gravecito)\b/)) ordenes.push({ capa: capa, orden: 'octava', valor: -1 });
    /* «más alto» es volumen en el habla, salvo con «octava» (arriba) */
    if (ordenes.some(function (o) { return o.orden === 'octava'; }) && hay(/\boctavas? mas alt[oa]\b/)) ordenes = ordenes.filter(function (o) { return o.orden !== 'volumen'; });

    /* Al revés */
    if (hay(/\b(al reves|alreves|invertid[oa]|hacia atras|para atras|patras|de atras (para|hacia) adelante|en reversa|reversa|retrogrado|de reversa)\b/)) ordenes.push({ capa: capa, orden: 'reves', valor: true });

    /* Tempo: la mitad o el doble */
    if (hay(/\b(mitad de rapido|mitad de rapida|la mitad|a la mitad|mitad de velocidad|mitad del tempo|mas lento|mas lenta|mas despacio|mas despacito)\b/)) ordenes.push({ capa: capa, orden: 'tempo', valor: 0.5 });
    else if (hay(/\b(doble de rapido|doble de rapida|el doble|al doble|doble de velocidad|mas rapido|mas rapida|mas rapidito)\b/)) ordenes.push({ capa: capa, orden: 'tempo', valor: 2 });

    /* Instrumentos: el que va después de «como», «a», «en»… es el cambio; el otro, la capa de la que se habla */
    var libres = men.filter(function (o) { return !usados[o.i]; });
    var hayOtra = ordenes.length > 0 || libres.some(function (o) { return esCambio(t, o); }), objetivoInst = null;
    var cambian = [];
    libres.forEach(function (o) {
      if (hayOtra && !esCambio(t, o) && esObjetivo(t, o) && !objetivoInst) { objetivoInst = o.inst; return; }
      cambian.push(o);
    });
    /* «cambia el bajo a chelo»: con dos instrumentos, el primero con artículo es la capa */
    if (!objetivoInst && cambian.length > 1 && esObjetivo(t, cambian[0])) objetivoInst = cambian.shift().inst;
    cambian.forEach(function (o) { ordenes.push({ capa: capa, orden: 'instrumento', valor: o.inst }); });
    if (objetivoInst) ordenes.forEach(function (o) { if (o.capa === capa) o.capa = 'inst:' + objetivoInst; });

    /* «que suene como chelo»: si el instrumento es la orden, la capa no puede ser ese mismo instrumento */
    ordenes.forEach(function (o) { if (o.orden === 'instrumento' && o.capa === 'inst:' + o.valor) o.capa = capa; });
    var vistas = {};
    ordenes = ordenes.filter(function (o) { var k = JSON.stringify(o); if (vistas[k]) return false; vistas[k] = 1; return validar(o).ok; });
    /* el instrumento va primero: «chelo pizzicato» pellizca el chelo, no la grabación */
    ordenes = ordenes.filter(function (o) { return o.orden === 'instrumento'; }).concat(ordenes.filter(function (o) { return o.orden !== 'instrumento'; }));
    return { ordenes: ordenes, entendi: ordenes.length > 0, texto: t };
  }
  function esObjetivo(t, o) { return /\b(el|la|los|las|al|del)\s+$/.test(t.slice(Math.max(0, o.i - 8), o.i)); }
  function esCambio(t, o) {
    var antes = t.slice(Math.max(0, o.i - 26), o.i);
    return /\b(como|a|en|por|sea|con|de|ahora|cambia|cambialo|cambiala|pasa|pasalo|pasala|ponle|pon|usa|toca|tocalo|tocala|que sea)\s+((un|una|el|la|los|las|unos|unas)\s+)?$/.test(antes) || /^(un|una)\s+$/.test(antes);
  }

  /* Valida una orden: exactamente { capa, orden, valor } y cada valor de su lista */
  function validar(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return { ok: false, error: 'no es un objeto' };
    var k = Object.keys(o).sort().join(',');
    if (k !== 'capa,orden,valor') return { ok: false, error: 'debe tener solo capa, orden y valor' };
    if (typeof o.capa !== 'string' || !/^(actual|todas|ultima|n:[1-9]\d?|inst:[a-z]+)$/.test(o.capa)) return { ok: false, error: 'capa no válida' };
    if (o.capa.indexOf('inst:') === 0 && INSTRUMENTOS.indexOf(o.capa.slice(5)) < 0) return { ok: false, error: 'instrumento de capa no válido' };
    var v = o.valor;
    switch (o.orden) {
      case 'instrumento': return INSTRUMENTOS.indexOf(v) >= 0 ? { ok: true } : { ok: false, error: 'instrumento no válido' };
      case 'articulacion': return ARTICULACIONES.indexOf(v) >= 0 ? { ok: true } : { ok: false, error: 'articulación no válida' };
      case 'volumen': return v === 'suave' || v === 'fuerte' ? { ok: true } : { ok: false, error: 'volumen no válido' };
      case 'octava': return v === 1 || v === -1 || v === 2 || v === -2 ? { ok: true } : { ok: false, error: 'octava no válida' };
      case 'reves': return v === true ? { ok: true } : { ok: false, error: 'reves solo vale true' };
      case 'tempo': return v === 0.5 || v === 2 ? { ok: true } : { ok: false, error: 'tempo no válido' };
      case 'callar': case 'solo': return typeof v === 'boolean' ? { ok: true } : { ok: false, error: o.orden + ' va con true o false' };
    }
    return { ok: false, error: 'orden fuera de la lista' };
  }

  /* De la capa de la orden a los ids de las capas del estado ({ capas: [{ id, inst }], actual }) */
  function resolver(capa, estado) {
    var cs = (estado && estado.capas) || [];
    if (capa === 'todas') return cs.map(function (c) { return c.id; });
    if (capa === 'ultima') return cs.length ? [cs[cs.length - 1].id] : [];
    if (capa.indexOf('n:') === 0) { var c = cs[+capa.slice(2) - 1]; return c ? [c.id] : []; }
    if (capa.indexOf('inst:') === 0) { var k = capa.slice(5); return cs.filter(function (x) { return x.inst === k; }).map(function (x) { return x.id; }); }
    var a = cs.filter(function (x) { return x.id === estado.actual; })[0] || cs[cs.length - 1];
    return a ? [a.id] : [];
  }

  /* ── Transformaciones de notas (en pulsos: t, d dentro de una capa de largo pulsos) ── */
  function copiarNotas(ns) { return (ns || []).map(function (n) { return { t: n.t, d: n.d, n: n.n, v: n.v }; }); }
  function redondo(x) { return Math.round(x * 1000) / 1000; }
  function revertir(ns, largo) {
    return copiarNotas(ns).map(function (n) { n.t = redondo(Math.max(0, largo - n.t - n.d)); return n; }).sort(function (a, b) { return a.t - b.t; });
  }
  var LARGO_MAX = 32, LARGO_MIN = 2;
  /* factor 0.5 = la mitad de rápido (todo dura el doble y la capa se alarga); 2 = el doble (la frase suena dos veces) */
  function cambiarTempo(ns, largo, factor) {
    if (factor === 0.5) {
      if (largo * 2 > LARGO_MAX) return null;
      return { largo: largo * 2, notas: copiarNotas(ns).map(function (n) { n.t = redondo(n.t * 2); n.d = redondo(n.d * 2); return n; }) };
    }
    if (factor === 2) {
      if (largo < LARGO_MIN) return null;
      var media = copiarNotas(ns).map(function (n) { n.t = redondo(n.t / 2); n.d = redondo(Math.max(0.125, n.d / 2)); return n; });
      var segunda = media.map(function (n) { return { t: redondo(n.t + largo / 2), d: n.d, n: n.n, v: n.v }; });
      return { largo: largo, notas: media.concat(segunda) };
    }
    return null;
  }

  /* Aplica una orden validada al estado { capas, actual } y devuelve el estado nuevo (no cambia el de entrada).
     Cada capa: { id, nombre, inst, vol, mudo, solo, art, oct, reves, largo, notas, ultima } */
  var VOL_MIN = 0.1, VOL_MAX = 1.6;
  function aplicar(estado, o) {
    var v = validar(o); if (!v.ok) return { estado: estado, ok: false, error: v.error };
    var ids = resolver(o.capa, estado);
    if (!ids.length) return { estado: estado, ok: false, error: o.capa.indexOf('inst:') === 0 ? 'No hay una capa de ' + NOMBRE[o.capa.slice(5)].toLowerCase() + '.' : 'Todavía no hay una capa para esa orden.' };
    var nuevo = { actual: estado.actual, capas: estado.capas.map(function (c) { var x = {}; for (var k in c) x[k] = c[k]; return x; }) };
    var avisos = [];
    if (o.orden === 'solo' && o.valor) nuevo.capas.forEach(function (c) { c.solo = ids.indexOf(c.id) >= 0; if (c.solo) c.mudo = false; });
    else if (o.orden === 'solo') nuevo.capas.forEach(function (c) { c.solo = false; if (ids.indexOf(c.id) >= 0) c.mudo = false; });
    nuevo.capas.forEach(function (c) {
      if (ids.indexOf(c.id) < 0) return;
      /* Lo que cambia las notas no se puede hacer sobre la grabación: pasa a la voz sintetizada, con las mismas notas */
      if (c.inst === 'grabacion' && (o.orden === 'octava' || o.orden === 'tempo' || o.orden === 'articulacion')) {
        if (!c.notas || !c.notas.length) { avisos.push('Esa capa no tiene notas para cambiar.'); return; }
        c.inst = 'voz'; avisos.push('La grabación pasó a voz sintetizada para poder cambiar sus notas.');
      }
      switch (o.orden) {
        case 'instrumento':
          if (o.valor === 'grabacion' && !c.tieneAudio) { avisos.push('Esa capa no tiene grabación.'); return; }
          c.inst = o.valor; if (o.valor === 'grabacion') { c.oct = 0; } break;
        case 'articulacion': c.art = o.valor; break;
        case 'volumen': c.vol = Math.max(VOL_MIN, Math.min(VOL_MAX, Math.round((c.vol || 1) * (o.valor === 'suave' ? 0.6 : 1.5) * 100) / 100)); break;
        case 'octava': c.oct = Math.max(-3, Math.min(3, (c.oct || 0) + o.valor)); break;
        case 'reves': c.reves = !c.reves; c.notas = revertir(c.notas, c.largo); break;   // la grabación se voltea al sonar (motor.js)
        case 'tempo':
          var r = cambiarTempo(c.notas, c.largo, o.valor);
          if (!r) { avisos.push('No puedo hacerla más lenta: la capa ya es muy larga.'); return; }
          c.notas = r.notas; c.largo = r.largo; break;
        case 'callar': c.mudo = o.valor; if (o.valor) c.solo = false; break;
        case 'solo': break;
      }
      c.ultima = describir(o);
    });
    return { estado: nuevo, ok: true, ids: ids, avisos: avisos };
  }

  /* La orden en palabras cortas, para la franja de la capa */
  function describir(o) {
    switch (o.orden) {
      case 'instrumento': return NOMBRE[o.valor];
      case 'articulacion': return o.valor === 'normal' ? 'Articulación normal' : o.valor.charAt(0).toUpperCase() + o.valor.slice(1);
      case 'volumen': return o.valor === 'suave' ? 'Más suave' : 'Más fuerte';
      case 'octava': return (Math.abs(o.valor) === 2 ? 'Dos octavas ' : 'Una octava ') + (o.valor > 0 ? 'arriba' : 'abajo');
      case 'reves': return 'Al revés';
      case 'tempo': return o.valor === 2 ? 'El doble de rápido' : 'La mitad de rápido';
      case 'callar': return o.valor ? 'Callada' : 'Suena otra vez';
      case 'solo': return o.valor ? 'Solo' : 'Todas suenan';
    }
    return '';
  }

  return { INSTRUMENTOS: INSTRUMENTOS, NOMBRE: NOMBRE, ARTICULACIONES: ARTICULACIONES, ORDENES: ORDENES,
    normalizar: normalizar, interpretar: interpretar, validar: validar, resolver: resolver, aplicar: aplicar, describir: describir,
    revertir: revertir, cambiarTempo: cambiarTempo };
});
