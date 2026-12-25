'use strict';
/* Versiones de cada mazo: si cambias cartas después de jugar, la lista anterior queda guardada con sus resultados. Se carga antes que app.js.
   Mazo: v versión actual, vat desde cuándo, hist [{ v, at desde, to hasta, lines }]. Partida: dv versión con que se jugó (sin dv es la 0). */
const verKey = l => { const m = new Map(); for (const x of l || []) { const k = x.c ? same(x.c) : x.n; m.set(k, (m.get(k) || 0) + x.q); } return JSON.stringify([...m].sort((a, b) => a[0] < b[0] ? -1 : 1)); }, dvOf = x => x.dv || 0;
const verGames = (id, v) => all('game').filter(x => x.deck === id && dvOf(x) === v && !isBye(x));
function verPrep(r) { // pasa por aquí todo lo que se guarda
  if (r.del) return r; const old = recs.get(r.id);
  if (r.type === 'game') { const d = recs.get(r.deck); return d && (!old || old.del && r.dv == null || old.deck !== r.deck) && (d.v || r.dv != null || r.abv != null) ? { ...r, dv: r.abv ?? d.v ?? 0 } : r; }
  if (r.type !== 'deck' || !old || old.del) return r; const V = { v: old.v || 0, vat: old.vat || '', hist: old.hist || [] }, k = verKey(r.lines), put1 = x => { const y = { ...r, ...x }; if (!y.v && !y.hist.length) { delete y.v; delete y.vat; delete y.hist; } return y; };
  if (k === verKey(old.lines)) return put1(V); const G = verGames(old.id, V.v).length, now = { v: V.v, at: V.vat, to: today(), lines: old.lines }, back = V.hist.find(h => verKey(h.lines) === k);
  if (back) return put1({ v: back.v, vat: back.at, hist: [...G ? [now] : [], ...V.hist.filter(h => h !== back)] }); if (!G) return put1(V);
  return put1({ v: Math.max(V.v, ...V.hist.map(h => h.v)) + 1, vat: today(), hist: [now, ...V.hist].slice(0, 12) });
}
function verDiff(a, b) { // qué cambió de la lista a a la lista b
  const m = l => { const o = new Map(); for (const x of l) { const k = x.c ? same(x.c) : x.n, y = o.get(k); if (y) y.q += x.q; else o.set(k, { ...x }); } return o; }, A = m(a), B = m(b), add = [], cut = []; for (const k of new Set([...A.keys(), ...B.keys()])) { const d = (B.get(k)?.q || 0) - (A.get(k)?.q || 0), x = B.get(k) || A.get(k); if (d > 0) add.push({ ...x, q: d }); if (d < 0) cut.push({ ...x, q: -d }); } return { add, cut };
}
const verList = d => [{ v: d.v || 0, at: d.vat || '', lines: d.lines, now: true }, ...(d.hist || []).slice().sort((a, b) => b.v - a.v)].map(x => ({ ...x, t: tally(verGames(d.id, x.v)) }));
function verLine(d) { // resumen dentro del mazo
  const o = recs.get(d.id); if (!o?.hist?.length) return ''; const [a, b] = verList(o); return `<button class="vsc vrc" data-a="vers" data-id="${esc(o.id)}"><span><strong>Versiones de este mazo</strong><small class="num">Ahora ${a.t.n ? `${a.t.pct}% en ${a.t.n} ${a.t.n === 1 ? 'partida' : 'partidas'}` : 'sin partidas'} · antes ${b.t.pct}% en ${b.t.n}</small></span><b aria-hidden="true">›</b></button>`;
}
function verSay(L) { const [a, ...R] = L, b = R.find(x => x.t.n >= 5); if (!R.length) return ''; if (!b || a.t.n < 5) return a.t.n < 5 ? `Te ${5 - a.t.n === 1 ? 'falta 1 partida' : `faltan ${5 - a.t.n} partidas`} con la versión actual para empezar a comparar.` : 'La versión anterior tiene muy pocas partidas para comparar.'; const d = a.t.pct - b.t.pct, few = Math.min(a.t.n, b.t.n) < 15 ? ' Todavía son pocas partidas: tómalo como una pista.' : ''; return (Math.abs(d) < 5 ? 'Te va casi igual que antes.' : d > 0 ? `Vas mejor: ganas ${d} puntos más que con la versión ${b.v + 1}.` : `Vas peor: ganas ${-d} puntos menos que con la versión ${b.v + 1}.`) + few; }
function verSheet(id) {
  const d = recs.get(id), back = cur?.k === 'deck' && cur.r.id === id ? cur : cur?.k === 'vers' ? cur.back : null; if (!d) return; cur = { k: 'vers', id, back }; const L = verList(d), say = verSay(L), li = (l, s, c) => l.map(x => `<li class="${c}">${x.c ? pic(x.c) : ''}<span><b class="num">${s}${x.q}</b> ${esc(x.c ? nameOf(x.c) : x.n)}</span></li>`).join('');
  sheet(`${head('Versiones')}<p class="btn0"><strong>${esc(d.name)}</strong></p>${say ? `<p class="note"><span>${say}</span></p>` : '<p>Aún hay una sola versión. Cuando juegues con este mazo y después cambies cartas, guardaré la lista anterior con sus resultados.</p>'}
  ${L.map((x, i) => { const p = L[i + 1], D = p && verDiff(p.lines, x.lines); return `<section class="vrx${x.now ? ' now' : ''}"><div class="vrh"><div><h2>Versión ${x.v + 1}${x.now ? ' <span class="tag win">Actual</span>' : ''}</h2><small>${x.at ? `Desde el ${esc(fecha(x.at))}` : 'La primera'}${x.to ? ` hasta el ${esc(fecha(x.to))}` : ''}</small></div><b class="num">${x.t.n ? x.t.pct + '%' : '–'}</b></div>${x.t.n ? `${meter(x.t)}<small class="num">${x.t.w} ganadas, ${x.t.l} perdidas${x.t.t ? `, ${x.t.t} empates` : ''}</small>` : '<small>Sin partidas todavía</small>'}${D && (D.add.length || D.cut.length) ? `<ul class="vrd">${li(D.cut, '−', 'no')}${li(D.add, '+', 'si')}</ul>` : ''}${x.now ? '' : `<button data-a="verback" data-v="${x.v}">Volver a esta versión</button>`}</section>`; }).join('')}
  <button data-a="verclose">Volver al mazo</button>`);
}
const VERS = {
  vers: e => { if (cur?.k === 'deck') pull(); verSheet(e.id); $('#sheet').scrollTop = 0; }, verclose: () => { const { id, back } = cur; if (back) toDeck(back.r, back); else openDeck(id); },
  verback: e => { const d = recs.get(cur.id), h = d.hist.find(x => x.v === +e.v); if (!h) return; cur.back = null; put({ ...d, lines: structuredClone(h.lines) }, `Volviste a la versión ${h.v + 1}`); verSheet(d.id); $('#sheet').scrollTop = 0; },
};
