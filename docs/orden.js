'use strict';
/* Todo en su lugar: funciones por sección, barra de accesos que aprende y pantallas hermanas unidas. Va después de portada.js y antes de app.js.
   MAP: [sección, icono, funciones, pestaña]; cada función: [nombre, acción, valor, qué hace, grupo]. Usos por equipo en localStorage "uses". */
Object.assign(ICON, {
  box: '<path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8"/>', pin: '<path d="M12 21c4-5 6.5-8 6.5-11a6.5 6.5 0 10-13 0c0 3 2.5 6 6.5 11z"/><circle cx="12" cy="10" r="2.3"/>', tag: '<path d="M4 4h16v10H4zM8 14v6h8v-6M8 8h8"/>', send: '<path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6"/>', price: '<circle cx="12" cy="12" r="8"/><path d="M14.8 9c-.6-1-1.600-1.500-2.800-1.500-1.500 0-2.800.8-2.800 2.200 0 3 5.700 1.500 5.700 4.400 0 1.500-1.300 2.300-2.900 2.300-1.300 0-2.400-.5-3-1.600M12 6v12"/>', two: '<circle cx="8.500" cy="8" r="3"/><circle cx="16" cy="9" r="2.500"/><path d="M3 19c0-3.500 2.500-5.500 5.500-5.500S14 15.500 14 19M15 14c3 0 5.500 1.500 5.500 4.500"/>', up: '<path d="M4 17l5-5 4 3 7-8M15 7h5v5"/>', turn: '<path d="M19 9A7.500 7.500 0 005.500 8M5 4v4h4M5 15a7.500 7.500 0 0013.500 1M19 20v-4h-4"/>', cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>', note: '<path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h3"/>', vs: '<path d="M8 4v16M16 4v16M4 8l4-4 4 4M12 16l4 4 4-4"/>', ask: '<circle cx="12" cy="12" r="8.500"/><path d="M9.500 9.500a2.500 2.500 0 113.500 2.300c-.7.300-1 .8-1 1.700M12 16.500v.1"/>', more: '<rect x="4" y="4" width="6.500" height="6.500" rx="1.500"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.500"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.500"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1.500"/>',
});
const MAP = [
  ['Cartas', 'cards', [
    ['Mis cartas', 'cards:cards', '', 'Todo lo que tienes y cuánto vale', 'Ver'], ['Carpetas y cajas', 'cards:bind', '', 'Tus carpetas por página y tus cajas de challa', 'Ver'], ['Cartas que busco', 'cards:wish', '', 'Lo que quieres conseguir y a qué precio', 'Ver'], ['Cartas graduadas', 'slabs', '', 'Las que tienen nota de PSA, CGC u otra', 'Ver'], ['Cartas prestadas', 'loans', '', 'Qué prestaste y a quién', 'Ver'],
    ['Guardar mis cartas', 'store', '', 'Te digo dónde va cada carta', 'Ordenar'], ['¿Dónde está?', 'donde', '', 'Encuentra una carta en tus carpetas y cajas', 'Ordenar'], ['Leer etiqueta', 'lector', '', 'Escanea el QR de una caja o carpeta', 'Ordenar'], ['Imprimir etiquetas', 'labels', '', 'Etiquetas con QR para tus cajas', 'Ordenar'],
    ['Avance por expansión', 'cards:sets', '', 'Cuánto te falta de cada expansión', 'Completar'], ['Pokédex', 'dex', '', 'Qué Pokémon ya tienes', 'Completar'], ['Colecciones por tema', 'themes', '', 'Todas las de un Pokémon o una rareza', 'Completar'],
    ['Mi vitrina', 'cards:vit', '', 'Tus favoritas, ordenadas a tu gusto', 'Lucir y compartir'], ['Vitrina 3D', 'show3', 'mine', 'Tus mejores cartas en movimiento', 'Lucir y compartir'], ['Pokémon favorito', 'fav', '', 'Cambia los colores de la app', 'Lucir y compartir'], ['Compartir mis cartas', 'share', '', 'Un enlace para tus amigos, con o sin precios', 'Lucir y compartir'],
    ['Pegar una lista', 'paste', '', 'Agrega muchas cartas de una vez', 'Listas y precios'], ['Inventario en PDF', 'inv', '', 'Todo lo que tienes, para guardar o imprimir', 'Listas y precios'], ['Precios raros', 'odds', '', 'Precios que parecen equivocados', 'Listas y precios']], 'cards'],
  ['Ventas', 'trade', [
    ['Mi lista en venta', 'movs:offer', '', 'Lo que ofreces y a qué precio', 'Vender'], ['Precios de venta al día', 'rep', '', 'Ajusta los precios que quedaron viejos', 'Vender'], ['Amigos', 'pals', '', 'Ve sus cartas, pide prestado y cambia', 'Vender'],
    ['Historial', 'movs:hist', '', 'Ventas, compras y cambios', 'Tu plata'], ['Mi ganancia', 'movs:gain', '', 'Cuánto ganaste con cada carta', 'Tu plata'], ['Presupuesto mensual', 'bud', '', 'Un límite para lo que gastas', 'Tu plata'], ['Sobres abiertos', 'movs:packs', '', 'Qué te salió y si valió la pena', 'Tu plata']], 'movs'],
  ['Mazos', 'deck', [
    ['Mis mazos', 'decks:mine', '', 'Tus listas y lo que les falta', 'Ver'], ['Mazos para ti', 'decks:para', '', 'Cuál armar con las cartas que tienes', 'Ver'], ['Recomendados de torneos', 'decks:meta', '', 'Los 30 más fuertes, con su lista', 'Ver'],
    ['Mejorar un mazo', 'betterlist', '', 'Qué cambiar según las listas que ganan', 'Preparar'], ['Armar varios a la vez', 'jun', '', 'Qué cartas se pelean y cuánto falta', 'Preparar'], ['Rotación', 'rot', '', 'Qué cartas dejarían de ser legales', 'Preparar']], 'decks'],
  ['Jugar', 'cup', [
    ['Partidas', 'games:log', '', 'Marca si ganaste o perdiste', 'Anotar'], ['Modo partida', 'duel', '', 'Reloj, premios, moneda y dado', 'Anotar'], ['Anotar hablando', 'voz', '', 'Cuenta la partida y yo la anoto', 'Anotar'], ['Traer de TCG Live', 'live', '', 'Pega el registro y repasa la partida', 'Anotar'],
    ['¿Qué mazo llevo hoy?', 'hoy', '', 'El que más te conviene en esa tienda', 'Prepararme'], ['Planes contra cada mazo', 'vslist', '', 'Tus apuntes para cada rival', 'Prepararme'], ['Comparar dos mazos', 'abs', '', 'Prueba dos y mira cuál rinde más', 'Prepararme'], ['Por qué pierdo', 'whylist', '', 'Lo que más se repite en tus derrotas', 'Prepararme'], ['Entrenar con mi mazo', 'trainlist', '', 'Practica manos y jugadas', 'Prepararme'],
    ['Día de torneo', 'dia', '', 'Qué llevar, tus rondas y tus rivales', 'Torneos'], ['Avisos', 'avisos', '', 'Entérate aunque la app esté cerrada', 'Torneos'], ['Liga de amigos', 'lam', '', 'Tabla, rachas y duelos con tus amigos', 'Torneos'], ['Torneos', 'games:tour', '', 'Los que jugaste y cómo te fue', 'Torneos'], ['Calendario', 'games:cal', '', 'Los próximos torneos grandes', 'Torneos'], ['Ligas cerca', 'games:lig', '', 'Tiendas de Viña y Concón en el mapa', 'Torneos'], ['Mi semana de ligas', 'week', '', 'A cuáles te conviene ir', 'Torneos'], ['Camino al Regional', 'road', '', 'Tu plan semana a semana', 'Torneos'], ['Puntos de campeonato', 'cp', '', 'Cuántos llevas y cuántos faltan', 'Torneos'],
    ['Estadísticas', 'games:stats', '', 'Tu rendimiento por mazo y rival', 'Cómo voy'], ['Metas y medallas', 'quests', '', 'Tus metas en marcha', 'Cómo voy'], ['Tu año Pokémon', 'year', '', 'El resumen de tu año', 'Cómo voy']], 'games']];
