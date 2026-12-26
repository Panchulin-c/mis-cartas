'use strict';
/* Buscador inteligente: entiende frases como "charizard holo", "mis cartas de fuego" o "repetidas de más de 5000",
   corrige errores de tipeo y sugiere cartas, expansiones, mazos y acciones. Se carga antes que app.js y usa sus datos al llamarse. */
const Q_TYPE = { fuego: 'Fire', agua: 'Water', planta: 'Grass', hierba: 'Grass', rayo: 'Lightning', electrico: 'Lightning', electrica: 'Lightning', psiquico: 'Psychic', psiquica: 'Psychic', lucha: 'Fighting', oscuridad: 'Darkness', siniestro: 'Darkness', oscuro: 'Darkness', metal: 'Metal', acero: 'Metal', dragon: 'Dragon', hada: 'Fairy', incoloro: 'Colorless', incolora: 'Colorless', entrenador: 'Trainer', entrenadores: 'Trainer', energia: 'Energy', energias: 'Energy' };
const Q_VER = { holo: 'h', holos: 'h', reverse: 'r', reverso: 'r', prerelease: 'p', staff: 's' }, Q_LANG = { espanol: 'es', ingles: 'en', portugues: 'pt', japones: 'ja', japonesa: 'ja', japonesas: 'ja' };
const Q_RAR = [['ilustracion especial', 'Special illustration rare'], ['ilustracion rara', 'Illustration rare'], ['ilustracion', 'Illustration rare'], ['doble rara', 'Double rare'], ['ultra rara', 'Ultra Rare'], ['rara secreta', 'Secret Rare'], ['secreta', 'Secret Rare'], ['hiper rara', 'Hyper rare'], ['radiante', 'Radiant Rare'], ['ace spec', 'ACE SPEC Rare'], ['as tactico', 'ACE SPEC Rare'], ['promo', 'Promo'], ['promos', 'Promo'], ['comun', 'Common'], ['infrecuente', 'Uncommon']];
const Q_STOP = /^(de|del|la|las|el|los|con|cartas?|tipo|en|y|que|un|una|son|rareza|version|pokemon|mostrar|ver|buscar|quiero)$/;
let qForce = '', qVocab = null, qVocabN = 0;

