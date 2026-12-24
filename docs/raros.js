'use strict';
/* Precios raros: cuando una tienda se aleja mucho de las demás, la carta no se suma al total hasta revisarla. Se carga antes que app.js.
   Registro odd:<carta|versión|idioma> { src: tienda elegida } o { ok: precio aceptado, cur }. */
const oddRec = (c, v, g) => { const r = recs.get(`odd:${c}|${v || ''}|${g || ''}`); return r && !r.del ? r : null; };
const ODDN = { tm: 'TCGMatch', usd: 'TCGplayer', eur: 'Cardmarket', a30: 'Cardmarket (promedio del mes)' };
const oddSrc = (c, v, g, k) => k === 'tm' ? (t => t && tmVal(t))(tmOf(c, g, v)) : k === 'a30' ? convert(prices.cards[c]?.a30, 'EUR') : market(c, v, k);
function oddRefs(c, v, g) { // precio de cada tienda, primero la que usa la app
  const s = conf().src, first = s === 'usd' || s === 'eur' ? s : ['es', 'pt', 'ja'].includes(g) ? 'eur' : 'usd', K = [...s === 'auto' && (!v || isLiga(v)) ? ['tm'] : [], first, first === 'usd' ? 'eur' : 'usd', ...v ? [] : ['a30']]; return K.map(k => ({ k, p: oddSrc(c, v, g, k) })).filter(x => x.p > 0);
}
function oddOf(c, v, g, p = price(c, v, g)) { // null, o { hi, p, R } si el precio no calza con los demás
  if (!(p > 0) || !prices.cards[c] || isOwn(c)) return null; if (isJa(c)) g = 'ja'; const min = convert(3, 'USD'); if (!min || p < min && !(convert(prices.cards[c].a30, 'EUR') > min * 3)) return null;
  const r = oddRec(c, v, g); if (r?.src || mine(c, v, g) != null) return null; const R = oddRefs(c, v, g).slice(1); if (!R.length) return null; const mx = Math.max(...R.map(x => x.p)), mn = Math.min(...R.map(x => x.p)), hi = p > mx * 4 && p - mx >= min, lo = R.length > 1 && p < mn / 8 && mn - p >= min * 3; if (!hi && !lo) return null;
  if (r?.ok) { const k = convert(r.ok, r.cur); if (k && p < k * 2 && p > k / 2) return null; } return { hi, p, R };
}
const odds = () => holdings().filter(i => i.odd).sort((a, b) => b.p * b.q - a.p * a.q);
function oddRow(c, v, g, o) { const at = `data-c="${esc(c)}" data-v="${esc(v)}" data-g="${esc(g)}"`; return `<p>${o.hi ? 'Parece muy caro' : 'Parece muy barato'}: sale a <b class="num">${money(o.p)}</b>, pero ${o.R.map(x => `en ${ODDN[x.k]} está a <b class="num">${money(x.p)}</b>`).join(' y ')}.</p><div class="chips">${o.R.map(x => `<button data-a="oddsrc" ${at} data-k="${x.k}" aria-label="Usar ${money(x.p)}, precio de ${ODDN[x.k]}">Usar ${money(x.p)}</button>`).join('')}<button data-a="oddok" ${at}>${money(o.p)} está bien</button></div>`; }
const oddBox = (c, v, g) => { const o = oddOf(c, v, g), r = oddRec(c, v, isJa(c) ? 'ja' : g); return o ? `<div class="side oddb"><h3><span>Precio raro</span></h3>${oddRow(c, v, g, o)}<p class="dim">Mientras no elijas, no se suma al valor de tu colección.</p></div>` : r?.src && mine(c, v, g) == null ? `<div class="note"><span>Elegiste el precio de ${ODDN[r.src]}.</span><button data-a="oddno" data-c="${esc(c)}" data-v="${esc(v)}" data-g="${esc(g)}">Quitar</button></div>` : ''; };
function drawOdds() {
  const L = odds(); sheet(`${head('Precios raros')}${L.length ? `<p>${L.length === 1 ? 'Esta carta tiene' : `Estas ${L.length} cartas tienen`} un precio que no calza con el de otras tiendas. No ${L.length === 1 ? 'la sumo' : 'las sumo'} a tu total hasta que elijas.</p>${L.slice(0, 30).map(i => { const [v, g] = i.s.split('|'); return `<section class="odr"><button class="odp" data-a="card" data-c="${esc(i.c)}" data-st="${esc(i.s)}" aria-label="Ver ${esc(nameOf(i.c))}">${pic(i.c, 0, g, v)}</button><div><strong>${esc(nameOf(i.c))}</strong><small>${esc(setLine(i.c))} · ${esc(stName(i.c, i.s))}</small>${oddRow(i.c, v, g, i.odd)}</div></section>`; }).join('')}${L.length > 30 ? `<p class="dim">Al resolver estas verás ${L.length - 30} más.</p>` : ''}` : '<p>No hay precios raros. Todo calza entre las tiendas.</p>'}<button class="pri big1" data-a="close">Listo</button>`);
}
const oddPut = (e, x, msg) => { const g = isJa(e.c) ? 'ja' : e.g, y = $('#sheet').scrollTop; put({ id: `odd:${e.c}|${e.v || ''}|${g || ''}`, type: 'odd', ...x }, msg); if (cur?.k === 'card') drawCard(); else if (cur?.k === 'odds') drawOdds(); $('#sheet').scrollTop = y; };
const ODD = { odds: () => { cur = { k: 'odds' }; drawOdds(); $('#sheet').scrollTop = 0; }, oddsrc: e => oddPut(e, { src: e.k }, `Uso el precio de ${ODDN[e.k]}`), oddok: e => oddPut(e, { ok: price(e.c, e.v, e.g), cur: conf().cur }, 'Precio aceptado'), oddno: e => oddPut(e, { del: 1 }) };