const fnKey = (a, v) => a.includes(':') ? 'go:' + a : v ? `${a}:${v}` : a;

/* ---------- lo que más usas, en este equipo ---------- */
let useMemo = null; const uses = () => { if (!useMemo) try { useMemo = JSON.parse(ls.get('uses')) || {}; } catch { useMemo = {}; } return useMemo; };
function useHit(d) { // los usos antiguos pesan cada vez menos
  if (guest || !d.a) return; const k = d.v ? `${d.a}:${d.v}` : d.a; if (!qBy(k)) return; const u = uses(); for (const x in u) if ((u[x] *= .98) < .2) delete u[x]; u[k] = (u[k] || 0) + 1; ls.set('uses', JSON.stringify(u));
}
const used = (k, n = 2.5) => (uses()[k] || 0) >= n, byUse = l => l.sort((a, b) => (uses()[b] || 0) - (uses()[a] || 0));
const fnBtn = (k, cls = '') => `<button ${qAttr(k)}${cls}>${ic(qBy(k)[2])}<span>${esc(FSHORT[k] || qName(k))}</span></button>`;
const FSHORT = { store: 'Guardar', donde: '¿Dónde está?', share: 'Compartir', rep: 'Precios al día', pals: 'Amigos', bud: 'Presupuesto', betterlist: 'Mejorar', jun: 'Armar varios', hoy: '¿Cuál llevo?', vslist: 'Mis planes', dia: 'Día de torneo', labels: 'Etiquetas', themes: 'Por tema', slabs: 'Graduadas', loans: 'Prestadas', inv: 'PDF', fav: 'Favorito', odds: 'Precios raros', abs: 'Comparar', whylist: 'Por qué pierdo', week: 'Mi semana', road: 'Al Regional', cp: 'Puntos', quests: 'Metas', year: 'Mi año', 'go:games:stats': 'Cómo voy', 'go:decks:meta': 'Mazos top', 'go:decks:para': 'Para ti', 'go:cards:bind': 'Carpetas', 'go:cards:sets': 'Avance', 'go:cards:wish': 'Busco', 'go:cards:vit': 'Vitrina', 'go:movs:offer': 'En venta', 'go:movs:gain': 'Ganancia', 'go:movs:packs': 'Sobres', trainlist: 'Entrenar', 'mov:buy': 'Comprar' };
const SBASE = { cards: ['store', 'donde', 'share'], movs: ['rep', 'pals', 'bud'], decks: ['betterlist', 'jun', 'rot'], games: ['hoy', 'vslist', 'dia'] }, SHERE = new Set(['voz', 'live', 'duel']); // SHERE: ya tienen botón en esa pantalla
function secBar(t) { // tres accesos de la sección: los que más usas o, mientras no se sepa, los de siempre
  const all_ = MAP.find(x => x[3] === t)[2].filter(x => !x[1].includes(':') && !SHERE.has(x[1])).map(x => fnKey(x[1], x[2])), top = byUse(all_.filter(k => used(k))).slice(0, 3), l = [...top, ...SBASE[t].filter(k => !top.includes(k))].slice(0, 3);
  return `<div class="sbr" role="group" aria-label="Accesos">${all_.filter(k => l.includes(k)).map(k => fnBtn(k)).join('')}<button data-a="hmap" data-v="${t}">${ic('more')}<span>Más</span></button></div>`;
}
function oftenHtml() { // en Inicio: lo que usas seguido y no está entre tus botones
  const L = new Set(qList()), l = byUse(Object.keys(uses()).filter(k => used(k) && !L.has(k) && qBy(k))).slice(0, 4);
  return l.length ? `<h3 class="oft">También usas seguido</h3><div class="sbr">${l.map(k => fnBtn(k)).join('')}</div>` : '';
}

