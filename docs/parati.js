'use strict';
/* Mazos para ti: qué mazo de torneo conviene armar con las cartas que ya tengo. Se carga antes que app.js. Usa loadWin y byNm de mejorar.js. */
let ptG = null, ptKey = '', ptFail = false; // [{ id, name, c, L: [listas], live, net, pw }], una entrada por tipo de mazo
const ptW = c => basicE(c) ? 0 : kindOf(c) === 'Pokemon' ? 2 : 1, isEx = c => / ex$/i.test(byId.get(c)?.en || '');
function ptGroups() { // junta cada lista con el mazo recomendado al que más se parece; las que no calzan van por su Pokémon principal
  const k = `${winL.length}|${rec30.at}|${catAt}|${cards.length}`; if (ptG && ptKey === k) return ptG; const m = new Map();
  const base = (d, i, f) => { const id = norm(d.name).trim(), g = m.get(id) || { id, name: d.name, c: d.c, L: [], M: [] }; g[f] = i + 1; if (f === 'net') g.w = d.w; const x = { m: byNm(d.l), p: d.src[1], n: d.src[2], d: d.src[3], t: d.src[4] || '', u: d.src[0] }; g.L.push(x); g.M.push(x.m); m.set(id, g); };
  (rec30.live?.decks || []).forEach((d, i) => base(d, i, 'live')); rec30.decks.forEach((d, i) => base(d, i, 'net'));
  const known = [...m.values()], own = new Map();
  for (const x of winL) {
    let tot = 0, best = null, bs = 0; for (const o of x.m.values()) tot += o.q * ptW(o.c); if (!tot) continue;
    for (const g of known) for (const M of g.M) { let s = 0; for (const [k, o] of x.m) { const y = M.get(k); if (y) s += Math.min(o.q, y.q) * ptW(o.c); } if (s > bs) { bs = s; best = g; } }
    if (bs / tot >= .55) { best.L.push(x); continue; }
    const P = [...x.m.values()].filter(o => kindOf(o.c) === 'Pokemon').sort((a, b) => isEx(b.c) - isEx(a.c) || b.q - a.q)[0]; if (!P) continue;
    const name = byId.get(P.c).en.replace(/ ex$/i, ''), id = 'x ' + norm(name).trim(), g = own.get(id) || { id, name, c: P.c, L: [], M: [] }; g.L.push(x); own.set(id, g);
  }
  for (const g of own.values()) if (!m.has(g.id.slice(2))) m.set(g.id, g);
  const pt = i => i ? 1 - (i - 1) / 30 : 0; for (const g of m.values()) g.pw = g.live || g.net ? .6 * pt(g.live) + .4 * pt(g.net) : 0;
  for (const g of m.values()) { const r = x => x.p / x.n, ok = g.L.filter(x => x.p <= Math.max(8, x.n * .15)); g.L = ok.length ? ok : g.L.sort((a, b) => r(a) - r(b)).slice(0, 1); } // solo las que quedaron arriba
  ptKey = k; return ptG = [...m.values()].filter(g => g.live || g.net || g.L[0].p <= Math.max(8, g.L[0].n * .15));
}
const ptPrice = c => { const p = price(c, ''); if (p != null) return p; const u = bulkUsd(c); return u ? convert(u, 'USD') : null; };
function ptOwn() { // las que sirven en Estándar: no cuentan las ediciones que ya no son legales ni las japonesas
  const ok = new Map(), no = new Map(); for (const [c, o] of stock()) if (o.total > 0 && byId.has(c)) { const m = isJa(c) || rotOf(c) === 'old' ? no : ok, k = same(c); m.set(k, (m.get(k) || 0) + o.total); } return { ok, no };
}
function ptFit(x, own, P) { // qué tengo y qué falta de una lista
  let has = 0, n = 0, miss = 0, cost = 0, val = 0, used = 0, en = 0, noP = 0; const need = [], got = [];
  for (const [k, o] of x.m) {
    const h = Math.min(o.q, own.ok.get(k) || 0), f = o.q - h; if (basicE(o.c)) { en += f; continue; } if (!P.has(o.c)) P.set(o.c, ptPrice(o.c)); const p = P.get(o.c);
    n += o.q; has += h; miss += f; val += (p || 0) * o.q; cost += (p || 0) * f; used += (p || 0) * h; if (f) { need.push({ k, c: o.c, q: f, h, p }); if (p == null) noP += f; } if (h) got.push({ k, c: o.c, q: h, p });
  }
  return { x, n, has, miss, cost, val, used, en, noP, need, got };
}
function ptAll() { // cada tipo de mazo con su lista más barata de completar
  const own = ptOwn(), P = new Map(), top = convert(35000, 'CLP') || 1;
  return ptGroups().map(g => { const f = g.L.map(x => ptFit(x, own, P)).sort((a, b) => a.noP - b.noP || a.cost - b.cost || a.miss - b.miss || a.x.p / a.x.n - b.x.p / b.x.n)[0]; return { g, ...f, v: .45 * g.pw + .3 * (f.val ? f.used / f.val : 0) + .1 * f.has / f.n + .25 * Math.exp(-f.cost / top) }; });
}
const ptWhere = g => g.live && (!g.net || g.live <= g.net) ? `N.º ${g.live} en torneos presenciales` : g.net ? `N.º ${g.net} en torneos en línea` : 'Poco visto, puede sorprender';
const ptMiss = f => f.miss ? `Te falta${f.miss === 1 ? '' : 'n'} ${nCards(f.miss)} · ${money(f.cost)}` : 'Tienes todas las cartas';
const ptArt = f => artMeta({ name: f.g.name, c: f.g.c, l: [...f.x.m.values()].map(o => [o.c, o.q]) });
const ptBar = f => `<div class="bar2" aria-hidden="true"><i style="width:${f.has / f.n * 100}%"></i></div>`;
const ptPals = f => { const n = f.miss && amNet.am.length ? needPals(f.need).n : 0; return n ? `<small class="num win">${n === 1 ? 'Una la tiene un amigo' : `${n} las tienen tus amigos`}</small>` : ''; };
const ptRow = (f, t) => `<button class="vsr ptr" data-a="ptopen" data-id="${esc(f.g.id)}">${dart(ptArt(f).slice(0, 1)) || '<span class="das"><i class="da"></i></span>'}<span><strong>${esc(f.g.name)}</strong><small>${t || ptWhere(f.g)}</small><small class="num ${f.miss ? '' : 'win'}">${ptMiss(f)}</small>${ptPals(f)}${ptBar(f)}</span></button>`;
const ptCash = () => { const c = conf().cur, s = c === 'CLP' ? [10000, 20000, 40000] : [10, 20, 40], [v, u] = (ls.get('ptb') || '').split('|'); return { s, v: u === c && +v > 0 ? +v : s[1] }; };
function paraHtml() {
  if (!cards.length) return empty('Cargando el catálogo…');
  if (!winL) { if (ptFail) return empty('No pude cargar las listas de torneo. Revisa tu conexión.', '<button data-a="ptload">Intentar otra vez</button>'); ptLoad(); return '<p class="dim" role="status">Comparando tus cartas con los mazos de torneo…</p>'; }
  const A = ptAll().filter(f => f.n), any = A.some(f => f.has), seen = new Set(), take = (l, n) => l.filter(f => !seen.has(f.g.id)).slice(0, n).map(f => { seen.add(f.g.id); return f; });
  const best = take(A.filter(f => !f.noP).sort((a, b) => b.v - a.v), 1)[0]; if (!best) return empty('Todavía no hay mazos de torneo para comparar.');
  const now = take(A.filter(f => f.miss <= 4).sort((a, b) => a.miss - b.miss || b.g.pw - a.g.pw), 4), mine = take(A.filter(f => f.got.some(o => kindOf(o.c) === 'Pokemon' && o.p > 0)).sort((a, b) => b.used - a.used || b.g.pw - a.g.pw), 4);
  const B = ptCash(), fits = A.filter(f => !f.noP && f.cost <= B.v).sort((a, b) => b.g.pw - a.g.pw || a.cost - b.cost), cheap = A.filter(f => !f.noP).sort((a, b) => a.cost - b.cost)[0], star = f => f.got.slice().sort((a, b) => (kindOf(b.c) === 'Pokemon') - (kindOf(a.c) === 'Pokemon') || (b.p || 0) - (a.p || 0)).slice(0, 2).map(o => esc(nameOf(o.c))).join(' y ');
  return `${any ? '' : '<div class="note"><span>Todavía no tienes cartas de estos mazos. Por ahora te muestro los que más convienen para empezar; mientras más cartas agregues, mejor calzarán contigo.</span></div>'}
  <h2>${any ? 'El que más te conviene' : 'Para empezar'}</h2><div class="deck meta ptb"><button class="mt" data-a="ptopen" data-id="${esc(best.g.id)}">${banner(ptArt(best))}<span><strong>${esc(best.g.name)}</strong><span>${ptWhere(best.g)}</span><span class="num">${best.has ? `Ya tienes ${best.has} de ${best.n} cartas` : `Son ${best.n} cartas, más energías`}</span>${ptPals(best)}</span></button>${ptBar(best)}<button class="pri" data-a="ptopen" data-id="${esc(best.g.id)}">${best.miss ? `Ver qué falta · ${money(best.cost)}` : 'Tienes todo: ver la lista'}</button></div>
  <div class="ptc"><section>${now.length ? `<h2>Para jugar ya</h2>${now.map(f => ptRow(f)).join('')}` : ''}${mine.length ? `<h2>Con tus mejores cartas</h2>${mine.map(f => ptRow(f, `Usa tu ${star(f)}`)).join('')}` : ''}</section>
  <section><h2>Con tu plata</h2><div class="chips" role="group" aria-label="Cuánto quieres gastar">${B.s.map(n => `<button data-a="ptcash" data-v="${n}" class="${n === B.v ? 'on' : ''}" aria-pressed="${n === B.v}">${money(n)}</button>`).join('')}</div><label>Otro monto (${esc(conf().cur)})<input id="ptb" type="number" inputmode="numeric" min="1" value="${B.s.includes(B.v) ? '' : B.v}" placeholder="Ej.: ${B.s[1] * 1.5}"></label>
  ${fits.length ? `<p class="num">${fits.length === 1 ? 'Puedes completar 1 mazo' : `Puedes completar ${fits.length} mazos`} con ${money(B.v)}. ${fits.length > 5 ? 'Estos son los más fuertes:' : ''}</p>${fits.slice(0, 5).map(f => ptRow(f)).join('')}` : `<p class="num">Con ${money(B.v)} todavía no alcanzas a completar uno. El más barato te sale ${money(cheap.cost)}:</p>${ptRow(cheap)}`}</section></div>
  <p class="dim">Comparé tus cartas con ${A.reduce((s, f) => s + f.g.L.length, 0)} listas que quedaron arriba en torneos de <a href="https://limitlesstcg.com" target="_blank" rel="noopener">Limitless</a>, formato Estándar. De cada mazo elijo la que te sale más barata. Cuento las cartas por nombre y dejo fuera las japonesas y las que ya no son legales. Los precios son de cartas sueltas, sin envío ni energías básicas.</p>`;
}
const ptShow = () => { if (tab === 'decks' && dsub === 'para') render(); }, ptLoad = () => { ptFail = false; loadWin().then(ok => { ptFail = !ok; ptShow(); }).catch(() => { ptFail = true; ptShow(); }); };
const ptBy = id => ptAll().find(f => f.g.id === id), ptFrom = g => 'pt:' + g.id;
const ptDeck = f => ({ id: uid(), type: 'deck', name: all('deck').some(r => r.name === f.g.name) ? `${f.g.name} (para mí)` : f.g.name, lines: [...f.x.m.values()].map(o => ({ c: o.c, q: o.q })), from: ptFrom(f.g) });
function drawPt() {
  const f = cur.f = ptBy(cur.id); if (!f) return close(); const { g, x } = f, no = ptOwn().no, F = amNet.am.length ? needPals(f.need) : { n: 0, by: [] }, by = (a, b) => (b.p || 0) * b.q - (a.p || 0) * a.q, S = saved(ptFrom(g)), odd = f.need.some(o => no.has(o.k));
  const row = (o, miss) => `<div class="row">${pic(o.c)}<button class="t" data-a="card" data-c="${esc(o.c)}">${esc(nameOf(o.c))}<small class="num">${miss ? `${o.q === 1 ? 'Falta 1' : `Faltan ${o.q}`}${o.h ? `, tienes ${o.h}` : ''}` : `Tienes ${o.q}`}</small>${miss && no.has(o.k) ? '<small class="loss">La tuya no sirve en torneos</small>' : ''}${miss && amNet.am.length && netHas(o.k).length ? `<small class="win">La tiene ${esc(netHas(o.k).map(x => amName(x.id)).join(' y '))}</small>` : ''}</button><b class="num">${miss ? o.p == null ? '—' : money(o.p * o.q) : ''}</b></div>`;
  sheet(`${head(g.name)}${banner(ptArt(f))}<p>${ptWhere(g)}. Esta lista salió ${x.p}.º de ${x.n.toLocaleString('es-CL')}${x.t ? ` en ${esc(x.t)}` : ' en un torneo en línea'}, el ${esc(fecha(x.d))}.</p>
  <div class="hv ${f.miss ? 'mid' : 'ok'}"><strong>${f.miss ? `Ya tienes ${f.has} de ${f.n}` : 'Tienes todas las cartas'}</strong><span class="num">${f.miss ? `${ptMiss(f)}.` : 'Puedes armarlo ahora.'}${f.en ? ` Además necesitas ${f.en} ${f.en === 1 ? 'energía básica' : 'energías básicas'}.` : ''}</span></div>${ptBar(f)}
  <div class="two">${S ? `<button class="pri" data-a="deck" data-id="${esc(S.id)}">Ver en mis mazos</button>` : '<button class="pri" data-a="ptadd">Agregar a mis mazos</button>'}${f.miss ? '<button data-a="ptwish">Anotar lo que falta en Busco</button>' : ''}<button data-a="ptlist">Ver la lista completa</button></div>
  ${F.n ? `<div class="pale"><h2>Tus amigos tienen ${F.n} de las ${f.miss} que faltan</h2><p>Pídeselas prestadas para armar este mazo.</p>${F.by.slice(0, 5).map(([id, n]) => `<button class="big1" data-a="ptpal" data-id="${esc(id)}">Pedir ${n} a ${esc(amName(id))}</button>`).join('')}</div>` : ''}
  ${f.miss ? `<h2>Lo que te falta</h2>${f.need.sort(by).map(o => row(o, 1)).join('')}` : ''}${f.got.length ? `<h2>Lo que ya tienes</h2>${f.got.sort(by).map(o => row(o)).join('')}` : ''}
  <p class="dim">Cuento las cartas por nombre: antes de un torneo revisa que tu Pokémon tenga los mismos ataques que el de la lista.${odd ? ' Las japonesas y las que ya no son legales no se cuentan.' : ''}${f.noP ? ` ${f.noP === 1 ? 'Una carta no tiene' : `${f.noP} cartas no tienen`} precio conocido y no se ${f.noP === 1 ? 'suma' : 'suman'}.` : ''}</p>`);
}
const PARATI = {
  ptload: () => { ptFail = false; render(); }, ptcash: e => { ls.set('ptb', `${e.v}|${conf().cur}`); render(); },
  ptopen: e => { cur = { k: 'pt', id: e.id }; drawPt(); $('#sheet').scrollTop = 0; for (const o of cur?.f?.need.slice(0, 30) || []) fetchPrice(o.c).catch(() => {}); },
  ptadd: () => { const r = ptDeck(cur.f); put(r, `${r.name} está en tus mazos`); reDraw(drawPt); },
  ptwish: () => { const l = cur.f.need.filter(o => !(recs.has('wish:' + o.c) && !recs.get('wish:' + o.c).del)); if (!l.length) return toast('Ya estaban todas en Busco'); putAll(l.map(o => ({ id: 'wish:' + o.c, type: 'wish', c: o.c, max: 0, cur: conf().cur })), `${nCards(l.length)} en Busco`); },
  ptlist: () => { const f = cur.f, r = ptDeck(f), x = f.x; cur = { k: 'deck', isNew: true, meta: { id: r.from, name: f.g.name, c: f.g.c, l: r.lines.map(l => [l.c, l.q]), src: [x.u || '', x.p, x.n, x.d, x.t || ''] }, r, q: { in: '' } }; drawDeck(); $('#sheet').scrollTop = 0; },
};
document.addEventListener('change', e => { if (e.target.id === 'ptb') { const n = Math.round(+e.target.value); if (n > 0) ACT.ptcash({ v: n }); } });
