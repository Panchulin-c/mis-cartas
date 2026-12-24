'use strict';
/* Guardar mis cartas (dónde va cada una) y ¿Dónde está? (sacarlas en orden). Se carga antes que app.js.
   Registro stay {c,v,g,k,q}: copias que ya confirmé que están guardadas en la caja principal. Una caja con deck guarda un mazo armado;
   su loc lleva from [[carpeta, bolsillo]] para devolver cada carta a donde estaba. */
const stK = x => x.c + '#' + x.s, stayId = k => 'stay:' + k, stayQ = k => { const r = recs.get(stayId(k)); return r && !r.del ? r.q : 0; }, nCard = n => `${n} ${n === 1 ? 'carta' : 'cartas'}`;
const stPref = () => { try { return JSON.parse(ls.get('store')) || {}; } catch { return {}; } };
function pend(src = '') { const P = places(); return (src ? P.boxes.get(src) || [] : P.rest.map(x => ({ ...x, q: x.q - Math.min(x.q, stayQ(stK(x)) ) }))).filter(x => x.q > 0 && byId.has(x.c)); }
let stPos = new Map();
function freeSlot(b, c, m = places().slots.get(b.id)) { // como nextSlot, sin recalcular la expansión por cada carta
  if (!b.set) return nextSlot(b, c); if (byId.get(c)?.set.id !== b.set) return -1; const k = b.set + '|' + cards.length; if (!stPos.has(k)) stPos.set(k, new Map(setCards(b.set).map((c, i) => [c, i])));
  const i = stPos.get(k).get(c); return i != null && i < capOf(b) && !m.has(i) ? i : -1;
}
function namedFor(l, c) { // carpeta o caja cuyo nombre dice el tipo o la expansión de la carta: "Challa agua"
  const o = byId.get(c), ty = norm(TYPE[tyOf(o)] || ''), st = norm(o.set.es || ''); return l.find(b => { const n = ` ${norm(b.name)} `; return (ty && n.includes(` ${ty} `)) || (st.length > 3 && n.includes(` ${st} `)); });
}
function destOf(x, src = '') { // { b, i } bolsillo, o { b } caja ('' = la principal), y por qué
  const { c, s } = x, B = all('binder'), X = all('box').filter(b => b.id !== src && !b.deck), P = places(), free = B.filter(b => !b.set), P0 = stPref();
  if (src) for (const [b, i] of recs.get(`loc:${src}:${stK(x)}`)?.from || []) { const o = recs.get(b); if (o && !o.del && i < capOf(o) && !P.slots.get(b)?.has(i)) return { b, i, w: 'Ahí estaba antes' }; }
  for (const b of B) if (b.set) { const i = freeSlot(b, c); if (i >= 0) return { b: b.id, i, w: 'Ayuda a completar esta carpeta' }; }
  if (P0.to && P0.min > 0 && (lpS(x) || 0) >= P0.min) { const b = B.find(b => b.id === P0.to), i = b ? freeSlot(b, c) : -1; if (i >= 0) return { b: b.id, i, w: 'Es de tus valiosas' }; }
  const nb = namedFor(free, c), ni = nb ? freeSlot(nb, c) : -1; if (ni >= 0) return { b: nb.id, i: ni, w: 'Va con las de su clase' };
  const twin = (P.where.get(stK(x)) || []).find(w => w.box && w.b && w.b !== src && X.some(b => b.id === w.b)); if (twin) return { b: twin.b, w: 'Ahí tienes otra igual' };
  const nx = namedFor(X, c); return nx ? { b: nx.id, w: 'Va con las de su clase' } : { b: '', w: '' };
}
const destName = d => d.i != null ? recs.get(d.b).name : boxName(d.b), isMain = d => d.i == null && !d.b;
function moveRecs(l) { // l: [{ x: {c,s}, q, from: {b,i}|{b}, to: {b,i}|{b} }] -> registros, juntando lo que toca la misma pila
  const R = new Map(), get = id => R.get(id) || recs.get(id), P = places(), rest = new Map(P.rest.map(x => [stK(x), x.q]));
  for (const { x, q, from, to } of l) {
    const k = stK(x); let back = null;
    if (from.i != null) { const id = slotId(from.b, from.i); R.set(id, { ...get(id), del: 1 }); back = [from.b, from.i]; } else if (from.b) { const id = `loc:${from.b}:${k}`, r = get(id); R.set(id, r.q > q ? { ...r, q: r.q - q } : { ...r, del: 1 }); } else { const id = stayId(k), r = get(id), left = rest.get(k) - q; rest.set(k, left); if (r && !r.del && r.q > left) R.set(id, left > 0 ? { ...r, q: left } : { ...r, del: 1 }); }
    if (to.i != null) R.set(slotId(to.b, to.i), slotRec(recs.get(to.b), to.i, x.c, x.s));
    else if (to.b) { const id = `loc:${to.b}:${k}`, r = get(id), on = r && !r.del, f = [...on ? r.from || [] : [], ...back ? [back] : []]; R.set(id, { id, type: 'loc', b: to.b, c: x.c, ...unsk(x.s), q: (on ? r.q : 0) + q, ...f.length ? { from: f } : {} }); }
    else { const id = stayId(k), r = get(id), was = rest.get(k) || 0; rest.set(k, was + q); R.set(id, { id, type: 'stay', c: x.c, ...unsk(x.s), q: Math.min(was, r && !r.del ? r.q : 0) + q }); }
  } return [...R.values()];
}