/* ---------- todas las funciones ---------- */
function drawMap() {
  const w = norm(cur.q || '').trim().split(/\s+/).filter(Boolean), S = w.length ? MAP : MAP.filter(x => x[3] === cur.s); let n = 0;
  const row = ([t, a, v, d]) => `<button class="fnr" ${qAttr(fnKey(a, v))}>${ic(qBy(fnKey(a, v))[2])}<span><strong>${t}</strong><small>${d}</small></span></button>`;
  const out = S.map(([t, , l]) => { const m = w.length ? l.filter(x => { const y = norm(`${x[0]} ${x[3]} ${x[4]} ${t}`).split(/[^a-z0-9]+/); return w.every(z => y.some(p => p.startsWith(z))); }) : l; n += m.length; return [...new Set(m.map(x => x[4]))].map(g => `<section><h3>${w.length ? `${t}: ${g.toLowerCase()}` : g}</h3>${m.filter(x => x[4] === g).map(row).join('')}</section>`).join(''); }).join('');
  $('#fnl').innerHTML = n ? `<div class="hmap">${out}</div>` : '<p class="dim">Nada con esas palabras. Prueba con otra, por ejemplo “precio” o “torneo”.</p>'; for (const b of document.querySelectorAll('#fnt button')) { const on = !w.length && b.dataset.v === cur.s; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
}
const ORDEN = {
  hmap: e => { cur = { k: 'hmap', s: SBASE[e.v] ? e.v : 'cards', q: '' }; sheet(`${head('Todas las funciones')}<input id="fnq" type="search" placeholder="¿Qué quieres hacer?" aria-label="Buscar una función" autocomplete="off"><div class="seg subs three four" id="fnt" role="group" aria-label="Sección">${MAP.map(x => `<button data-a="fnsec" data-v="${x[3]}">${x[0]}</button>`).join('')}</div><div id="fnl"></div>`); drawMap(); $('#sheet').scrollTop = 0; },
  fnsec: e => { cur.s = e.v; cur.q = $('#fnq').value = ''; drawMap(); },
};
document.addEventListener('input', e => { if (e.target.id === 'fnq' && cur?.k === 'hmap') { cur.q = e.target.value; drawMap(); } });

/* ---------- pantallas hermanas: se pasa de una a otra sin cerrar ---------- */
const FAM = [[['sets', 'go', 'cards:sets', 'Expansiones'], ['dexv', 'dex', '', 'Pokédex'], ['themes', 'themes', '', 'Por tema']],
  [['store', 'store', '', 'Guardar'], ['donde', 'donde', '', '¿Dónde está?'], ['lector', 'lector', '', 'Leer etiqueta'], ['tags', 'labels', '', 'Imprimir']],
  [['betl', 'betterlist', '', 'Mejorar'], ['jun', 'jun', '', 'Armar varios'], ['rot', 'rot', '', 'Rotación']],
  [['hoy', 'hoy', '', '¿Cuál llevo?'], ['vsl', 'vslist', '', 'Mis planes'], ['abs', 'abs', '', 'Comparar'], ['why', 'whylist', '', 'Por qué pierdo'], ['trl', 'trainlist', '', 'Entrenar']],
  [['dia', 'dia', '', 'Día de torneo'], ['week', 'week', '', 'Mi semana'], ['road', 'road', '', 'Al Regional'], ['cp', 'cp', '', 'Puntos']]];
const famBar = k => { const F = !guest && FAM.find(f => f.some(x => x[0] === k)); return F ? `<div class="fam" role="group" aria-label="Pantallas parecidas">${F.map(([q, a, v, t]) => `<button data-a="${a}"${v ? ` data-v="${v}"` : ''} class="${q === k ? 'on' : ''}" aria-pressed="${q === k}">${t}</button>`).join('')}</div>` : ''; };
const famIn = h => { const b = cur?.k && h.startsWith('<div class="head"><h1') ? famBar(cur.k) : ''; if (!b) return h; const i = h.indexOf('</div>') + 6; return h.slice(0, i) + b + h.slice(i); };
const famSee = () => { const b = $('#body .fam .on'); if (b) b.parentNode.scrollLeft = b.offsetLeft - b.parentNode.offsetLeft - 50; }; // la pestaña abierta siempre a la vista
