'use strict';
/* Historial de precio por carta y novedades desde la última visita. Se carga antes que app.js. */
const hkey = (c, v, g) => `${c}|${v || ''}|${g || ''}`;
const ready = () => prices.fx && !prices.busy && cards.length && (!key || tmNone || Object.keys(tm.cards).length); // con todos los precios a mano, para no confundir un cambio de fuente con uno de precio
const srcTag = (c, v, g) => conf().src === 'auto' && (!v || isLiga(v)) && tmOf(c, isJa(c) ? 'ja' : g, v) ? '~' : '', unTag = k => k.replace('~', ''), nat = k => k.endsWith('~') ? 'CLP' : 'USD'; // cada fuente lleva su propia historia y su moneda
function pricesNow() { // precio de mercado de lo que tengo y lo que busco
  const m = new Map(), add = (c, v, g) => { const k = hkey(c, v, g); if (!byId.has(c) || mine(c, v, g) != null) return; const p = price(c, v, g); if (p > 0) m.set(k + srcTag(c, v, g), p); };
  for (const i of holdings()) if (i.q > 0) { const [v, g] = i.s.split('|'); add(i.c, v, g); } for (const w of all('wish')) add(w.c, '', isJa(w.c) ? 'ja' : M.g === 'ja' ? '' : M.g); return m;
}
let phMemo = { n: -1 };
function phDays() { const l = all('ph'), t = l.reduce((s, r) => Math.max(s, r.t || 0), 0); if (phMemo.n !== l.length || phMemo.t !== t) phMemo = { n: l.length, t, l: l.sort((a, b) => a.id.localeCompare(b.id)) }; return phMemo.l; }
function daily() { // una vez al día anota solo lo que cambió 3% o más
  if (!ready()) return; const now = pricesNow(); if (!now.size) return; visit(now);
  const src = conf().src, D = phDays(), id = 'ph:' + today(), old = recs.get(id), last = {}; for (const r of D) if (r.src === src) Object.assign(last, r.p);
  const p = old && !old.del && old.src === src ? { ...old.p } : {}, fresh = !old || old.src !== src; let n = 0;
  for (const [k, x] of now) { const u = Math.round(convert(x, conf().cur, nat(k)) * 100) / 100; if (u >= .05 && (last[k] == null || (fresh && Math.abs(u / last[k] - 1) >= .03))) { p[k] = u; n++; } }
  if (n) putAll([{ id, type: 'ph', src, p }, ...D.filter(r => daysTo(r.id.slice(3)) < -400).map(r => ({ id: r.id, type: 'ph', del: 1 }))]);
}
function histOf(k) {
  const l = [], src = conf().src, back = d => addDays(d, -1); let y = null; for (const r of phDays()) { const d = r.id.slice(3), x = r.src === src ? r.p[k] : null; if (x == null) continue; if (y != null && back(d) > l.at(-1).d) l.push({ d: back(d), y }); y = convert(x, nat(k)); l.push({ d, y }); } return l;
}
function histBox(c, v, g) { // en la ficha
  const k = hkey(c, v, g) + srcTag(c, v, g), l = histOf(k).filter(p => p.d < today()), now = price(c, v, g), p = prices.cards[c]; if (mine(c, v, g) == null && now > 0) l.push({ d: today(), y: now });
  const own = pricesNow().has(k); if (!own && l.length < 2) return ''; const T = '<h3><span>Historial de precio</span></h3>';
  if (l.length < 2) return `<div class="side">${T}<p class="dim">Desde hoy anoto cuándo cambia el precio de esta carta. El gráfico aparece en los próximos días.${!v && p?.a30 && p?.a7 ? ` Mientras tanto, en Cardmarket promedió <b class="num">${money(convert(p.a30, 'EUR'))}</b> en 30 días y <b class="num">${money(convert(p.a7, 'EUR'))}</b> en 7 días.` : ''}</p></div>`;
  const hi = l.reduce((a, b) => b.y > a.y ? b : a), lo = l.reduce((a, b) => b.y < a.y ? b : a), y = l.at(-1).y, off = Math.round((1 - y / hi.y) * 100), up = Math.round((y / lo.y - 1) * 100);
  return `<div class="side">${T}${plotHtml(l, 'card', 'Precio de la carta')}<p class="num">${hi.y === lo.y ? 'Sin cambios desde que lo anoto.' : off < 3 ? `Está en su punto más alto desde el ${fecha(l[0].d)}.` : up < 3 ? `Está en su punto más bajo desde el ${fecha(l[0].d)}.` : `${off}% bajo su máximo de ${money(hi.y)} (${fecha(hi.d)}) y ${up}% sobre su mínimo de ${money(lo.y)}.`}</p></div>`;
}
const sparks = {}, tip = t => `<span class="vtip" data-t="${esc(t)}">${t}</span>`;
function plotHtml(l, id, label, sel = '') { // línea que se recorre con el dedo o el mouse
  const T = d => Date.parse(d + 'T12:00'), t0 = T(l[0].d), end = T(l.at(-1).d), ys = l.map(p => p.y), lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo) * .12 || hi * .05, S = sparks[id] = l.map(p => ({ ...p, x: (T(p.d) - t0) / (end - t0) * 100, h: 100 - (p.y - lo + pad) / (hi - lo + 2 * pad) * 100 }));
  const path = S.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${p.h.toFixed(2)}`).join(''), dif = l.at(-1).y - l[0].y, pc = l[0].y ? Math.round(dif / l[0].y * 100) : 0;
  return `<figure class="chart"><figcaption>${tip(`<b class="num">${dif > 0 ? '▲ Subió' : dif < 0 ? '▼ Bajó' : 'Sin cambio'}${dif ? ` ${money(Math.abs(dif))} (${Math.abs(pc)}%)` : ''}</b> <span class="dim">desde el ${fecha(l[0].d)}</span>`)}${sel}</figcaption>
  <div class="plot" data-k="${id}" role="img" aria-label="${label}, de ${money(l[0].y)} a ${money(l.at(-1).y)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="ar" d="${path}V100H0Z"/><path class="ln" d="${path}"/></svg><i class="dot" style="left:100%;top:${S.at(-1).h}%"></i><i class="hair" hidden></i></div><div class="ax dim num"><span>${fecha(l[0].d)}</span><span>Hoy</span></div></figure>`;
}
function scrub(e) {
  const b = e.target.closest('.plot'), q = b.getBoundingClientRect(), x = (e.clientX - q.left) / q.width * 100, p = sparks[b.dataset.k].reduce((a, q) => Math.abs(q.x - x) < Math.abs(a.x - x) ? q : a), h = b.querySelector('.hair'), d = b.querySelector('.dot');
  h.hidden = false; h.style.left = d.style.left = p.x + '%'; d.style.top = p.h + '%'; b.closest('.chart').querySelector('.vtip').innerHTML = `<b class="num">${money(p.y)}</b> <span class="dim">${fecha(p.d)}</span>`;
}

