'use strict';
/* Cambios con un amigo: cruza las listas que me comparte con lo que busco y lo que me sobra. Se carga antes que app.js.
   Registro pal:<id> { n: nombre, has: [[carta, estado, cantidad, precio]], want: [cartas], m: moneda, at }. */
const palLink = t => (String(t).match(/#v=([\w-]+)/) || [])[1];
function crossPal(r) {
  const st = stock(), W = new Map(all('wish').map(w => [w.c, w])), own = owned(), need = new Map(), goal = new Set(); for (const d of all('deck')) for (const l of d.lines || []) if (l.c) { const k = same(l.c), n = l.q - (own.get(k) || 0); if (n > 0) need.set(k, Math.max(need.get(k) || 0, n)); } for (const x of all('goal')) if (goalOk(x)) for (const m of goalStat(x.s, x.all).miss) goal.add(m.c.id);
  const mk = (c, s, q, p) => ({ c, s, q, p: stPrice(c, s) ?? (r.m && p ? convert(p, r.m) : null) }), A = { wish: [], deck: [], goal: [] }, had = new Set();
  for (const [c, s, q = 1, p = 0] of r.has || []) { if (!byId.has(c) || had.has(c)) continue; const x = mk(c, s, q, p), k = W.has(c) ? 'wish' : need.has(same(c)) ? 'deck' : goal.has(c) && !(st.get(c)?.total > 0) ? 'goal' : ''; if (k) { had.add(c); A[k].push(x); } }
  const free = [], last = []; for (const c of new Set(r.want || [])) { const o = st.get(c); if (!byId.has(c) || !(o?.total > 0)) continue; const s = Object.entries(o.st).filter(([s, n]) => n - lentQ(c, s) > 0).sort((a, b) => b[1] - a[1])[0]?.[0]; if (s == null) continue; const x = mk(c, s, o.total - 1, 0); (o.total > 1 ? free : last).push(x); }
  const by = l => l.sort((a, b) => (b.p || 0) - (a.p || 0)); for (const k in A) by(A[k]); return { ...A, get: [...A.wish, ...A.deck, ...A.goal], free: by(free), last: by(last) };
}
function evenPal(I, O) { // la combinación que mueve más valor quedando casi pareja
  I = I.filter(x => x.p > 0).slice(0, 10); O = O.filter(x => x.p > 0).slice(0, 10); if (!I.length || !O.length) return null; const subs = L => Array.from({ length: (1 << L.length) - 1 }, (_, m) => { let s = 0; for (let i = 0; i < L.length; i++) if (m + 1 >> i & 1) s += L[i].p; return { m: m + 1, s }; }).sort((a, b) => a.s - b.s), A = subs(I), B = subs(O); let best = null, j = 0;
  for (const a of A) { while (j < B.length - 1 && B[j + 1].s <= a.s) j++; for (const b of [B[j], B[j + 1]]) if (b) { const top = Math.max(a.s, b.s), gap = Math.abs(a.s - b.s) / top, v = Math.min(a.s, b.s) * (gap <= .08 ? 1 : Math.max(0, 1 - (gap - .08) * 3)); if (gap <= .3 && (!best || v > best.v)) best = { v, a, b }; } }
  return best && { in: I.filter((_, i) => best.a.m >> i & 1), out: O.filter((_, i) => best.b.m >> i & 1), si: best.a.s, so: best.b.s };
}
const palRow = l => shelf(l.map(x => ({ ...x, v: x.s.split('|')[0], g: x.s.split('|')[1] || (isJa(x.c) ? 'ja' : 'es') })), x => `<b class="num">${money(x.p)}</b>`);
function drawPals() {
  const L = all('pal').sort((a, b) => b.at.localeCompare(a.at)); sheet(`${head('Cambios con un amigo')}<p>Pega el enlace de cartas que te compartió. Te digo qué te sirve, qué le sirve de lo tuyo y un cambio parejo.</p><label>Enlace<textarea id="palu" rows="3" placeholder="https://…" autocomplete="off"></textarea></label><button class="pri big1" data-a="paladd">Cruzar con mis cartas</button><p id="pale" class="loss" role="status"></p>
  ${L.length ? `<h2>Mis amigos</h2>${L.map(r => `<button class="abr" data-a="palopen" data-id="${esc(r.id)}"><strong>${esc(r.n)}</strong><small class="num">${[r.has?.length && `tiene ${r.has.length}`, r.want?.length && `busca ${r.want.length}`].filter(Boolean).join(' · ')}, ${esc(fecha(r.at))}</small></button>`).join('')}` : ''}
  <h2>Lo que le envías tú</h2><p class="dim">Mándale tus listas para que te diga qué le interesa.</p><div class="two"><button data-a="sharewish">Lo que busco</button><button data-a="paldup">Mis repetidas</button></div>`);
}
function drawPal() {
  const r = recs.get(cur.id); if (!r || r.del) return ACT.palsold(); const X = cur.x ||= crossPal(r), E = evenPal(X.get, X.free), sec = (t, l, s = '') => l.length ? `<h2>${t} <span class="num dim">${l.length}</span></h2>${s ? `<p class="dim">${s}</p>` : ''}${palRow(l.slice(0, 24))}` : '';
  sheet(`${head(r.n)}<label>Nombre de tu amigo o amiga<input id="paln" value="${esc(r.n)}" maxlength="40"></label>
  ${E ? `<div class="pale"><h2>Cambio parejo</h2><div class="ab2"><div><p>Recibes <b class="num">${money(E.si)}</b></p><div class="pmi">${E.in.map(x => pic(x.c, 0, x.s.split('|')[1], x.s.split('|')[0])).join('')}</div></div><div><p>Entregas <b class="num">${money(E.so)}</b></p><div class="pmi">${E.out.map(x => pic(x.c, 0, x.s.split('|')[1], x.s.split('|')[0])).join('')}</div></div></div>${Math.abs(E.si - E.so) > Math.max(E.si, E.so) * .05 ? `<p>${E.si > E.so ? 'Recibes' : 'Entregas'} <b class="num">${money(Math.abs(E.si - E.so))}</b> más. Se puede completar con dinero.</p>` : ''}<button class="pri big1" data-a="paltrade">Abrir en modo cambio</button></div>` : ''}
  ${r.has?.length ? X.get.length ? sec('Tiene lo que buscas', X.wish) + sec('Te sirve para tus mazos', X.deck) + sec('Te falta para tus metas', X.goal) : '<p class="note"><span>De lo que tiene, nada está en Busco, en tus mazos ni en tus metas.</span></p>' : '<p class="note"><span>Falta saber qué tiene. Pídele que comparta sus cartas o repetidas.</span></p>'}
  ${r.want?.length ? X.free.length + X.last.length ? sec('Busca y te sobra', X.free) + sec('Busca, pero tienes una sola', X.last, 'No las uso en el cambio parejo.') : '<p class="note"><span>No tienes ninguna de las que busca.</span></p>' : '<p class="note"><span>Falta saber qué busca. Pídele que comparta su lista de Busco.</span></p>'}
  <label>Agregar otra lista suya<textarea id="palu" rows="2" placeholder="Pega el enlace" autocomplete="off"></textarea></label><p id="pale" class="loss" role="status"></p><div class="two"><button class="${r.has?.length && r.want?.length ? '' : 'pri'}" data-a="paladd">Agregar lista</button><button data-a="palsold">Volver</button><button class="loss" data-a="paldel">Eliminar</button></div>`);
}
async function palAdd(h) { // guarda la lista del enlace; si estoy viendo a alguien, se suma a esa persona
  let D; try { D = await unpackShare(h); } catch { return null; } const old = cur?.k === 'pal' ? recs.get(cur.id) : D.w && !waOf(D.w) && all('pal').find(r => norm(r.n) === norm(D.w)), l = D.l.filter(x => byId.has(x.c)); if (!l.length) return null;
  const r = { ...(old || { id: 'pal:' + uid(), type: 'pal', n: D.w && !waOf(D.w) ? D.w : /^(mis cartas|cartas|vendo cartas|cartas que busco|mis repetidas)$/i.test(D.t) ? 'Amigo' : D.t, has: [], want: [] }), at: today() }; if (D.k === 'wish') r.want = l.map(x => x.c); else { r.has = l.map(x => [x.c, x.s, x.q, x.p || 0]); r.m = D.m; } put(r); return r;
}
const PAL_ = {
  pals: () => { cur = { k: 'pals' }; drawPals(); $('#sheet').scrollTop = 0; }, palopen: e => { cur = { k: 'pal', id: e.id }; drawPal(); $('#sheet').scrollTop = 0; for (const x of cur.x.get.slice(0, 40)) fetchPrice(x.c).catch(() => {}); },
  paladd: async () => { const h = palLink($('#palu').value), no = t => { $('#pale').textContent = t; }; if (!h) return no('Ese texto no trae un enlace de cartas. Debe ser el que comparte la app.'); const r = await palAdd(h); if (!r) return no('No pude leer ese enlace. Pide que te lo envíen de nuevo.'); ACT.palopen({ id: r.id }); },
  paldel: () => { const r = recs.get(cur.id); ACT.palsold(); put({ ...r, del: 1 }, 'Eliminado'); drawPals(); }, paldup: () => { const l = []; for (const [c, o] of stock()) { let n = o.total - 1; if (n < 1 || !byId.has(c)) continue; for (const [s, q] of Object.entries(o.st).sort((a, b) => b[1] - a[1])) { const k = Math.min(n, q - lentQ(c, s)); if (k > 0) { l.push({ c, s, q: k }); n -= k; } } } if (!l.length) return toast('No tienes repetidas'); openShare('cards', 'Mis repetidas', l); },
  paltrade: () => { const E = evenPal(cur.x.get, cur.x.free), f = l => l.map(x => ({ c: x.c, ...unsk(x.s), q: 1 })); if (E) openMov({ id: uid(), type: 'mov', kind: 'trade', in: f(E.in), out: f(E.out), note: `Con ${recs.get(cur.id).n}` }); },
  gcross: () => { ls.set('cruce', location.hash.slice(3)); location.href = location.pathname; },
};
document.addEventListener('change', e => { if (e.target.id === 'paln' && cur?.k === 'pal') { const n = e.target.value.trim(); if (n) put({ ...recs.get(cur.id), n }); } });
const canCross = () => guest && !!ls.get('snap'); // en este equipo hay una colección
async function crossWait() { const h = ls.get('cruce'); if (!h || guest || !cards.length) return; localStorage.removeItem('cruce'); const r = await palAdd(h); if (r) ACT.palopen({ id: r.id }); else toast('No pude leer ese enlace'); }