/* ---------- dibujo de un lugar ---------- */
function spotHtml(d, x) { // la página de la carpeta con el bolsillo marcado, o la caja
  if (d.i == null) { const l = (d.b ? places().boxes.get(d.b) || [] : places().rest).filter(y => stK(y) !== stK(x)).sort((a, b) => (lpS(b) || 0) - (lpS(a) || 0)).slice(0, 4); return `<div class="caja gdc" aria-hidden="true"><span class="cjt">${[x, ...l].map((y, i) => `<span style="--i:${[0, -1, 1, -2, 2][i]}${i ? '' : ';z-index:2'}">${pic(y.c, 0, y.s.split('|')[1], y.s.split('|')[0])}</span>`).join('')}</span><span class="cjf"><span class="cjl"><strong>${esc(boxName(d.b))}</strong></span></span></div>`; }
  const b = recs.get(d.b), n = per(b), p = d.i / n | 0, m = places().slots.get(b.id);
  return `<div class="gdp" style="--c:${COLORS[b.color] || COLORS.azul};--k:${b.cols}" aria-hidden="true">${Array.from({ length: n }, (_, j) => { const i = p * n + j, y = m.get(i); return i === d.i ? `<i class="on">${pic(x.c, 0, x.s.split('|')[1], x.s.split('|')[0])}</i>` : `<i>${y ? pic(y.c, 0, lg(y), y.v) : ''}</i>`; }).join('')}</div>`;
}
const spotTxt = d => { if (d.i == null) return ''; const b = recs.get(d.b); return `Página ${(d.i / per(b) | 0) + 1}, bolsillo ${d.i % per(b) + 1}`; };