function interpret(q) { // separa los filtros de una frase; text es lo que queda para buscar por nombre o número
  let s = ` ${norm(q).replace(/[?¿!¡]/g, '')} `; const f = {}, chips = [], post = {};
  const take = re => { const m = s.match(re); if (m) s = s.replace(m[0], ' '); return m; }, amount = m => +m[1].replace(/\D/g, '') * (m[2] ? 1000 : 1);
  let m = take(/ (?:mas de|sobre|desde|>) ?\$? ?([\d.]+) ?(mil|k)?(?= )/); if (m && amount(m)) { post.min = amount(m); chips.push('desde ' + money(post.min)); }
  m = take(/ (?:menos de|hasta|bajo|<) ?\$? ?([\d.]+) ?(mil|k)?(?= )/); if (m && amount(m)) { post.max = amount(m); chips.push('hasta ' + money(post.max)); }
  if (take(/ (repetidas?|duplicadas?)(?= )/)) { post.dup = true; chips.push('repetidas'); }
  if (take(/ (que )?(me|que) faltan?(?= )| faltantes(?= )/)) { f.miss = true; chips.push('las que te faltan'); }
  else if (take(/ (mis|mios?|mias?|que tengo|tengo)(?= )/)) { f.own = true; chips.push('tus cartas'); }
  if (post.min || post.max || post.dup) { f.own = true; delete f.miss; if (!post.dup && !chips.includes('tus cartas')) chips.push('entre tus cartas'); }
  if (take(/ (mas caras?|caras)(?= )/)) { post.sort = 'up'; f.own = true; chips.push('más caras primero'); } else if (take(/ (mas baratas?|baratas)(?= )/)) { post.sort = 'down'; f.own = true; chips.push('más baratas primero'); }
  if (take(/ (1ra|1a|1ª|primera) edicion(?= )/)) { f.ver = 'f'; chips.push('1ª edición'); }
  for (const [w, r] of Q_RAR) if (rars.includes(r) && take(new RegExp(` ${w}(?= )`))) { f.rar = r; chips.push((RAR[r] || r).toLowerCase()); break; }
  const rest = [];
  for (const w of s.split(/\s+/).filter(Boolean)) {
    if (Q_TYPE[w] && !f.type) { f.type = Q_TYPE[w]; chips.push((TYPE[f.type] || w).toLowerCase()); }
    else if (Q_VER[w] && !f.ver) { f.ver = Q_VER[w]; chips.push(w.replace(/s$/, '')); }
    else if (Q_LANG[w] && !post.g) { post.g = Q_LANG[w]; f.ja = post.g === 'ja'; chips.push(LANG[post.g].toLowerCase()); }
    else if (!Q_STOP.test(w)) rest.push(w);
  }
  const kind = f.type && rest.length && !/energ|dragon|metal|lucha|entrenador/.test(norm(q)); // "fuego ex" pide el tipo, no una carta que se llame Fuego
  return { f, post, chips, text: rest.join(' '), own: !!(f.own || f.miss || kind) };
}
function vocab() { // palabras de los nombres, con cuántas cartas las usan
  if (qVocab && qVocabN === cards.length) return qVocab; qVocab = new Map(); qVocabN = cards.length;
  for (const c of cards) for (const w of new Set(c.nm.split(/[^a-z0-9]+/))) if (w.length > 3) qVocab.set(w, (qVocab.get(w) || 0) + 1); return qVocab;
}
function apart(a, b, max) { // distancia entre palabras, contando letras cambiadas de lugar como un solo error
  if (Math.abs(a.length - b.length) > max) return 9; let p2 = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const r = [i]; let lo = i; for (let j = 1; j <= b.length; j++) { r[j] = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) r[j] = Math.min(r[j], p2[j - 2] + 1); lo = Math.min(lo, r[j]); } if (lo > max) return 9; p2 = p; p = r; }
  return p[b.length];
}
const lmask = w => { let m = 0; for (let i = 0; i < w.length; i++) { const k = w.charCodeAt(i) - 97; if (k >= 0 && k < 26) m |= 1 << k; } return m; }, bits = m => { let n = 0; for (; m; m &= m - 1) n++; return n; }; let vMask = null, vMaskOf = null;
function respell(q) { // corrige solo palabras que ninguna carta usa
  const V = vocab(); let any = false; if (vMaskOf !== V) { vMaskOf = V; vMask = [...V].map(([v, n]) => [v, n, lmask(v)]); }
  const out = norm(q).split(/\s+/).filter(Boolean).map(w => {
    if (!/^[a-z]{4,}$/.test(w) || Q_TYPE[w] || Q_VER[w] || Q_LANG[w] || Q_STOP.test(w)) return w; const max = w.length < 6 ? 1 : 2; let best = w, bs = 1e9; const wm = lmask(w); if (V.has(w)) return w;
    for (const [v, n, vm] of vMask) { if (v.startsWith(w)) return w; if (bits(wm & ~vm) > max) continue; /* le faltan demasiadas letras */ const d = Math.min(apart(w, v, max), v.length > w.length + 1 ? apart(w, v.slice(0, w.length), 1) + .5 : 9); if (d <= max) { const k = d * 10 - Math.log2(n) - (v[0] === w[0] ? 4 : 0); if (k < bs) { bs = k; best = v; } } }
    if (best !== w) any = true; return best;
  });
  return any ? out.join(' ') : '';
}
function understood(P, f) {
  if (!P.chips.length) return []; const st = stock(), whole = P.text && !f.set && sets.findLast(s => !!s.ja === !!(P.f.ja ?? f.ja) && [s.es, s.en].some(x => norm(x) === P.text)); let l = whole ? match('', { ...f, ...P.f, set: whole.id }) : match(P.text, { ...f, ...P.f, ...f.own ? { own: true } : {} });
  if (P.post.g && P.post.g !== 'ja') l = l.filter(c => !c.f || c.f & LBIT[P.post.g]);
  if (P.post.dup) l = l.filter(c => st.get(c.id)?.total > 1);
  if (P.post.min || P.post.max || P.post.sort) { const val = c => Math.max(-1, ...Object.keys(st.get(c.id)?.st || {}).map(s => { const [v, g] = s.split('|'); return price(c.id, v, g) ?? -1; })), w = l.map(c => [c, val(c)]).filter(([, v]) => v >= 0 && v >= (P.post.min || 0) && v <= (P.post.max || Infinity)); w.sort((a, b) => P.post.sort === 'down' ? a[1] - b[1] : b[1] - a[1]); l = w.map(x => x[0]); }
  return l;
}
function smart(q, f = {}, again) { // { l: cartas, chips: lo que entendió, fix: palabra corregida }
  q = q.trim(); if (!q) return { l: match('', f), chips: [] };
  const P = interpret(q), lead = P.own || qForce === norm(q); let l;
  if (lead) { l = understood(P, f); if (l.length) return { l, chips: P.chips }; }
  l = match(q, f); if (l.length) return { l, chips: [], also: P.chips };
  if (!lead) { l = understood(P, f); if (l.length) return { l, chips: P.chips }; }
  if (!again) { const fix = respell(q); if (fix) { const r = smart(fix, f, true); if (r.l.length) return { ...r, fix }; } }
  return { l: [], chips: P.chips };
}

