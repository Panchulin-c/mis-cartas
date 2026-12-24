'use strict';
/* Metas por colección: cuánto falta, cuánto cuesta y qué comprar primero. Se carga antes que app.js. */
let bulk = { s: {} }; // precio de referencia de todas las cartas, en USD: ver precios.mjs
const bulkUsd = id => { const c = byId.get(id); return c && bulk.s[c.set.id]?.[c.l] || null; };
const goalId = s => 'goal:' + s, goalOf = s => { const r = recs.get(goalId(s)); return r && !r.del ? r : null; };
const inBase = c => /^\d+$/.test(c.num) && +c.num >= 1 && +c.num <= c.set.n; // las numeradas, sin secretas
const pctOf = (a, b) => a >= b ? 100 : Math.min(99, Math.floor(a / b * 100)), nCards = n => `${n.toLocaleString('es-CL')} ${n === 1 ? 'carta' : 'cartas'}`;
function goalStat(id, full) {
  const s = sets.find(s => s.id === id), L = cards.filter(c => c.set === s), B = L.filter(inBase), two = B.length > 0 && B.length < L.length, U = two && !full ? B : L, st = stock(), g = s?.ja ? 'ja' : M.g === 'ja' ? 'es' : M.g;
  const miss = U.filter(c => !(st.get(c.id)?.total > 0)).map(c => ({ c, p: price(c.id, '', g) })), priced = miss.filter(x => x.p > 0).sort((a, b) => a.p - b.p || a.c.num.localeCompare(b.c.num, 'es', { numeric: true }));
  let sum = 0; const cum = priced.map(x => sum += x.p); return { s, U, L, B, two, g, got: U.length - miss.length, miss, priced, cum, sum, dup: L.reduce((n, c) => n + Math.max(0, (st.get(c.id)?.total || 0) - 1), 0) };
}
const goalK = G => Math.max(1, G.cum.filter(x => x <= G.sum * .2).length); // de entrada: lo que se consigue con la quinta parte del costo
function planHtml(G, k) {
  const n = Math.min(k, G.priced.length), cost = G.cum[n - 1] || 0, L = G.priced.slice(0, n), show = cur.more || L.length <= 10 ? L : L.slice(0, 8);
  return `<p class="gpl"><b class="num">${money(cost)}</b> por ${n === 1 ? 'la más barata' : `las ${n} más baratas`}<br><span>Llegas al <b class="num">${pctOf(G.got + n, G.U.length)}%</b> de la colección${n < G.priced.length ? `, con el ${Math.max(1, Math.round(cost / G.sum * 100))}% del costo total` : ''}.</span></p>
  <div class="bar2 dbl"><i style="width:${G.got / G.U.length * 100}%"></i><u style="width:${n / G.U.length * 100}%"></u></div>
  <div class="two"><button class="pri" data-a="goalwish">Anotar ${n === 1 ? 'esta' : `estas ${n}`} en Busco</button><button data-a="goalshare">Compartir lista</button></div>
  ${show.map(x => goalRow(x, G)).join('')}${L.length > show.length ? `<div class="tools"><button data-a="goalmore">Ver las ${L.length}</button></div>` : ''}`;
}
const goalRow = (x, G) => `<div class="row">${pic(x.c.id, 0, G.g)}<button class="t" data-a="card" data-c="${esc(x.c.id)}">${esc(x.c.es)}<small class="num">${esc(code(x.c))}${rarOf(x.c) ? ' · ' + esc(rarOf(x.c)) : ''}</small></button><b class="num">${money(x.p)}</b><button class="plus" data-a="tap" data-d="1" data-st="${esc(modeFor(x.c.id))}" data-c="${esc(x.c.id)}" aria-label="Ya tengo ${esc(x.c.es)}">+</button></div>`;
let gstat = null;
function drawGoal() {
  const o = cur, on = goalOf(o.s), G = gstat = goalStat(o.s, o.all), left = G.miss.length, noP = left - G.priced.length; if (o.n == null || o.n > G.priced.length) o.n = Math.min(o.n ?? goalK(G), G.priced.length);
  const topN = G.priced.slice(-3).reverse(), big = topN.reduce((a, x) => a + x.p, 0), seg = G.two ? `<div class="seg" role="group" aria-label="Qué cartas cuentan">${[[0, `Numeradas (${G.B.length})`], [1, `Con secretas (${G.L.length})`]].map(([v, t]) => `<button data-a="goalall" data-v="${v}" class="${+!!o.all === v ? 'on' : ''}" aria-pressed="${+!!o.all === v}">${t}</button>`).join('')}</div>` : '';
  sheet(`${head(`Completar ${G.s.es}`)}${seg}
  <div class="gtop"><span class="exl">${logo(G.s)}</span><div><h1 class="num">${!left ? '¡Completa!' : G.priced.length ? money(G.sum) : 'Sin precio'}</h1><p>${left && !G.priced.length ? `Te faltan ${nCards(left)}` : left ? `cuestan las ${nCards(left).replace(/^1 carta$/, 'carta')} que te faltan` : `Tienes las ${G.U.length} cartas`}<br><span class="dim num">Tienes ${G.got} de ${G.U.length}</span></p></div></div>
  <button class="${on ? '' : 'pri '}big1" data-a="goalset">${on ? 'Quitar de mis metas' : 'Fijar como meta'}</button>
  ${G.priced.length ? `<h2>Qué comprar primero</h2><input type="range" id="goaln" min="1" max="${G.priced.length}" value="${o.n}" aria-label="Cuántas cartas comprar, de la más barata a la más cara"><div id="goalp">${planHtml(G, o.n)}</div>
  ${G.priced.length > 6 ? `<h2>Las más caras</h2><p class="dim">Estas ${topN.length} son el ${Math.round(big / G.sum * 100)}% del costo. Conviene dejarlas para el final o buscarlas en cambios.</p>${topN.map(x => goalRow(x, G)).join('')}` : ''}` : left ? '<p>Todavía no tengo precios de esta colección.</p>' : ''}
  ${G.dup ? `<p class="note"><span>Tienes ${G.dup} ${G.dup === 1 ? 'repetida' : 'repetidas'} de esta colección para cambiar.</span></p>` : ''}
  <p class="dim">Precio de referencia de cartas sueltas en versión normal, sin envío.${noP ? ` ${noP === 1 ? 'Una carta no tiene' : `${noP} cartas no tienen`} precio conocido y no ${noP === 1 ? 'está sumada' : 'están sumadas'}.` : ''}</p>`);
}
function goalBtn(s) { // en la portada de una expansión
  if (!bulk.s[s.id] && !goalOf(s.id)) return ''; const r = goalOf(s.id), G = goalStat(s.id, r?.all); return `<button class="gbt" data-a="goal" data-v="${esc(s.id)}"><span><strong>${G.miss.length ? G.priced.length ? `Completarla cuesta ${money(G.sum)}` : 'Completar esta colección' : '¡La tienes completa!'}</strong><small>${G.miss.length ? `${G.miss.length === 1 ? 'Te falta 1 carta' : `Te faltan ${G.miss.length} cartas`}${G.two && !r?.all ? ' numeradas' : ''}. Mira qué comprar primero` : 'Mira las secretas que te quedan'}</small></span><b aria-hidden="true">›</b></button>`;
}
function goalsHtml() { // en Inicio
  if (!cards.length) return ''; const R = all('goal').filter(r => sets.some(s => s.id === r.s)); let tip = '';
  if (!R.length) { const st = stock(), n = new Map(); for (const [id, o] of st) { const c = byId.get(id); if (o.total > 0 && c && inBase(c) && bulk.s[c.set.id]) n.set(c.set, (n.get(c.set) || 0) + 1); } const b = [...n].filter(([s, k]) => k >= 8 && k / s.n >= .1).sort((a, b) => b[1] / b[0].n - a[1] / a[0].n)[0]; if (!b) return ''; tip = b[0].id; }
  const l = (tip ? [{ s: tip }] : R).map(r => ({ r, G: goalStat(r.s, r.all) })).sort((a, b) => b.G.got / b.G.U.length - a.G.got / a.G.U.length);
  return `<h2>${tip ? 'La colección que llevas más avanzada' : 'Mis metas'}</h2><div class="gls">${l.map(({ r, G }) => `<button class="gl" data-a="goal" data-v="${esc(r.s)}"><span class="exl">${logo(G.s)}</span><span class="gli"><strong>${esc(G.s.es)}</strong><small class="num">${G.miss.length ? `${G.miss.length === 1 ? 'Falta 1 carta' : `Faltan ${G.miss.length} cartas`}${G.priced.length ? `, ${money(G.sum)}` : ''}` : '¡Completa!'}</small><span class="bar2"><i style="width:${G.got ? Math.max(1.5, G.got / G.U.length * 100) : 0}%"></i></span></span><b class="num">${pctOf(G.got, G.U.length)}%</b></button>`).join('')}</div>`;
}
const GOAL = {
  goal: e => { const r = goalOf(e.v); cur = { k: 'goal', s: e.v, all: !!r?.all }; drawGoal(); }, goalall: e => { cur.all = !!+e.v; cur.n = null; cur.more = false; const r = goalOf(cur.s); if (r) put({ ...r, all: cur.all }); drawGoal(); },
  goalset: () => { const r = goalOf(cur.s); put(r ? { ...r, del: 1 } : { id: goalId(cur.s), type: 'goal', s: cur.s, all: !!cur.all }, r ? 'Quitada de tus metas' : 'Meta guardada. La verás en Inicio.'); drawGoal(); }, goalmore: () => { cur.more = true; $('#goalp').innerHTML = planHtml(gstat, cur.n); },
  goalwish: () => { const l = gstat.priced.slice(0, cur.n).filter(x => !(recs.has('wish:' + x.c.id) && !recs.get('wish:' + x.c.id).del)); if (!l.length) return toast('Ya estaban todas en Busco'); putAll(l.map(x => ({ id: 'wish:' + x.c.id, type: 'wish', c: x.c.id, max: 0, cur: conf().cur })), `${nCards(l.length)} en Busco`); },
  goalshare: () => { const l = gstat.priced.slice(0, cur.n); shareText(`Busco de ${gstat.s.es}`, `Busco estas cartas de ${gstat.s.es}:\n${l.slice().sort((a, b) => a.c.num.localeCompare(b.c.num, 'es', { numeric: true })).map(x => `${code(x.c)} ${x.c.es}`).join('\n')}`); },
};
document.addEventListener('input', e => { if (e.target.id === 'goaln' && cur?.k === 'goal') { cur.n = +e.target.value; $('#goalp').innerHTML = planHtml(gstat, cur.n); } });
