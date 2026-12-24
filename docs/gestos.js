'use strict';
/* Gestos y movimiento de las cartas: abrir volando, pasar a la siguiente, cerrar arrastrando, menú al mantener apretado. Se carga antes que app.js. */

/* ---------- abrir una carta desde donde está ---------- */
let nv = null, from0 = null; // nv: { l: cartas vecinas, i, cur }; from0: de dónde salió la foto
const cardKey = d => `${d.c}#${d.st || ''}`;
function cardFrom(e, b) {
  const sh = $('#sheet').open, main = b?.closest?.('#main'), im = !sh && main && b.querySelector('.pic img'), r = im?.complete && im.naturalWidth ? im.getBoundingClientRect() : null, src = im?.currentSrc;
  let l = null, i = -1; const box = main && !sh && b.closest('.grid,.shelf'); if (box) { const had = new Set(); l = [...box.querySelectorAll('[data-a=card]')].map(x => ({ c: x.dataset.c, st: x.dataset.st, g: x.dataset.g })).filter(x => !had.has(cardKey(x)) && had.add(cardKey(x))); i = l.findIndex(x => cardKey(x) === cardKey(b.dataset)); }
  const p = openCard(e.c, e.st, e.g); from0 = r ? { c: e.c, st: e.st || '' } : null; nv = l?.length > 1 && i >= 0 ? { l, i, cur } : null; cardExtra(); near(); if (r) flyTo(src, r, () => $('#sheet .zb .pic')); tip1(); return p;
}
function flyTo(src, a, dst, done) { // una copia de la foto viaja por encima de todo
  const el = dst(), k = document.createElement('img'); if (!el || calm() || !k.showPopover || !k.animate) return done?.(); const sh = $('#sheet'); for (const x of sh.getAnimations()) x.finish(); if (!done) sh.animate([{ opacity: 0 }, { opacity: 1 }], 200);
  const z = el.getBoundingClientRect(); if (z.width < 20) return done?.(); k.className = 'fl0'; k.src = src; k.alt = ''; k.popover = 'manual'; k.style.cssText = `left:${z.left}px;top:${z.top}px;width:${z.width}px;height:${z.height}px`; document.body.append(k); k.showPopover(); el.style.visibility = 'hidden';
  const end = () => { k.remove(); for (const x of [el, dst()]) if (x) x.style.visibility = ''; done?.(); }; k.animate([{ transform: `translate(${a.left - z.left}px,${a.top - z.top}px) scale(${a.width / z.width},${a.height / z.height})` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.25,1)' }).finished.then(end, end);
}
function backFly() { // al cerrar, la foto vuelve a su lugar si todavía se ve
  if (cur?.k !== 'card' || !from0 || calm()) return; const f = from0, im = $('#sheet .zb .pic img'), c = cur.c; from0 = null; if (!im?.naturalWidth || $('#sheet').scrollTop > 200) return; const t = [...$('#main').querySelectorAll(`[data-a=card][data-c="${CSS.escape(c)}"]`)].map(x => x.querySelector('.pic')).find(x => { const r = x?.getBoundingClientRect(); return r && r.width > 20 && r.bottom > 80 && r.top < innerHeight - 80; });
  const a = im.getBoundingClientRect(), src = im.currentSrc; return t && a.width ? () => flyTo(src, a, () => t.isConnected ? t : null, () => {}) : null;
}

/* ---------- carta anterior y siguiente ---------- */
const navOn = () => cur?.k === 'card' && nv?.cur === cur;
function cardExtra() { // lo que se suma a la ficha cada vez que se dibuja
  $('#sheet').classList.toggle('grab', canPull()); if (cur?.k !== 'card') return; const big = $('#body .big'); if (!big) return;
  if (navOn() && !big.querySelector('.cnv')) big.insertAdjacentHTML('afterbegin', `<div class="cnv"><button data-a="cgo" data-d="-1" aria-label="Carta anterior"${nv.i ? '' : ' disabled'}>‹</button><span class="num">${nv.i + 1} de ${nv.l.length}</span><button data-a="cgo" data-d="1" aria-label="Carta siguiente"${nv.i < nv.l.length - 1 ? '' : ' disabled'}>›</button></div>`);
  const p = big.querySelector('.zb .pic'); if (p && !guest && !calm() && cur.fx !== cur.c + cur.v && foilOf({ c: cur.c, v: cur.v }) !== 'nor') { cur.fx = cur.c + cur.v; const w = document.createElement('i'); w.className = 'swp'; p.append(w); setTimeout(() => w.remove(), 1500); }
}
function near() { if (!navOn() || navigator.connection?.saveData) return; for (const d of [1, -1]) { const x = nv.l[nv.i + d], c = x && byId.get(x.c); if (!c) continue; const [v, g] = (x.st || modeFor(x.c)).split('|'), u = imgUrl(c, 1, x.g || g, v); if (u && !seenImg.has(u)) new Image().src = u; fetchPrice(x.c).catch(() => {}); } }
function cgo(d, dx = 0) {
  if (!navOn()) return; const i = nv.i + d, x = nv.l[i], big = $('#body .big'); if (!x) return slideBack(big, dx); const kb = document.activeElement?.closest?.('.cnv');
  const go = () => { const l = nv.l; openCard(x.c, x.st, x.g); nv = { l, i, cur }; cardExtra(); near(); const b = $('#body .big'); if (!calm()) b.animate([{ transform: `translateX(${d * 90}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' }); if (kb) ($(`#body .cnv [data-d="${d}"]:not(:disabled)`) || $('#body .cnv button:not(:disabled)'))?.focus(); };
  if (calm()) return go(); const me = cur; big.animate([{ transform: `translateX(${dx}px)`, opacity: 1 }, { transform: `translateX(${dx - d * 90}px)`, opacity: 0 }], { duration: 110, easing: 'ease-in' }).finished.then(() => { if (cur === me) go(); }, () => {});
}
const slideBack = (el, dx, ax = 'X') => { el.style.transform = ''; if (dx && !calm()) el.animate([{ transform: `translate${ax}(${dx}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' }); };

/* ---------- arrastrar la ventana: hacia abajo cierra, hacia los lados cambia de carta ---------- */
const canPull = () => cur?.k === 'card' || !$('#body').querySelector('textarea,select,input:not([type=checkbox])'); // con algo a medio escribir no se cierra sin querer
let dr = null;
function dragSheet() {
  const sh = $('#sheet');
  sh.addEventListener('touchstart', e => { dr = e.touches.length === 1 && !e.target.closest('input,select,textarea,.plot,.race,.step,#book,#rif,canvas,video') ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp, top: sh.scrollTop <= 0, big: !!e.target.closest('.big'), row: !!e.target.closest('.chips,.strip,.shelf,.sgs,.seg,.gdq,table') } : null; }, { passive: true });
  sh.addEventListener('touchmove', e => {
    if (!dr) return; const t = e.touches[0], dx = t.clientX - dr.x, dy = t.clientY - dr.y;
    if (!dr.m) { if (Math.hypot(dx, dy) < 5) return; if (Math.abs(dx) > Math.abs(dy) * 1.2) dr.m = dr.big && navOn() ? 'x' : 'no'; else dr.m = dy > 0 && dr.top && !dr.row && canPull() ? 'y' : 'no'; }
    if (dr.m === 'no') return; if (e.cancelable) e.preventDefault(); dr.dx = dx; dr.dy = Math.max(0, dy);
    if (dr.m === 'x') $('#body .big').style.transform = `translateX(${dx * (nv.l[nv.i + (dx < 0 ? 1 : -1)] ? 1 : .25)}px)`; else sh.style.transform = `translateY(${dr.dy}px)`;
  }, { passive: false });
  const end = e => {
    const d = dr; dr = null; if (!d?.m || d.m === 'no') return; const v = 1 / Math.max(1, e.timeStamp - d.t), ok = e.type === 'touchend';
    if (d.m === 'x') { const b = $('#body .big'), k = nv?.l[nv.i + (d.dx < 0 ? 1 : -1)] ? 1 : .25; b.style.transform = ''; return ok && k === 1 && (Math.abs(d.dx) > 70 || Math.abs(d.dx) > 30 && Math.abs(d.dx) * v > .4) ? cgo(d.dx < 0 ? 1 : -1, d.dx) : slideBack(b, d.dx * k); }
    if (!ok || !(d.dy > 120 || d.dy > 40 && d.dy * v > .5)) return slideBack(sh, d.dy, 'Y');
    const fin = () => { from0 = null; close(); sh.style.transform = ''; }; if (calm()) return fin(); sh.animate([{ transform: `translateY(${d.dy}px)` }, { transform: 'translateY(100vh)' }], { duration: 180, easing: 'ease-in' }).finished.then(fin, fin);
  };
  sh.addEventListener('touchend', end); sh.addEventListener('touchcancel', end);
}

/* ---------- mantener apretada una carta: menú rápido ---------- */
let lpress = null, lpMute = 0;
const lpCard = t => !guest && !document.querySelector('dialog[open]') && t.closest?.('#main .card')?.querySelector?.('[data-a=card]') || (!guest && !document.querySelector('dialog[open]') && t.closest?.('#main [data-a=card]')) || null;
function qmClose() { const m = $('#qm'); if (!m) return; m.remove(); document.querySelector('.lft')?.classList.remove('lft'); }
function qmOpen(b) {
  qmClose(); const c = b.dataset.c; if (!byId.has(c)) return; const st = b.dataset.st || modeFor(c), n = have(c, st), box = b.closest('.card') || b, r = (box.querySelector('.pic') || box).getBoundingClientRect(), on = offers().some(o => o.r.id === offId(c, st)), w = recs.get('wish:' + c), it = (v, i, t) => `<button role="menuitem" data-a="qma" data-v="${v}">${i === 'plus' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>' : ic(i)}${t}</button>`;
  const m = document.createElement('div'); m.id = 'qm'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', nameOf(c)); Object.assign(m.dataset, { c, st });
  m.innerHTML = `<p><strong>${esc(nameOf(c))}</strong><small class="num">${money(price(c, ...st.split('|')))}${n ? ` · tienes ${n}` : ''}</small></p>${it('add', 'plus', 'Agregar una')}${n > 0 ? it('sale', 'sale', 'Vender') + it('offer', 'trade', on ? 'Quitar de mis ventas' : 'Poner en venta') : ''}${it('wish', 'star', w && !w.del ? 'Ya no la busco' : 'La busco')}${it('3d', 'deck', 'Ver en 3D')}`;
  document.body.append(m); box.classList.add('lft'); const W = m.offsetWidth, H = m.offsetHeight, x = Math.max(10, Math.min(innerWidth - W - 10, r.left + r.width / 2 - W / 2)), y = Math.max(76, Math.min(innerHeight - H - 90, r.top + r.height * .6)); m.style.left = x + 'px'; m.style.top = y + 'px'; m.style.transformOrigin = `${r.left + r.width / 2 - x}px 0`; m.querySelector('button').focus({ preventScroll: true });
}
document.addEventListener('touchstart', e => { clearTimeout(lpress?.t); lpress = null; if (e.touches.length !== 1) return; const b = lpCard(e.target); if (!b) return; const t = e.touches[0]; lpress = { x: t.clientX, y: t.clientY, t: setTimeout(() => { lpress = { hit: true }; pt = null; navigator.vibrate?.(20); qmOpen(b); }, 430) }; }, { passive: true });
document.addEventListener('touchmove', e => { if (lpress?.t && Math.hypot(e.touches[0].clientX - lpress.x, e.touches[0].clientY - lpress.y) > 9) { clearTimeout(lpress.t); lpress = null; } }, { passive: true });
for (const k of ['touchend', 'touchcancel']) document.addEventListener(k, e => { if (lpress?.hit) { lpMute = Date.now(); if (e.cancelable) e.preventDefault(); } clearTimeout(lpress?.t); lpress = null; }, { passive: false });
document.addEventListener('contextmenu', e => { const b = lpCard(e.target); if (!b) return; e.preventDefault(); if (!$('#qm')) { clearTimeout(lpress?.t); if (lpress) lpress = { hit: true }; qmOpen(b); } });
addEventListener('click', e => { if (Date.now() - lpMute < 350 && !e.target.closest?.('#qm')) { e.stopPropagation(); e.preventDefault(); return; } if ($('#qm') && !e.target.closest?.('#qm')) { qmClose(); e.stopPropagation(); e.preventDefault(); } }, true);
addEventListener('scroll', () => { if ($('#qm') && !lpress?.hit) qmClose(); }, { passive: true });
document.addEventListener('keydown', e => {
  const m = $('#qm'); if (m) { const l = [...m.querySelectorAll('button')], i = l.indexOf(document.activeElement), d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); qmClose(); } else if (d) { e.preventDefault(); l[(i + d + l.length) % l.length].focus(); } return; }
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && navOn() && $('#sheet').open && !document.querySelector('#v3[open],#scan[open],#duel[open]') && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '')) { e.preventDefault(); cgo(d); }
});
const GEST = {
  cgo: e => cgo(+e.d),
  qma: e => {
    const { c, st } = $('#qm').dataset, b = document.querySelector('.lft'), id = offId(c, st); qmClose(); ls.set('tip1', '9');
    if (e.v === 'add') { ACT.tap({ c, st, d: 1 }, b?.querySelector('.pic') || b); toast(`Agregaste ${nameOf(c)}`, () => { tap(c, st, -1); toast('Listo, la quité'); }); }
    else if (e.v === 'sale') openMov({ id: uid(), type: 'mov', kind: 'sale', in: [], out: [{ c, ...unsk(st), q: 1 }] }); else if (e.v === 'wish') ACT.wish({ c });
    else if (e.v === 'offer') { const y = offers().some(o => o.r.id === id); putAll([y ? { ...recs.get(id), del: 1 } : offRec(c, st, 1)], y ? 'Quitada de tus ventas' : `En venta a ${money(stPrice(c, st))}`); }
    else { const [v, g] = st.split('|'); open3([{ c, v: v || '', g: isJa(c) ? 'ja' : g || 'es' }], 0, true); }
  },
};
function tip1() { const n = +(ls.get('tip1') || 0); if (n > 3) return; ls.set('tip1', String(n + 1)); if (n === 2) { ls.set('tip1', '9'); toast(fine() ? 'Consejo: clic derecho en una carta para vender o agregar sin abrirla' : 'Consejo: mantén apretada una carta para vender o agregar sin abrirla'); } }

/* ---------- la foto se inclina con el mouse y las listas siguen solas ---------- */
document.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const z = e.target.closest?.('#sheet .zb'); if (!z || calm()) return; const r = z.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; z.style.transform = `perspective(700px) rotateY(${(x * 16).toFixed(1)}deg) rotateX(${(-y * 14).toFixed(1)}deg)`; }, { passive: true });
document.addEventListener('pointerout', e => { const z = e.target.closest?.('#sheet .zb'); if (z && !z.contains(e.relatedTarget)) z.style.transform = ''; });
const moreIO = 'IntersectionObserver' in self ? new IntersectionObserver(l => { const x = l.find(x => x.isIntersecting && x.target.isConnected); if (x && limit < 720) { moreIO.disconnect(); ACT.more(x.target.dataset, x.target); } }, { rootMargin: '900px' }) : null;
function watchMore() { if (!moreIO) return; moreIO.disconnect(); const b = $('#main [data-a=more]'); if (b && limit < 720) moreIO.observe(b); }