function unscrub(p) { const s = sparks[p.dataset.k].at(-1), d = p.querySelector('.dot'); p.querySelector('.hair').hidden = true; d.style.left = '100%'; d.style.top = s.h + '%'; const t = p.closest('.chart').querySelector('.vtip'); t.innerHTML = t.dataset.t; }

/* ---------- novedades ---------- */
let base = null, visited = false;
function visit(now) { // tras 4 horas sin abrir la app, lo último visto pasa a ser la referencia
  const v = parse('vis', {}), c = conf(); base = parse('base', {}); if (v.at && Date.now() - v.at > 4 * HOUR) { base = v; visited = false; ls.set('base', JSON.stringify(v)); }
  ls.set('vis', JSON.stringify({ at: Date.now(), cur: c.cur, src: c.src, p: Object.fromEntries([...now].map(([k, x]) => [k, Math.round(x * 100) / 100])), w: all('wish').filter(wished).map(r => r.c) })); if (!visited) { visited = true; softRender(); }
}
function newsHtml() {
  const L = [], B = base?.at && base.cur === conf().cur && base.src === conf().src ? base : null, row = (a, img, t, s) => L.push(`<button class="nw" ${a}>${img}<span><strong>${t}</strong><small class="num">${s}</small></span></button>`), ico0 = k => `<i class="ni">${ic(k)}</i>`;
  netNews(row, ico0); const W = all('wish').filter(wished), nw = B ? W.filter(r => !B.w.includes(r.c)) : [], one = nw[0] || (W.length === 1 && W[0]);
  if (nw.length === 1 || W.length === 1) row(`data-a="card" data-c="${esc(one.c)}"`, pic(one.c), `${esc(nameOf(one.c))} ${nw.length ? 'bajó a' : 'está a'} tu precio`, `Vale ${money(wishP(one))} y pagarías ${money(convert(one.max, one.cur))}`); else if (W.length) row('data-a="go" data-v="cards:wish"', pic((nw[0] || W[0]).c), `${W.length} cartas que buscas están a tu precio`, nw.length ? `${nw.length} nuevas desde tu última visita` : 'Toca para verlas');
  if (B) { const min = convert(.3, 'USD') || 0, ch = [...pricesNow()].map(([k, y]) => ({ k, y, o: B.p[k] })).filter(x => x.o > 0 && Math.abs(x.y / x.o - 1) >= .08 && Math.abs(x.y - x.o) >= min && have1(x.k)), top = f => ch.filter(f).sort((a, b) => Math.abs(b.y - b.o) - Math.abs(a.y - a.o))[0];
    for (const x of [top(x => x.y > x.o), top(x => x.y < x.o)]) if (x) { const [c, v, g] = unTag(x.k).split('|'), st = Object.keys(stock().get(c)?.st || {}).find(s => s.startsWith(`${v}|${g}|`)) || ''; row(`data-a="card" data-c="${esc(c)}" data-st="${esc(st)}"`, pic(c, 0, g, v), `${esc(nameOf(c))} ${x.y > x.o ? 'subió' : 'bajó'} ${Math.round(Math.abs(x.y / x.o - 1) * 100)}%`, `De ${money(x.o)} a ${money(x.y)} desde tu última visita`); } }
  const t = plans()[0]; if (t && daysTo(t.date) <= 7) row(`data-a="dia" data-id="${esc(t.id)}"`, dart(artOf1(t).slice(0, 1)) || ico0('cup'), `${inDays(t.date)}${t.hour ? ` a las ${esc(t.hour)}` : ''}: ${esc(t.name)}`, esc(t.place || (daysTo(t.date) ? 'Toca para prepararlo' : 'Toca para marcar tus rondas')));
  const p = all('tour').filter(r => r.date < today() && !done(r)).sort((a, b) => b.date.localeCompare(a.date))[0]; if (p) row(`data-a="tour" data-id="${esc(p.id)}"`, ico0('game'), `¿Cómo te fue en ${esc(p.name)}?`, `${fecha(p.date)}, falta anotarlo`);
  const od = odds(); if (od.length) row('data-a="odds"', pic(od[0].c), od.length === 1 ? '1 precio raro por revisar' : `${od.length} precios raros por revisar`, 'No se suma a tu total hasta que elijas');
  repNews(row); const bd = budNow(); if (bd && bd.net >= bd.m * .8) row('data-a="bud"', ico0('cart'), budSay(bd), `Presupuesto de ${MON[+today().slice(5, 7) - 1]}: llevas ${money(bd.net)} de ${money(bd.m)}`);
  storeNews(row, ico0); rotNews(row, ico0); const ln = loans(), l0 = ln[0]; if (l0) row(ln.length === 1 ? `data-a="card" data-c="${esc(l0.c)}" data-st="${esc(l0.st)}"` : 'data-a="loans"', pic(l0.c, 0, l0.st.split('|')[1], l0.st.split('|')[0]), ln.length === 1 ? `${esc(nameOf(l0.c))} está prestada` : `Tienes ${ln.length} cartas prestadas`, ln.length === 1 ? `A ${esc(l0.to)}, ${ago(l0.date)}` : `La más antigua, a ${esc(l0.to)}, ${ago(l0.date)}`);
  const yr = today(); if (yr.slice(5) >= '12-10' || yr.slice(5) <= '01-15') row('data-a="year"', ico0('star'), 'Tu año Pokémon está listo', 'Míralo y compártelo');
  return L.length ? `<h2>Novedades</h2><div class="nws">${L.slice(0, newsAll || L.length < 5 ? 9 : 3).join('')}</div>${newsAll || L.length < 5 ? '' : `<button class="link" data-a="newsall">Ver ${L.length - 3} más</button>`}` : '';
}
const have1 = k => { const [c, v, g] = unTag(k).split('|'); return Object.entries(stock().get(c)?.st || {}).some(([s, n]) => n > 0 && s.startsWith(`${v}|${g}|`)); };

/* ---------- la clave no se queda en la dirección ---------- */
const iosWeb = () => navigator.standalone === false && navigator.maxTouchPoints > 1; // en iPhone la app instalada guarda aparte: la dirección le lleva la clave solo al instalarla
function hideKey() { if (location.hash.startsWith('#k=')) history.replaceState(null, '', location.pathname); }
function installSheet() {
  if (NUBE) return nbInstall();
  if (!key) return; history.replaceState(null, '', location.pathname + '#k=' + key); cur = { k: 'inst' };
  sheet(`${head('Déjala en tu inicio')}<ol><li>Toca <b>Compartir</b> en la barra de Safari.</li><li>Elige <b>Agregar a inicio</b> y confirma.</li><li>Vuelve aquí y toca <b>Listo</b>.</li></ol><p>Mientras esta ventana está abierta, la dirección lleva tu clave. No se la envíes a nadie.</p><button class="pri big1" data-a="close">Listo</button>`);
}
const INST = { install: installSheet };