/* ---------- guardar, una por una ---------- */
function stQueue() {
  const src = cur.src, at = new Map(); if (!src) for (const r of all('mov')) for (const l of r.in || []) { const k = l.c + '#' + sk(l), t = Date.parse(r.date) + (r.t || 0) / 1e6; if (!(at.get(k) >= t)) at.set(k, t); }
  const l = pend(src); for (const x of l) x.k = stK(x); l.sort((a, b) => (at.get(b.k) || 0) - (at.get(a.k) || 0));
  if (cur.by === 'place') { const D = new Map(l.map(x => [x.k, destOf(x, src)])), v = x => { const d = D.get(x.k); return d.i != null ? '0' + destName(d) + String(d.i).padStart(6, '0') : (d.b ? '1' : '2') + destName(d); }; l.sort((a, b) => v(a).localeCompare(v(b))); }
  const sk1 = cur.skip; return [...l.filter(x => !sk1.has(x.k)), ...l.filter(x => sk1.has(x.k))];
}
function storeSheet(src = '') {
  if (!cards.length) return toast('Espera a que cargue el catálogo'); cur = { k: 'store', src, skip: new Set(), by: stPref().by || 'last', done: 0, at: '', q: '', to: null };
  drawStore(); $('#sheet').scrollTop = 0;
}
function drawStore() {
  const L = stQueue(), P = stPref(), B = all('binder').sort((a, b) => a.name.localeCompare(b.name)), X = all('box').filter(b => b.id !== cur.src).sort((a, b) => a.name.localeCompare(b.name)), left = L.reduce((n, x) => n + x.q, 0), title = cur.src ? 'Devolver a su lugar' : 'Guardar mis cartas'; cur.l = L;
  if (!L.length) { cur.x = null; const own = stock().size; return sheet(`${head(title)}<div class="gdok"><b aria-hidden="true">✓</b><h2>${cur.done ? `${cur.done === 1 ? 'Quedó guardada 1 carta' : `Quedaron guardadas ${cur.done} cartas`}` : own ? 'Todo está en su lugar' : 'Aún no tienes cartas'}</h2><p class="dim">${own ? 'Cuando agregues cartas nuevas, aquí te digo dónde va cada una.' : 'Escanea la primera y vuelve aquí para guardarla.'}</p>${own ? '<button data-a="donde">Buscar dónde está una carta</button>' : '<button class="pri" data-a="scan">Escanear</button>'}</div>`); }
  const x = L.find(y => y.k === cur.at) || L[0]; if (cur.at !== x.k) cur.to = null; cur.at = x.k; const d = cur.to || destOf(x, cur.src); cur.x = x; cur.d = d; const n = d.i != null ? 1 : x.q, [v, g] = x.s.split('|');
  const same1 = isMain(d) && !cur.to ? L.filter(y => isMain(destOf(y, cur.src))) : [], many1 = same1.reduce((n, y) => n + y.q, 0);
  sheet(`${head(title)}<div class="gdn"><b class="num">${left === 1 ? 'Queda 1 carta' : `Quedan ${left} cartas`}</b>${cur.done ? `<span class="dim num">${cur.done === 1 ? '1 lista' : cur.done + ' listas'}</span>` : ''}</div><div class="bar2"><i style="width:${cur.done / (cur.done + left) * 100}%"></i></div>
  <div class="gdx"${tint(x.c)}><div class="gdf">${pic(x.c, 2, g, v)}${n > 1 ? `<span class="q num">${n}</span>` : ''}</div><div class="gdt"><strong>${esc(nameOf(x.c))}</strong><small>${esc(setLine(x.c))}</small><small>${esc(stName(x.c, x.s))}</small><b class="num">${money(lpS(x))}</b></div></div>
  <div class="gdw" aria-live="polite"><div><small>${n > 1 ? `Guarda las ${n} en` : 'Guárdala en'}</small><strong>${esc(destName(d))}</strong>${d.i != null ? `<b>${spotTxt(d)}</b>` : ''}${d.w ? `<small>${d.w}</small>` : ''}</div>${spotHtml(d, x)}</div>
  <div class="two"><button data-a="stskip"${L.length > 1 ? '' : ' disabled'}>Después</button><select id="stto" aria-label="Guardarla en otro lugar"><option value="-">Otro lugar</option>${B.map(b => { const i = freeSlot(b, x.c); return `<option value="${esc(b.id)}"${i < 0 ? ' disabled' : ''}>${esc(b.name)}${i < 0 ? b.set ? ' (no es de ahí)' : ' (llena)' : ''}</option>`; }).join('')}<option value="main">Caja de challa</option>${X.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')}</select></div>
  ${same1.length > 1 ? `<button class="gda" data-a="stall">Ya guardé las ${many1} que van a challa</button>` : ''}
  ${L.length > 1 ? `<h3>¿Tienes otra en la mano?</h3><input id="stq" value="${esc(cur.q)}" placeholder="Escribe su nombre o número" aria-label="Buscar entre las que faltan" autocomplete="off"><div id="stl">${stStrip()}</div>` : ''}
  ${B.length || X.length ? '' : '<p class="note"><span>Crea una carpeta y te digo en qué bolsillo va cada carta.</span><button data-a="newbook">Crear carpeta</button></p>'}
  <details class="gds"${cur.cf ? ' open' : ''}><summary>Cómo las ordeno</summary><label>Mostrar primero<select id="stby">${opts({ last: 'Las últimas que agregué', place: 'Las que van al mismo lugar' }, cur.by)}</select></label>${B.length ? `<div class="two"><label>Las que valgan desde (${esc(conf().cur)})<input id="stmin" type="number" inputmode="decimal" min="0" value="${P.min || ''}" placeholder="Sin límite"></label><label>Van en<select id="stbk"><option value="">Donde toque</option>${B.map(b => `<option value="${esc(b.id)}"${b.id === P.to ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label></div>` : ''}<p class="dim">También miro el nombre: en una caja llamada “Challa agua” pongo las de tipo Agua.</p></details>
  <div class="gdb"><button class="pri big1" data-a="stok">${n > 1 ? 'Listo, ya las guardé' : 'Listo, ya la guardé'}</button></div>`);
}
const hitTxt = (c, q) => { const o = byId.get(c), t = norm(`${nameOf(c)} ${o.en} ${code(o)} ${o.set.es}`); return norm(q).split(/\s+/).every(w => t.includes(w)); };
function stStrip() { const l = cur.l.filter(x => x.k !== cur.at && (!cur.q.trim() || hitTxt(x.c, cur.q))).slice(0, 30); return l.length ? `<div class="gdq">${l.map(x => `<button data-a="stjump" data-v="${esc(x.k)}" aria-label="${esc(nameOf(x.c))}">${pic(x.c, 0, x.s.split('|')[1], x.s.split('|')[0])}<small>${esc(nameOf(x.c))}</small></button>`).join('')}</div>` : '<p class="dim">Ninguna de las que faltan se llama así.</p>'; }
function stSave(l, msg) { const n = l.reduce((s, y) => s + y.q, 0); cur.done += n; cur.to = null; cur.q = ''; const c = cur; putAll(moveRecs(l), msg); const u = undo; undo = () => { c.done -= n; c.at = l[0].x.k; u?.(); }; drawStore(); }

/* ---------- ¿dónde está? y sacar varias ---------- */
const ownKeys = () => [...places().where].map(([k, w]) => { const i = k.indexOf('#'); return { k, c: k.slice(0, i), s: k.slice(i + 1), w }; }).filter(x => byId.has(x.c));
function dondeSheet() { cur = { k: 'donde', q: '', open: '' }; drawDonde(); if (fine()) $('#ddq')?.focus(); }
function drawDonde() {
  const D = all('deck').filter(d => (d.lines || []).some(l => l.c)).sort((a, b) => a.name.localeCompare(b.name)), O = offers();
  sheet(`${head('¿Dónde está?')}<input id="ddq" type="search" value="${esc(cur.q)}" placeholder="Nombre o número de la carta" aria-label="Buscar entre mis cartas" autocomplete="off"><div id="ddl">${dondeList()}</div>
  ${D.length || O.length ? `<h2>Sacar varias de una vez</h2>${O.length ? `<button class="vsr" data-a="route" data-v="offer"><i class="ni">${ic('sale')}</i><span><strong>Las que tengo en venta</strong><small>${nCard(O.reduce((s, o) => s + o.n, 0))}</small></span></button>` : ''}${D.map(d => `<button class="vsr" data-a="route" data-v="${esc(d.id)}">${dart(artDeck(d).slice(0, 1)) || '<span class="das"><i class="da"></i></span>'}<span><strong>${esc(d.name)}</strong><small>Las cartas de este mazo</small></span></button>`).join('')}` : ''}`);
}
function dondeList() {
  if (!cur.q.trim()) return ''; const l = ownKeys().filter(x => hitTxt(x.c, cur.q)).sort((a, b) => nameOf(a.c).localeCompare(nameOf(b.c)) || (lpS(b) || 0) - (lpS(a) || 0)); if (!l.length) return '<p class="dim">No tienes ninguna carta así.</p>';
  if (l.length === 1) cur.open = l[0].k;
  return l.slice(0, 30).map(x => { const on = cur.open === x.k, ln = lentQ(x.c, x.s); return `<div class="ddr${on ? ' on' : ''}"><button class="vsr" data-a="ddopen" data-v="${esc(x.k)}" aria-expanded="${on}">${pic(x.c, 0, x.s.split('|')[1], x.s.split('|')[0])}<span><strong>${esc(nameOf(x.c))}</strong><small>${esc(setLine(x.c))}</small><small>${esc(stName(x.c, x.s))}</small></span></button>${on ? x.w.slice(0, 6).map(w => `<div class="gdw"><div><strong>${esc(destName(w))}</strong>${w.i != null ? `<b>${spotTxt(w)}</b><button data-a="ddgo" data-b="${esc(w.b)}" data-i="${w.i}">Abrir en esa página</button>` : `<b>${w.q === 1 ? '1 copia' : `${w.q} copias`}</b><button data-a="ddgo" data-b="${esc(w.b || 'main')}">Abrir la caja</button>`}</div>${spotHtml(w, x)}</div>`).join('') : `<p class="dd1">${esc(whereTxt(x.c, x.s))}</p>`}${ln ? `<p class="dd1">${ln === 1 ? 'Una está prestada' : `${ln} están prestadas`}</p>` : ''}</div>`; }).join('') + (l.length > 30 ? '<p class="dim">Hay más. Escribe algo más para acercarte.</p>' : '');
}
function routeOf(need, box) { // qué copias sacar y de dónde; primero la misma edición y las que están en cajas
  const have1 = new Map(), by = new Map(), got = [], miss = [];
  for (const x of ownKeys()) { let lent = lentQ(x.c, x.s); const w = x.w.map(w => ({ ...w })).sort((a, b) => (b.b === box) - (a.b === box) || !!b.box - !!a.box); for (const y of w.slice().reverse()) { const t = Math.min(lent, y.q); y.q -= t; lent -= t; } const l = w.filter(y => y.q > 0).map(y => ({ c: x.c, s: x.s, w: y })); const n = same(x.c); have1.set(n, [...have1.get(n) || [], ...l]); }
  const take = (x, q) => { const k = `${stK(x)}@${x.w.b}@${x.w.i ?? ''}`, o = by.get(k); x.w.q -= q; if (o) o.q += q; else { const y = { k, c: x.c, s: x.s, q, w: { ...x.w } }; by.set(k, y); got.push(y); } };
  const lacks = []; for (const l of need) { let q = l.q; for (const x of have1.get(same(l.c)) || []) if (q && x.c === l.c && (!l.s || x.s === l.s) && x.w.q > 0) { const t = Math.min(q, x.w.q); take(x, t); q -= t; } if (q) lacks.push({ ...l, q }); }
  for (const l of lacks) { let q = l.q; if (!l.s) for (const x of have1.get(same(l.c)) || []) if (q && x.w.q > 0) { const t = Math.min(q, x.w.q); take(x, t); q -= t; } if (q) miss.push({ c: l.c, q }); }
  const v = x => (x.w.b === box ? '0' : x.w.i != null ? '1' : x.w.b ? '2' : '3') + destName(x.w); got.sort((a, b) => v(a).localeCompare(v(b)) || (a.w.i ?? 0) - (b.w.i ?? 0) || nameOf(a.c).localeCompare(nameOf(b.c))); return { got, miss };
}
const boxOfDeck = id => all('box').find(b => b.deck === id);
function routeSheet(v) {
  const d = v !== 'offer' && recs.get(v); if (v !== 'offer' && !d) return; const need = d ? (d.lines || []).filter(l => l.c && byId.has(l.c)).map(l => ({ c: l.c, q: l.q })) : offers().map(o => ({ c: o.r.c, s: o.r.st, q: o.n }));
  cur = { k: 'route', d, need, on: new Set() }; drawRoute(); $('#sheet').scrollTop = 0;
}
function drawRoute() {
  const bx = cur.d && boxOfDeck(cur.d.id), R = routeOf(cur.need, bx?.id), out = R.got.filter(x => !bx || x.w.b !== bx.id), inn = R.got.filter(x => bx && x.w.b === bx.id), sum = l => l.reduce((s, x) => s + x.q, 0), tot = sum(out), on = sum(out.filter(x => cur.on.has(x.k))); cur.R = out; let last = null;
  sheet(`${head(cur.d ? cur.d.name : 'Las que tengo en venta')}${cur.day ? `<button class="link" data-a="dia" data-id="${esc(cur.day)}">‹ Día de torneo</button>` : ''}${cur.d ? banner(artDeck(cur.d)) : ''}${out.length ? `<div class="gdn"><b class="num">${on} de ${tot} en la mano</b></div><div class="bar2"><i style="width:${on / tot * 100}%"></i></div><p class="dim">Van en orden, para no ir y volver. Toca cada carta cuando la saques.</p>` : `<p>${inn.length ? `Las ${sum(inn)} que tienes ya están juntas en la caja ${esc(bx.name)}.` : 'No tienes ninguna de estas cartas.'}</p>`}
  ${out.map(x => { const p = x.w.b + (x.w.i != null ? '/' : '|'), h = p !== last ? `<h3 class="rth">${x.w.i != null ? `<i style="background:${COLORS[recs.get(x.w.b).color] || COLORS.azul}"></i>` : '<i class="bx"></i>'}${esc(destName(x.w))}</h3>` : '', y = cur.on.has(x.k); last = p; return `${h}<button class="vsr rtr${y ? ' on' : ''}" data-a="rttick" data-v="${esc(x.k)}" aria-pressed="${y}">${pic(x.c, 0, x.s.split('|')[1], x.s.split('|')[0])}<span><strong>${x.q > 1 ? x.q + ' ' : ''}${esc(nameOf(x.c))}</strong><small>${esc(x.w.i != null ? spotTxt(x.w) : setCode(byId.get(x.c)) + ' ' + code(byId.get(x.c)))}</small></span><em aria-hidden="true">${y ? '✓' : ''}</em></button>`; }).join('')}
  ${cur.d && out.length ? `<div class="rte">${on ? `<button class="pri big1" data-a="rtbox">Dejar ${on === 1 ? 'esta carta' : `estas ${on}`} en la caja ${esc(bx?.name || cur.d.name)}</button><p class="dim">Así recuerdo que están en el mazo. Al desarmarlo, te digo dónde estaba cada una.</p>` : '<button data-a="rtall">Marcar todas</button>'}</div>` : ''}
  ${inn.length ? `${out.length ? `<p class="dim">${nCard(sum(inn))} ya en la caja ${esc(bx.name)}.</p>` : ''}<button data-a="store" data-v="${esc(bx.id)}">Desarmar y devolver a su lugar</button>` : ''}
  ${R.miss.length ? `<h3>No las tienes</h3><p class="dim">${R.miss.map(x => `${x.q} ${esc(nameOf(x.c))}`).join(', ')}</p>` : ''}`);
}
function storeNews(row, ico0) { // en Inicio: cartas de estas dos semanas que aún no se guardan
  if (!all('binder').length && !all('box').length && !all('stay').length) return; const new1 = new Set(); for (const r of all('mov')) if (Date.now() - Date.parse(r.date) < 14 * 864e5) for (const l of r.in || []) new1.add(l.c + '#' + sk(l));
  const l = pend().filter(x => new1.has(stK(x))), n = l.reduce((s, x) => s + x.q, 0); if (n) row('data-a="store"', pic(l[0].c, 0, l[0].s.split('|')[1], l[0].s.split('|')[0]), `Tienes ${nCard(n)} por guardar`, 'Te digo dónde va cada una');
}
const stGo = () => { if (cur?.k === 'store') drawStore(); else if (cur?.k === 'route') drawRoute(); else if (cur?.k === 'donde') drawDonde(); };
const STORE = {
  store: e => storeSheet(e.v || ''), donde: () => dondeSheet(), route: e => { routeSheet(e.v); if (cur?.k === 'route' && e.day) { cur.day = e.day; drawRoute(); } },
  stok: () => { const { x, d, src } = cur, q = d.i != null ? 1 : x.q; stSave([{ x, q, from: { b: src }, to: d }], `${nameOf(x.c)} en ${destName(d)}`); $('#sheet').scrollTop = 0; $('#sheet [data-a=stok]')?.focus({ preventScroll: true }); },
  stskip: () => { cur.skip.delete(cur.at); cur.skip.add(cur.at); cur.at = ''; cur.to = null; drawStore(); },
  stall: () => { const l = cur.l.filter(y => isMain(destOf(y, cur.src))); stSave(l.map(x => ({ x, q: x.q, from: { b: cur.src }, to: { b: '' } })), `${nCard(l.reduce((s, x) => s + x.q, 0))} en ${boxName('')}`); $('#sheet').scrollTop = 0; },
  stjump: e => { cur.at = e.v; cur.to = null; cur.q = ''; drawStore(); $('#sheet').scrollTop = 0; },
  ddopen: e => { cur.open = cur.open === e.v ? '' : e.v; $('#ddl').innerHTML = dondeList(); },
  ddgo: e => { close(); sub = 'bind'; tab = 'cards'; bk.mv = -1; msel = null; if (e.i != null) { const b = recs.get(e.b); bk.box = ''; bk.id = e.b; bk.p = +e.i / per(b) | 0; if (wide()) bk.p -= bk.p % 2; } else { bk.id = ''; bk.box = e.b; } render(); scrollTo(0, 0); },
  rttick: e => { if (!cur.on.delete(e.v)) cur.on.add(e.v); drawRoute(); }, rtall: () => { cur.on = new Set(cur.R.map(x => x.k)); drawRoute(); },
  rtbox: () => { let b = boxOfDeck(cur.d.id); const nb = !b && { id: uid(), type: 'box', name: cur.d.name, deck: cur.d.id }, to = { b: (b || nb).id }, l = cur.R.filter(x => cur.on.has(x.k)), n = l.reduce((s, x) => s + x.q, 0); putAll([...nb ? [nb] : [], ...moveRecs(l.map(x => ({ x, q: x.q, from: x.w.i != null ? { b: x.w.b, i: x.w.i } : { b: x.w.b }, to })))], `${nCard(n)} en ${(b || nb).name}`); cur.on = new Set(); drawRoute(); $('#sheet').scrollTop = 0; },
};
document.addEventListener('input', e => { const t = e.target; if (t.id === 'stq') { cur.q = t.value; $('#stl').innerHTML = stStrip(); } else if (t.id === 'ddq') { cur.q = t.value; cur.open = ''; $('#ddl').innerHTML = dondeList(); } });
document.addEventListener('change', e => {
  const t = e.target; if (cur?.k !== 'store') return;
  if (t.id === 'stto') { if (t.value === '-') return; const b = recs.get(t.value); cur.to = b?.type === 'binder' ? { b: b.id, i: freeSlot(b, cur.x.c), w: '' } : { b: t.value === 'main' ? '' : t.value, w: '' }; drawStore(); }
  else if (/^st(by|min|bk)$/.test(t.id)) { cur.cf = true; const P = { ...stPref(), by: $('#stby').value, min: +$('#stmin')?.value || 0, to: $('#stbk')?.value || '' }; cur.by = P.by; if (t.id === 'stby') cur.at = ''; ls.set('store', JSON.stringify(P)); drawStore(); }
});
