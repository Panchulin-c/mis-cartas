'use strict';
/* Metas por colección: cuánto falta, cuánto cuesta y qué comprar primero. Se carga antes que app.js. */
let bulk = { s: {} }; // precio de referencia de todas las cartas, en USD: ver precios.mjs
const bulkUsd = id => { const c = byId.get(id); return c && bulk.s[c.set.id]?.[c.l] || null; };
const goalId = s => 'goal:' + s, goalOf = s => { const r = recs.get(goalId(s)); return r && !r.del ? r : null; };
const inBase = c => /^\d+$/.test(c.num) && +c.num >= 1 && +c.num <= c.set.n; // las numeradas, sin secretas
const pctOf = (a, b) => a >= b ? 100 : Math.min(99, Math.floor(a / b * 100)), nCards = n => `${n.toLocaleString('es-CL')} ${n === 1 ? 'carta' : 'cartas'}`;
function goalStat(id, full) { // full: 0 numeradas, 1 con secretas, 2 todas las versiones
  if (isTh(id)) return themeStat(id); if (+full === 2) loadVb();
  const s = sets.find(s => s.id === id), L = cards.filter(c => c.set === s), B = L.filter(inBase), two = B.length > 0 && B.length < L.length, U = two && !full ? B : L, st = stock(), g = s?.ja ? 'ja' : M.g === 'ja' ? 'es' : M.g;
  const V = +full === 2 && verStat(L, st, g, vxOf(id)), miss = V ? V.miss : U.filter(c => !(st.get(c.id)?.total > 0)).map(c => ({ c, v: '', p: price(c.id, '', g) })), priced = miss.filter(x => x.p > 0).sort((a, b) => a.p - b.p || a.c.num.localeCompare(b.c.num, 'es', { numeric: true }));
  let sum = 0; const cum = priced.map(x => sum += x.p); return { s, U: V ? V.U : U, L, B, two, g, ver: V ? 1 : 0, got: (V ? V.U : U).length - miss.length, miss, priced, cum, sum, dup: L.reduce((n, c) => n + Math.max(0, (st.get(c.id)?.total || 0) - 1), 0) };
}
const goalK = G => Math.max(1, G.cum.filter(x => x <= G.sum * .2).length); // de entrada: lo que se consigue con la quinta parte del costo
function planHtml(G, k) {
  const n = Math.min(k, G.priced.length), cost = G.cum[n - 1] || 0, L = G.priced.slice(0, n), show = cur.more || L.length <= 10 ? L : L.slice(0, 8);
  return `<p class="gpl"><b class="num">${money(cost)}</b> por ${n === 1 ? 'la más barata' : `las ${n} más baratas`}<br><span>Llegas al <b class="num">${pctOf(G.got + n, G.U.length)}%</b> de la colección${n < G.priced.length ? `, con el ${Math.max(1, Math.round(cost / G.sum * 100))}% del costo total` : ''}.</span></p>
  <div class="bar2 dbl"><i style="width:${G.got / G.U.length * 100}%"></i><u style="width:${n / G.U.length * 100}%"></u></div>
  <div class="two"><button class="pri" data-a="goalwish">Anotar ${n === 1 ? 'esta' : `estas ${n}`} en Busco</button><button data-a="goalshare">Compartir lista</button></div>
  ${show.map(x => goalRow(x, G)).join('')}${L.length > show.length ? `<div class="tools"><button data-a="goalmore">Ver las ${L.length}</button></div>` : ''}`;
}
const goalRow = (x, G) => `<div class="row">${pic(x.c.id, 0, G.g)}<button class="t" data-a="card" data-c="${esc(x.c.id)}">${esc(x.c.es)}<small class="num">${esc(code(x.c))}${G.s.th ? ' · ' + esc(x.c.set.es) : ''}${G.ver ? ' · ' + esc(vName(x.c.id, x.v)) : rarOf(x.c) ? ' · ' + esc(rarOf(x.c)) : ''}</small></button><b class="num">${money(x.p)}</b><button class="plus" data-a="tap" data-d="1" data-st="${esc(G.ver || G.s.g ? sk({ c: x.c.id, v: x.v, g: G.s.g || (M.g === 'ja' ? 'es' : M.g), k: M.k }) : modeFor(x.c.id))}" data-c="${esc(x.c.id)}" aria-label="Ya tengo ${esc(x.c.es)}">+</button></div>`;
let gstat = null;
function drawGoal() {
  const o = cur, on = goalOf(o.s), G = gstat = goalStat(o.s, o.all), left = G.miss.length, noP = left - G.priced.length; if (o.n == null || o.n > G.priced.length) o.n = Math.min(o.n ?? goalK(G), G.priced.length);
  const topN = G.priced.slice(-3).reverse(), big = topN.reduce((a, x) => a + x.p, 0), W = G.ver ? 'versiones' : 'cartas', seg = G.s.th ? G.s.id.startsWith('th:p') ? thLang(G) : '' : `<div class="seg" role="group" aria-label="Qué cartas cuentan">${[[0, G.two ? 'Numeradas' : 'Cada carta', G.two ? G.B.length : G.L.length], ...G.two ? [[1, 'Con secretas', G.L.length]] : [], [2, 'Cada versión', G.ver ? G.U.length : '']].map(([v, t, n]) => `<button data-a="goalall" data-v="${v}" class="${+(o.all || 0) === v ? 'on' : ''}" aria-pressed="${+(o.all || 0) === v}">${t}${n ? `<small class="num">${n}</small>` : ''}</button>`).join('')}</div>${G.ver ? vxChips(G) : ''}`;
  sheet(`${head(`Completar ${G.s.es}`)}${seg}
  <div class="gtop"><span class="exl">${goalPic(G.s)}</span><div><h1 class="num">${!left ? '¡Completa!' : G.priced.length ? money(G.sum) : 'Sin precio'}</h1><p>${left && !G.priced.length ? `Te faltan ${left} ${W}` : left ? left === 1 ? `cuesta la ${G.ver ? 'versión' : 'carta'} que te falta` : `cuestan las ${left.toLocaleString('es-CL')} ${W} que te faltan` : `Tienes las ${G.U.length} ${W}`}<br><span class="dim num">Tienes ${G.got} de ${G.U.length}</span></p></div></div>
  <button class="${on ? '' : 'pri '}big1" data-a="goalset">${on ? 'Quitar de mis metas' : 'Fijar como meta'}</button>
  ${G.priced.length ? `<h2>Qué comprar primero</h2><input type="range" id="goaln" min="1" max="${G.priced.length}" value="${o.n}" aria-label="Cuántas cartas comprar, de la más barata a la más cara"><div id="goalp">${planHtml(G, o.n)}</div>
  ${G.priced.length > 6 ? `<h2>Las más caras</h2><p class="dim">Estas ${topN.length} son el ${Math.round(big / G.sum * 100)}% del costo. Conviene dejarlas para el final o buscarlas en cambios.</p>${topN.map(x => goalRow(x, G)).join('')}` : ''}` : left ? '<p>Todavía no tengo precios de esta colección.</p>' : ''}
  ${G.s.th ? thGal(G) : ''}${G.dup ? `<p class="note"><span>Tienes ${G.dup} ${G.dup === 1 ? 'repetida' : 'repetidas'} de esta colección para cambiar.</span></p>` : ''}
  <p class="dim">Precio de referencia de cartas sueltas${G.ver ? '' : ' en versión normal'}, sin envío.${noP ? ` ${noP === 1 ? `Una ${G.ver ? 'versión' : 'carta'} no tiene` : `${noP} ${W} no tienen`} precio conocido y no ${noP === 1 ? 'está sumada' : 'están sumadas'}.` : ''}</p>`);
}
function goalBtn(s) { // en la portada de una expansión
  if (!bulk.s[s.id] && !goalOf(s.id)) return ''; const r = goalOf(s.id), G = goalStat(s.id, r?.all); return `<button class="gbt" data-a="goal" data-v="${esc(s.id)}"><span><strong>${G.miss.length ? G.priced.length ? `Completarla cuesta ${money(G.sum)}` : 'Completar esta colección' : '¡La tienes completa!'}</strong><small>${G.miss.length ? `${G.miss.length === 1 ? `Te falta 1 ${G.ver ? 'versión' : 'carta'}` : `Te faltan ${G.miss.length} ${G.ver ? 'versiones' : 'cartas'}`}${G.two && !r?.all ? ' numeradas' : ''}. Mira qué comprar primero` : 'Mira las secretas que te quedan'}</small></span><b aria-hidden="true">›</b></button>`;
}
function goalsHtml() { // en Inicio
  if (!cards.length) return ''; const R = all('goal').filter(goalOk); let tip = '';
  if (!R.length) { const st = stock(), n = new Map(); for (const [id, o] of st) { const c = byId.get(id); if (o.total > 0 && c && inBase(c) && bulk.s[c.set.id]) n.set(c.set, (n.get(c.set) || 0) + 1); } const b = [...n].filter(([s, k]) => k >= 8 && k / s.n >= .1).sort((a, b) => b[1] / b[0].n - a[1] / a[0].n)[0]; if (!b) return ''; tip = b[0].id; }
  const l = (tip ? [{ s: tip }] : R).map(r => ({ r, G: goalStat(r.s, r.all) })).sort((a, b) => b.G.got / b.G.U.length - a.G.got / a.G.U.length);
  return `<div class="hdh"><h2>${tip ? 'La colección que llevas más avanzada' : 'Mis metas'}</h2><button class="link" data-a="themes">Por tema</button></div><div class="gls">${l.map(({ r, G }) => goalLine(r.s, G)).join('')}</div>`;
}
const GOAL = {
  goal: e => { const r = goalOf(e.v); cur = { k: 'goal', s: e.v, all: +(r?.all || 0) }; drawGoal(); }, goalall: e => { cur.all = +e.v; cur.n = null; cur.more = false; const r = goalOf(cur.s); if (r) put({ ...r, all: cur.all }); drawGoal(); },
  goalset: () => { const r = goalOf(cur.s); put(r ? { ...r, del: 1 } : { id: goalId(cur.s), type: 'goal', s: cur.s, all: +(cur.all || 0), ...cur.vx ? { vx: cur.vx } : {} }, r ? 'Quitada de tus metas' : 'Meta guardada. La verás en Inicio.'); const h = recs.get('pref:home'); if (!r && h && !h.del && !h.l.includes('goals')) put({ ...h, l: [...h.l, 'goals'] }); drawGoal(); }, goalmore: () => { cur.more = true; $('#goalp').innerHTML = planHtml(gstat, cur.n); },
  goalwish: () => { const one = new Set(), l = gstat.priced.slice(0, cur.n).filter(x => !one.has(x.c.id) && one.add(x.c.id) && !(recs.has('wish:' + x.c.id) && !recs.get('wish:' + x.c.id).del)); if (!l.length) return toast('Ya estaban todas en Busco'); putAll(l.map(x => ({ id: 'wish:' + x.c.id, type: 'wish', c: x.c.id, v: x.v || '', max: 0, cur: conf().cur })), `${nCards(l.length)} en Busco`); },
  goalshare: () => { const l = gstat.priced.slice(0, cur.n); shareText(`Busco de ${gstat.s.es}`, `Busco estas cartas de ${gstat.s.es}:\n${l.slice().sort((a, b) => a.c.num.localeCompare(b.c.num, 'es', { numeric: true })).map(x => `${code(x.c)} ${x.c.es}${gstat.s.th ? ` (${x.c.set.es})` : ''}${gstat.ver ? `, ${vName(x.c.id, x.v)}` : ''}`).join('\n')}`); },
};
document.addEventListener('input', e => { if (e.target.id === 'goaln' && cur?.k === 'goal') { cur.n = +e.target.value; $('#goalp').innerHTML = planHtml(gstat, cur.n); } });
