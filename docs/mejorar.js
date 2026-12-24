'use strict';
/* Qué cambiar en tu mazo: lo compara con las listas de torneo que más se le parecen (docs/listas.json). Se carga antes que app.js. */
let winL = null, winP = null; // [{ p: puesto, n: jugadores, d: fecha, m: Map nombre -> { c, q } }]
const byNm = l => { const m = new Map(); for (const [c, q] of l) if (byId.has(c)) { const k = same(c), o = m.get(k); if (o) o.q += q; else m.set(k, { c, q }); } return m; };
function loadWin() {
  if (winL) return Promise.resolve(winL); return winP ||= (async () => {
    const j = await getJson('listas.json').then(x => { if (x?.l) kvSet('listas', x); return x; }).catch(() => kvGet('listas')); winP = null; if (!j?.l) return null;
    const L = j.l.map(([p, n, d, ...r]) => ({ p, n, d, m: byNm(r.flatMap((x, i) => i % 2 ? [] : [[j.c[x], r[i + 1]]])) })); for (const d of rec30.live?.decks || []) L.push({ p: d.src[1], n: d.src[2], d: d.src[3], m: byNm(d.l) });
    return winL = L;
  })();
}
function likeMine(M) { // las 12 más parecidas: cuentan los Pokémon el doble y las energías básicas nada
  const w = k => { const c = M.get(k).c; return basicE(c) ? 0 : kindOf(c) === 'Pokemon' ? 2 : 1; }, W = new Map([...M.keys()].map(k => [k, w(k)])); let tot = 0; for (const [k, x] of M) tot += x.q * W.get(k); if (!tot) return [];
  const l = winL.map(d => { let s = 0, p = 0; for (const [k, x] of M) { const v = Math.min(x.q, d.m.get(k)?.q || 0) * W.get(k); s += v; if (W.get(k) === 2) p += v; } return { d, s: s / tot, p }; }).filter(x => x.p > 0).sort((a, b) => b.s - a.s || a.d.p / a.d.n - b.d.p / b.d.n);
  return l.length && l[0].s >= .35 ? l.filter(x => x.s >= l[0].s * .75).slice(0, 12) : [];
}
const isAce = c => rars[byId.get(c)?.ra] === 'ACE SPEC Rare';
function advise(lines) { // { near, fit, swaps: [{ in: {c,q,has}|null, out: [{c,q}], why }] }
  const M = byNm(lines.filter(l => l.c).map(l => [l.c, l.q])), near = likeMine(M); if (near.length < 3) return null; const N = near.length, add = [], cut = [], own = owned(), size = lines.reduce((s, l) => s + l.q, 0);
  const names = new Set([...M.keys(), ...near.flatMap(x => [...x.d.m.keys()])]), info = new Map(); let fit = 0;
  for (const k of names) {
    const mine = M.get(k)?.q || 0, qs = near.map(x => x.d.m.get(k)?.q || 0).sort((a, b) => a - b), med = qs[(N - 1) >> 1], up = qs.filter(q => q > mine).length, dn = qs.filter(q => q < mine).length, use = qs.filter(Boolean).length, c = M.get(k)?.c || near.find(x => x.d.m.has(k)).d.m.get(k).c;
    info.set(k, { use, med }); fit += Math.min(mine, med); if (up / N >= .6 && med > mine) add.push({ k, c, q: med - mine, v: up / N + (mine ? 0 : .02), kind: kindOf(c) }); if (dn / N >= .6 && mine > med) cut.push({ k, c, q: mine - med, v: dn / N, kind: kindOf(c) });
  }
  add.sort((a, b) => b.v - a.v || b.q - a.q); cut.sort((a, b) => b.v - a.v || b.q - a.q); const aces = add.filter(x => isAce(x.c)).slice(1); for (const x of aces) add.splice(add.indexOf(x), 1);
  const myAce = [...M.values()].find(x => isAce(x.c)), G = []; // primero lo que ya tienes
  for (const x of add) { const spare = Math.max(0, (own.get(x.k) || 0) - (M.get(x.k)?.q || 0)), a = Math.min(spare, x.q); if (a) G.push({ ...x, q: a, has: true }); if (x.q - a) G.push({ ...x, q: x.q - a, has: false }); }
  G.sort((a, b) => b.has - a.has || b.v - a.v); let gap = 60 - size; const swaps = [], say = (k, q) => { const i = info.get(k); return i.use === 0 ? `Ninguna de las ${N} lo lleva` : i.med ? `${i.use === N ? `Las ${N} lo llevan` : `${i.use} de ${N} lo llevan`}, lo normal ${i.med === 1 ? 'es' : 'son'}\u00a0${i.med}` : `Solo ${i.use} de ${N} lo ${i.use === 1 ? 'lleva' : 'llevan'}`; };
  const take = (n, x) => { const out = []; while (n) { const ace = isAce(x?.c) && myAce && cut.find(y => y.q && isAce(y.c)), y = ace || cut.find(y => y.q && y.kind === x?.kind) || cut.find(y => y.q); if (!y) break; const t = Math.min(n, y.q); y.q -= t; n -= t; out.push({ c: y.c, k: y.k, q: t, why: say(y.k) }); } return out; };
  while (gap < 0) { const out = take(1, null); if (!out.length) break; const o = swaps.find(s => s.out[0].k === out[0].k); if (o) o.out[0].q++; else swaps.push({ in: null, out }); gap++; }
  for (const x of G) { if (isAce(x.c) && myAce && !cut.some(y => y.q && isAce(y.c))) continue; const fr = Math.min(Math.max(0, gap), x.q); gap -= fr; const out = take(x.q - fr, x), q = fr + out.reduce((s, o) => s + o.q, 0); if (q) swaps.push({ in: { c: x.c, k: x.k, q, has: x.has, why: say(x.k) }, out }); }
  return { near, N, fit, size, swaps: swaps.slice(0, 10) };
}
function applySwaps(lines, S) {
  const L = structuredClone(lines), drop = (k, q) => { for (const l of L.filter(l => l.c && same(l.c) === k).reverse()) { const t = Math.min(q, l.q); l.q -= t; q -= t; } };
  for (const s of S) { for (const o of s.out) drop(o.k, o.q); if (s.in) { const x = L.find(l => l.c && l.q > 0 && same(l.c) === s.in.k); if (x) x.q += s.in.q; else L.push({ c: s.in.c, q: s.in.q }); } } return L.filter(l => l.q > 0);
}
async function betterSheet(id) {
  const back = cur?.k === 'deck' && !cur.meta ? cur : null, r = back ? back.r : recs.get(id); if (!r) return; cur = { k: 'better', r, back, on: new Set() }; const me = cur; sheet(`${head('Qué cambiar')}<p class="dim">Buscando listas de torneo parecidas…</p>`); $('#sheet').scrollTop = 0;
  const ok = await loadWin(); if (cur !== me) return; if (!ok) return sheet(`${head('Qué cambiar')}<p>No pude cargar las listas de torneo. Revisa tu conexión y vuelve a intentarlo.</p><button class="pri" data-a="better" data-id="${esc(r.id)}">Intentar otra vez</button>`);
  cur.a = advise(r.lines); drawBetter();
}
function drawBetter() {
  const { r, a, on } = cur, bk1 = `<button data-a="btback">Volver al mazo</button>`, top = `${head('Qué cambiar')}<p class="btn0"><strong>${esc(r.name || 'Tu mazo')}</strong></p>${banner(artDeck(r))}`;
  if (!a) return sheet(`${top}<p>${r.lines.filter(l => l.c).reduce((s, l) => s + l.q, 0) < 12 ? 'Agrega más cartas al mazo para poder compararlo.' : 'No encontré mazos de torneo parecidos al tuyo. Puede ser una idea propia, o tener cartas fuera del formato Estándar.'}</p>${bk1}`);
  const b = a.near.map(x => x.d).sort((x, y) => x.p / x.n - y.p / y.n)[0], S = a.swaps, has = S.filter(s => !s.in || s.in.has), miss = S.filter(s => s.in && !s.in.has), n = on.size, card = (x, t) => `<div class="btc ${t}">${pic(x.c)}<div><small>${t === 'si' ? 'Pon' : 'Saca'} ${x.q}</small><strong>${esc(nameOf(x.c))}</strong><small>${x.why}</small>${t === 'si' && !x.has ? `<small class="loss">Te falta${x.q > 1 ? 'n ' + x.q : ''} · ${money(price(x.c, ''))} c/u</small>` : ''}</div></div>`;
  const row = s => { const i = S.indexOf(s), y = on.has(i); return `<button class="btr${y ? ' on' : ''}" data-a="btsel" data-i="${i}" aria-pressed="${y}"><div class="bts">${s.out.map(o => card(o, 'no')).join('')}${s.in ? card(s.in, 'si') : ''}</div><em aria-hidden="true">${y ? '✓' : ''}</em></button>`; };
  sheet(`${top}<p>Lo comparé con las ${a.N} listas de torneo que más se le parecen. La mejor salió ${b.p}.º de ${b.n.toLocaleString('es-CL')} el ${esc(fecha(b.d))}.</p>
  <div class="gdn"><b class="num">${a.fit} de tus ${a.size} cartas coinciden</b></div><div class="bar2"><i style="width:${a.fit / Math.max(60, a.size) * 100}%"></i></div>
  ${S.length ? `<p class="dim">Toca los cambios que quieras hacer. Son lo más común en esas listas, no una regla: si una carta te funciona, déjala.</p>${has.length ? `<h2>Con lo que ya tienes</h2>${has.map(row).join('')}` : ''}${miss.length ? `<h2>Si consigues estas</h2>${miss.map(row).join('')}` : ''}` : '<div class="gdok"><b aria-hidden="true">✓</b><h2>Tu mazo está al día</h2><p class="dim">Lleva lo mismo que casi todas las listas parecidas.</p></div>'}
  ${S.length ? `<div class="gdb two"><button data-a="btback">Volver</button><button class="pri" data-a="btgo"${n ? '' : ' disabled'}>${n ? `Hacer ${n} ${n === 1 ? 'cambio' : 'cambios'}` : 'Elige un cambio'}</button></div>` : bk1}`);
}
const toDeck = (r, back) => { if (back) { cur = back; cur.r = r; drawDeck(); } else openDeck(r.id); $('#sheet').scrollTop = 0; };
const BETTER = {
  better: e => { if (cur?.k === 'deck') pull(); betterSheet(e.id); }, btback: () => toDeck(cur.r, cur.back), btsel: e => { const i = +e.i; if (!cur.on.delete(i)) cur.on.add(i); drawBetter(); },
  btgo: () => { const { r, a, on, back } = cur, old = recs.get(r.id), S = [...on].map(i => a.swaps[i]), nr = { ...structuredClone(r), lines: applySwaps(r.lines, S) }, t = `${S.length} ${S.length === 1 ? 'cambio hecho' : 'cambios hechos'}`, live = old && !old.del;
    if (live) put(nr); toDeck(structuredClone(nr), back); toast(live ? t : t + '. Falta guardar el mazo.', () => { if (live) put({ ...old }); if (cur?.k === 'deck' && cur.r.id === r.id) { cur.r = structuredClone(r); drawDeck(); } }); },
  betterlist: () => { const D = all('deck').filter(d => (d.lines || []).some(l => l.c)).sort((a, b) => a.name.localeCompare(b.name)); if (D.length === 1) return betterSheet(D[0].id); cur = { k: 'betl' }; sheet(`${head('Mejorar un mazo')}${D.length ? `<p class="dim">Elige cuál quieres comparar con las listas de torneo.</p>${D.map(d => `<button class="vsr" data-a="better" data-id="${esc(d.id)}">${dart(artDeck(d).slice(0, 1)) || '<span class="das"><i class="da"></i></span>'}<span><strong>${esc(d.name)}</strong></span></button>`).join('')}` : '<p>Primero guarda un mazo. Puedes partir de uno recomendado.</p><button class="pri" data-a="go" data-v="decks:meta">Ver recomendados</button>'}`); },
};