/* ---------- sugerencias bajo el buscador ---------- */
const DO = [['Escanear una carta', 'escanear camara foto agregar subir', { a: 'scan' }], ['Pegar una lista de cartas', 'pegar lista importar agregar subir', { a: 'paste' }], ['Vender', 'vender venta', { a: 'mov', v: 'sale' }], ['Comprar', 'comprar compra', { a: 'mov', v: 'buy' }], ['Cambiar cartas', 'cambiar cambio', { a: 'mov', v: 'trade' }], ['Nuevo mazo', 'nuevo mazo crear', { a: 'deck', id: '' }], ['Mazos recomendados', 'mazos recomendados meta limitless', { a: 'sugo', v: 'meta' }], ['Modo partida', 'modo partida jugar reloj premios moneda dado', { a: 'duel' }], ['Anotar torneo', 'anotar torneo', { a: 'touredit', id: '' }], ['Mi semana de ligas', 'semana ligas conviene cual ir dias', { a: 'week' }], ['Camino al Regional', 'camino regional santiago plan preparar campeonato', { a: 'road' }], ['Puntos de campeonato', 'puntos campeonato championship points mundial clasificar cp', { a: 'cp' }], ['Ligas en Viña y Concón', 'ligas liga tienda tiendas local mapa vina concon valparaiso cerca torneo semanal challenge', { a: 'sugo', v: 'lig' }], ['Calendario de torneos', 'calendario torneos fechas', { a: 'sugo', v: 'cal' }], ['Mis estadísticas', 'estadisticas rendimiento', { a: 'sugo', v: 'stats' }], ['Mis carpetas', 'carpetas album binder', { a: 'sugo', v: 'bind' }], ['Nueva carpeta', 'nueva carpeta', { a: 'newbook' }], ['Vitrina 3D', 'vitrina 3d ver', { a: 'show3', v: 'mine' }], ['Mi lista en venta', 'en venta lista vender', { a: 'sugo', v: 'offer' }], ['Mi ganancia', 'ganancia costo', { a: 'sugo', v: 'gain' }], ['Abrir sobres', 'abrir sobres sobre booster regalo premio', { a: 'pack' }], ['Cartas prestadas', 'prestadas prestamo prestar', { a: 'loans' }], ['Traer de TCG Live', 'tcg live online partida importar', { a: 'live' }], ['Tu año Pokémon', 'año resumen compartir', { a: 'year' }], ['Ajustes', 'ajustes respaldo moneda conectar', { a: 'settings' }], ['Entrenar con mi mazo', 'entrenar practicar manos preguntas jugar', { a: 'trainlist' }], ['Metas y medallas', 'metas medallas logros objetivos racha', { a: 'quests' }], ['Mejorar un mazo', 'mejorar cambiar consejo sacar poner deck', { a: 'betterlist' }], ['Anotar partida hablando', 'voz hablar dictar anotar partida microfono', { a: 'voz' }], ['Día de torneo', 'torneo preparar llevar lista checklist', { a: 'dia' }], ['Ordenar Inicio', 'ordenar inicio secciones personalizar', { a: 'hset' }], ['Presupuesto mensual', 'presupuesto gasto mes plata', { a: 'bud' }], ['Mi vitrina', 'vitrina estante repisa favoritas mostrar exhibir', { a: 'go', v: 'cards:vit' }], ['Pokémon favorito', 'favorito colores tema sonido portada', { a: 'fav' }], ['¿Qué mazo llevo hoy?', 'que mazo llevo hoy torneo liga conviene recomendar', { a: 'hoy' }], ['Rotación', 'rotacion legal estandar marca regulacion salen', { a: 'rot' }], ['Armar varios mazos a la vez', 'armar varios mazos juntos compartir cartas pelean faltan', { a: 'jun' }], ['Colecciones por tema', 'coleccion tema pokemon todas juntar completar rareza', { a: 'themes' }], ['Cartas graduadas', 'graduada psa bgs cgc beckett capsula nota certificado', { a: 'slabs' }], ['Amigos', 'amigos amiga conectar invitar pedir prestado cruzar lista enlace cambio parejo', { a: 'pals' }], ['Comparar dos mazos', 'comparar prueba serie mejor mazo version', { a: 'abs' }], ['Por qué pierdo', 'motivo derrota perdi porque', { a: 'whylist' }], ['Precios de venta al día', 'actualizar precios venta cambiar mercado subir bajar', { a: 'rep' }], ['Precios raros', 'precios raros malos revisar', { a: 'odds' }], ['Mi Pokédex', 'pokedex pokemon region kanto', { a: 'dex' }], ['Inventario en PDF', 'inventario pdf imprimir respaldo', { a: 'inv' }], ['Leer etiqueta', 'leer etiqueta codigo qr caja carpeta', { a: 'lector' }], ['Imprimir etiquetas', 'imprimir etiqueta codigo qr caja carpeta', { a: 'labels' }], ['Cambiar los botones de Inicio', 'botones accesos personalizar inicio', { a: 'qbtn' }], ['Guardar mis cartas', 'guardar ordenar carpeta bolsillo caja lugar', { a: 'store' }], ['¿Dónde está una carta?', 'donde esta encontrar buscar lugar sacar mazo', { a: 'donde' }], ['Todas las funciones', 'todas las funciones menu ayuda que puedo hacer', { a: 'hmap' }], ['Compartir mis cartas', 'compartir cartas enlace amigos', { a: 'share' }], ['Planes contra cada mazo', 'planes plan contra mazo rival apuntes', { a: 'vslist' }], ['Cartas que busco', 'busco deseos quiero conseguir faltan', { a: 'go', v: 'cards:wish' }], ['Avance por expansión', 'avance expansion completar album', { a: 'go', v: 'cards:sets' }], ['Historial de ventas y compras', 'historial movimientos ventas compras', { a: 'go', v: 'movs:hist' }], ['Mis torneos', 'mis torneos jugados resultados', { a: 'go', v: 'games:tour' }], ['Mazos para ti', 'mazos para mi con mis cartas que mazo armar recomendar conviene plata barato', { a: 'go', v: 'decks:para' }], ['Liga de amigos', 'liga de amigos tabla posiciones puntos racha partida contra amigo', { a: 'lam' }], ['Avisos al celular', 'avisos notificaciones celular alertas aviso torneo precio', { a: 'avisos' }]];
const sug = { on: false, sel: -1, t: 0, busy: '' };
const recents = () => { try { return JSON.parse(ls.get('recent')) || []; } catch { return []; } }, remember = q => { q = q.trim(); if (q.length > 1) ls.set('recent', JSON.stringify([q, ...recents().filter(x => norm(x) !== norm(q))].slice(0, 6))); };
const dattr = o => Object.entries(o).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');
const exactQ = q => /^[a-z]*\d+[a-z]?\/[a-z-]*\d+$/i.test(q.trim()) || /^[a-z]{2,5}\d*[a-z]? \d+$/i.test(q.trim()); // número impreso: Enter la agrega de inmediato
function deckHits(q) { // mazos míos y recomendados por nombre o por una carta que llevan
  const w = norm(q).replace(/\b(mazos?|decks?|con|de)\b/g, ' ').trim().split(/\s+/).filter(Boolean); if (!w.length) return [];
  const has = (name, lines) => { const n = norm(name); return w.every(x => n.includes(x)) ? 2 : w.join('').length > 2 && lines.some(l => { const c = byId.get(l.c), t = c ? c.nm : norm(l.n || ''); return w.every(x => t.includes(x)); }) ? 1 : 0; };
  return [...all('deck').map(d => ({ id: d.id, name: d.name, mine: true, k: has(d.name, d.lines || []), c: artDeck(d)[0] || d.lines?.find(l => l.c)?.c, lines: d.lines || [] })), ...metaAll().filter(d => !saved(d.id)).map(d => ({ id: d.id, name: d.name, k: has(d.name, metaLines(d)), c: d.c, lines: metaLines(d) }))].filter(x => x.k).sort((a, b) => b.k - a.k || !!b.mine - !!a.mine);
}
const doHits = q => { const w = norm(q).trim().split(/\s+/).filter(Boolean); return w.length ? DO.filter(([t, k]) => w.every(x => (norm(t) + ' ' + k).split(' ').some(y => y.startsWith(x)))) : []; };
function sugHtml() {
  const q = $('#q').value.trim(), act = ([t, , d]) => `<button class="sgo sga" ${dattr(d)}>${esc(t)}</button>`;
  if (!q) { const r = recents(); return `${r.length ? `<h3>Buscaste hace poco</h3><div class="chips">${r.map(x => `<button class="sgo" data-a="sugq" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}<h3>Prueba con</h3><div class="chips">${['charizard holo', 'mis repetidas', 'mis cartas más caras', 'pikachu japonés', 'mazos con dragapult'].map(x => `<button class="sgo" data-a="sugq" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div><h3>Ir rápido</h3><div class="chips">${[0, 1, 2, 7, 13].map(i => act(DO[i])).join('')}</div>`; }
  if (!cards.length) return '<p class="dim">Cargando el catálogo de cartas.</p>';
  const deckQ = /\b(mazos?|decks?)\b/.test(norm(q)), base = tab === 'find' ? { ...F } : {}; delete base.sort; delete base.open;
  let ja = M.g === 'ja', R = deckQ ? { l: [], chips: [] } : smart(q, { ...base, ja }, true); if (!deckQ && !R.l.length) { const o = smart(q, { ...base, ja: !ja }, true); R = o.l.length ? o : smart(q, { ...base, ja }); }
  const st = stock(), top = R.l.slice(0, 6), w = norm(q).split(/\s+/), S = deckQ ? [] : sets.filter(s => { const n = ' ' + norm(`${s.es} ${s.en} ${s.ab}`); return w.every(x => n.includes(' ' + x)); }).reverse().slice(0, 3), D = deckHits(q).slice(0, deckQ ? 8 : 3), A = doHits(q).slice(0, 3);
  sug.cards = top; sug.exact = exactQ(q) && top.length ? top[0] : null;
  const row = c => { const s = modeFor(c.id), [v, g] = s.split('|'), h = st.get(c.id)?.total, p = prices.cards[c.id] ? price(c.id, v, g) : null; return `<div class="sgr"><button class="sgo" data-a="sugcard" data-c="${esc(c.id)}">${pic(c.id, 0, M.g)}<span class="sgt"><strong>${esc(c.es)}</strong><span>${esc(c.set.es)} · <b class="num">${esc(code(c))}</b></span><span class="dim">${esc([rarOf(c), Object.values(vOpts(c)).join(', ')].filter(Boolean).join(' · '))}</span></span><span class="sgp"><b class="num">${p != null ? money(p) : ''}</b>${h ? `<span class="tag">Tienes ${h}</span>` : ''}</span></button><button class="plus pri" data-a="tap" data-d="1" data-st="${esc(s)}" data-c="${esc(c.id)}" aria-label="Agregar ${esc(c.es)}">+</button></div>`; };
  const html = `${R.fix ? `<p class="dim">Corregí tu búsqueda: <b>${esc(R.fix)}</b></p>` : ''}${R.chips.length ? `<p class="dim">Entendí: <b>${esc(R.chips.join(', '))}</b></p>` : ''}${R.also?.length ? `<button class="sgo sga" data-a="sugforce">Filtrar por ${esc(R.also.join(', '))}</button>` : ''}
  ${top.map(row).join('')}${sug.exact ? '<p class="dim">Enter agrega la primera a tu colección.</p>' : ''}${R.l.length > top.length ? `<button class="sgo sga" data-a="sugall">Ver las ${R.l.length.toLocaleString('es-CL')} cartas</button>` : ''}
  ${D.length ? `<h3>Mazos</h3>${D.map(d => `<div class="sgr"><button class="sgo" data-a="sugdeck" data-id="${esc(d.id)}" data-v="${d.mine ? 'mine' : ''}">${d.c ? pic(d.c) : ''}<span class="sgt"><strong>${esc(d.name)}</strong><span class="dim">${d.mine ? 'Tu mazo' : d.id.startsWith('live-') ? 'Recomendado, de torneos presenciales' : 'Recomendado, de torneos en línea'}</span></span></button></div>`).join('')}` : ''}
  ${S.length ? `<h3>Expansiones</h3><div class="chips">${S.map(s => `<button class="sgo" data-a="sugset" data-v="${esc(s.id)}">${esc(s.es)}${s.ja ? ' (japonés)' : ''} <span class="dim">${s.n}</span></button>`).join('')}</div>` : ''}${A.length ? `<h3>Acciones</h3><div class="chips">${A.map(act).join('')}</div>` : ''}`;
  return html.trim() ? html : `<p>No encontré “${esc(q)}”. Prueba con el nombre en inglés o el número impreso, como 125/197.</p><div class="chips"><button class="sgo" data-a="scan">Escanearla con la cámara</button></div>`;
}
function showSug(keep) {
  const e = $('#sug'), y = e.scrollTop; if (!keep) sug.sel = -1; sug.on = true; e.hidden = false; e.innerHTML = sugHtml(); if (keep) e.scrollTop = y; $('#q').setAttribute('aria-expanded', 'true'); markSug();
  clearTimeout(sug.t); const q = $('#q').value; sug.t = setTimeout(async () => { const l = (q.trim() ? sug.cards || [] : []).filter(c => !prices.cards[c.id]); if (!l.length) return; await Promise.all(l.map(c => fetchPrice(c.id).catch(() => {}))); if (sug.on && $('#q').value === q) showSug(true); }, 350);
}
function hideSug() { if (!sug.on) return; sug.on = false; clearTimeout(sug.t); $('#sug').hidden = true; $('#q').setAttribute('aria-expanded', 'false'); $('#q').removeAttribute('aria-activedescendant'); }
function markSug() { const l = [...document.querySelectorAll('#sug .sgo')]; l.forEach((b, i) => { b.classList.toggle('sel', i === sug.sel); b.id = 'sg' + i; }); if (sug.sel >= 0 && l[sug.sel]) { $('#q').setAttribute('aria-activedescendant', 'sg' + sug.sel); l[sug.sel].scrollIntoView({ block: 'nearest' }); } }
function allRes(q) { remember(q); hideSug(); if (tab !== 'find') { Object.assign(F, { set: '', type: '', rar: '', ver: '', own: false, miss: false, sort: '' }); tab = 'find'; ls.set('tab', tab); } limit = 120; $('#q').blur(); render(); scrollTo(0, 0); }
function sugKey(e) { // teclado: flechas para moverse, Enter para abrir
  const l = [...document.querySelectorAll('#sug .sgo')];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!sug.on) showSug(); else if (l.length) { sug.sel = (sug.sel + (e.key === 'ArrowDown' ? 1 : sug.sel < 0 ? 0 : -1) + l.length) % l.length; markSug(); } }
  else if (e.key === 'Escape') { if (sug.on) { e.preventDefault(); hideSug(); } else { e.target.value = ''; search(); } }
  else if (e.key === 'Enter') { e.preventDefault(); const q = e.target.value; if (sug.sel >= 0 && l[sug.sel]) l[sug.sel].click(); else if (!q.trim()) return; else if (sug.exact) { const c = sug.exact; tap(c.id, modeFor(c.id), 1); e.target.select(); showSug(true); } else if (/\b(mazos?|decks?)\b/.test(norm(q)) || !sug.cards?.length) l[0]?.click(); else allRes(q); }
}
const SEARCH = {
  sugq: e => { $('#q').value = e.v; $('#q').focus(); showSug(); search(); }, sugall: () => allRes($('#q').value), sugforce: () => { qForce = norm($('#q').value); allRes($('#q').value); },
  sugcard: e => { remember($('#q').value); hideSug(); openCard(e.c); }, sugset: e => { hideSug(); $('#q').value = ''; ACT.album({ v: e.v }); },
  sugdeck: e => { remember($('#q').value); hideSug(); if (e.v) openDeck(e.id); else META.metaopen({ id: e.id }); },
  sugo: e => { hideSug(); $('#q').value = ''; const v = e.v; if (v === 'meta') { tab = 'decks'; dsub = 'meta'; } else if (v === 'bind') { tab = 'cards'; sub = 'bind'; } else if (v === 'offer' || v === 'gain') { tab = 'movs'; msub = v; } else { tab = 'games'; gv.sub = v; gv.id = ''; } ls.set('tab', tab); render(); scrollTo(0, 0); },
};
