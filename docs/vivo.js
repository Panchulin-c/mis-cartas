'use strict';
/* App viva: fotos que no se rinden, redibujado sin parpadeo, datos y versión siempre al día. Se carga antes que app.js. */

/* ---------- fotos ---------- */
const badImg = new Set(), seenImg = new Set(); // ya cargadas en esta visita: no vuelven a mostrar la espera
function picNext(i) { // la foto falló: prueba otro idioma, la tienda, la carta gemela y al final reintenta la primera
  const id = i.dataset.p, c = byId.get(id); if (!c || navigator.onLine === false) return false; const hi = /high\.webp|1000x1000/.test(i.src), tried = i.tr ||= [], src = i.getAttribute('src'); if (!tried.includes(src)) tried.push(src); if (i.re || extra[id]) badImg.add(src);
  const of = x => { if (!x || isOwn(x.id)) return []; const l = x.f && x.set.p ? (x.set.ja ? ['ja'] : ['es', 'en', 'pt'].filter(g => x.f & LBIT[g])).map(g => `https://assets.tcgdex.net/${g}/${x.set.p}/${x.l}/${hi ? 'high' : 'low'}.webp`) : []; if (extra[x.id]) l.unshift(`https://tcgplayer-cdn.tcgplayer.com/product/${+extra[x.id]}_in_${hi ? '1000x1000' : '200x200'}.jpg`); return l; };
  const n = [...of(c), ...of(byId.get(c.tw || (!c.set.ja && jaOf.get(id)?.[0]) || ''))].find(u => !tried.includes(u));
  if (n) { i.src = n; if (!i.parentNode.querySelector('.ref') && !(extra[id] && n.includes(`/${+extra[id]}_in_`))) i.insertAdjacentHTML('afterend', '<i class="ref">Imagen de referencia</i>'); return true; }
  if (i.re) return false; i.re = 1; setTimeout(() => { if (!i.isConnected) return; if (tried.length > 1) i.parentNode.querySelector('.ref')?.remove(); i.src = tried[0] + (tried[0].includes('?') ? '&' : '?') + 'r=1'; }, 2500); return true;
}
document.addEventListener('load', e => { const i = e.target; if (i?.tagName !== 'IMG' || !i.closest('.pic')) return; seenImg.add(i.getAttribute('src')); if (i.style.background) i.style.background = ''; if (i.classList.contains('ld')) { i.removeAttribute('class'); if (!calm()) i.animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' }); } }, true);

/* ---------- redibujar sin parpadeo ---------- */
const imgKey = i => `${i.getAttribute('src')}|${i.getAttribute('srcset') || ''}|${i.dataset.p || ''}`, STRIPS = '.shelf,.strip,.gdq,.sgs';
function keepIn(m, h) { // cambia el contenido sin volver a cargar las fotos que ya estaban
  const old = new Map();
  for (const i of m.querySelectorAll('.pic img')) if (i.complete && i.naturalWidth && !i.tr) { const k = imgKey(i); (old.get(k) || old.set(k, []).get(k)).push(i); }
  m.innerHTML = h; if (old.size) for (const i of m.querySelectorAll('.pic img')) { const o = old.get(imgKey(i))?.pop(); if (o) i.replaceWith(o); }
}
const lowBg = (u, hi) => { const l = hi === 1 && u.includes('/high.webp') && !seenImg.has(u) && u.replace('/high.webp', '/low.webp'); return l && seenImg.has(l) ? ` style="background:url('${esc(l)}') center/100% 100%"` : ''; }; // mientras llega la grande, se ve la chica
function swapMain(h, soft) { // conserva las fotos ya cargadas y, si es el mismo lugar, el avance de las filas
  const m = $('#main'), pos = soft ? [...m.querySelectorAll(STRIPS)].map(x => x.scrollLeft) : [];
  keepIn(m, h);
  if (soft) m.querySelectorAll(STRIPS).forEach((x, n) => { if (pos[n]) x.scrollLeft = pos[n]; });
}
let lastTab = '', entT = 0;
function afterMain() { // entrada al cambiar de sección, contador del valor y estado de los datos
  const m = $('#main'); if (tab !== lastTab) { if (lastTab && !calm()) { m.classList.add('ent'); clearTimeout(entT); entT = setTimeout(() => m.classList.remove('ent'), 650); } lastTab = tab; }
  paint(); countUp(); drawFresh(); watchMore();
}

/* ---------- el valor se mueve cuando cambia ---------- */
let cu = null; // { from, to, t0, v }
function countUp() {
  const h = $('#main .htx h1[data-n]'); if (!h) return; const to = +h.dataset.n, k = cur1(), [pk, pv] = (ls.get('tot') || '').split('|'); if (!(to > 0)) return;
  if (cu && cu.to === to && cu.k === k) return; const from = cu?.k === k ? cu.v : pk === k ? +pv : to; ls.set('tot', `${k}|${to}`);
  cu = { k, to, v: to }; if (!(from > 0) || Math.abs(to - from) < 1 || calm()) return;
  const me = cu, t0 = performance.now(), d = to - from; me.v = from; const chip = document.createElement('b'); chip.className = `dlt num ${d > 0 ? 'up' : 'dn'}`; chip.textContent = `${d > 0 ? '▲' : '▼'} ${money(Math.abs(d))}`; chip.setAttribute('aria-hidden', 'true');
  const step = t => { if (cu !== me) return chip.remove(); const p = Math.min(1, Math.max(0, t - t0) / 800); me.v = p < 1 ? from + d * (1 - Math.pow(1 - p, 3)) : to; const x = $('#main .htx h1[data-n]'); if (x) { x.textContent = money(me.v); if (p < 1 && chip.parentNode !== x.parentNode) x.parentNode.append(chip); } if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step); setTimeout(() => chip.remove(), 2200);
}

/* ---------- datos al día ---------- */
let frBusy = false, frBad = false;
const priceAge = () => { const l = Object.values(prices.cards).map(x => x.at).filter(Boolean).sort((a, b) => a - b); return l.length ? l[Math.floor(l.length * .05)] : prices.fxAt || 0; }; // la más atrasada, sin contar unas pocas que ya no responden
const agoT = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 2 ? 'recién' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} ${Math.round(m / 1440) === 1 ? 'día' : 'días'}`; };
function drawFresh() {
  const b = $('#frs'); if (!b) return; const t = priceAge(), busy = frBusy || prices.busy; b.classList.toggle('on', !!busy);
  const s = busy ? 'Actualizando…' : navigator.onLine === false ? `Sin internet${t ? `, precios de ${agoT(t)}` : ''}` : frBad ? 'No se pudo actualizar todo. Toca para reintentar' : t ? `Precios revisados ${agoT(t)}` : 'Actualizar'; if (b.lastChild.textContent !== s) b.lastChild.textContent = s;
}
const freshHtml = () => '<button id="frs" class="frs num" data-a="fresh"><i aria-hidden="true"></i><span>Actualizar</span></button>';
async function refreshAll() {
  if (frBusy) return; if (navigator.onLine === false) { toast('Sin internet. Se actualizará solo cuando vuelva.'); return; }
  frBusy = true; frBad = false; drawFresh(); newSw();
  try { ls.set('chk', ''); await Promise.all([loadCatalog(), key ? sync() : 0]); const bad = await loadPrices(HOUR / 2); frBad = bad > 0 || !ls.get('chk') || !!(key && online === false); } catch { frBad = true; }
  frBusy = false; softRender(); drawFresh(); toast(frBad ? 'No se pudo actualizar todo. Revisa tu internet.' : 'Todo al día');
}
const VIVO = { fresh: refreshAll, newver: () => location.reload() };

/* ---------- versión nueva sin abrir dos veces ---------- */
let nvOn = false, touched = false; const bootAt = Date.now(), had = !!navigator.serviceWorker?.controller;
const newSw = () => navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {}), quiet = () => !document.querySelector('dialog[open]') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
addEventListener('pointerdown', () => { touched = true; }, { capture: true, passive: true }); addEventListener('keydown', () => { touched = true; }, true);
navigator.serviceWorker?.addEventListener('controllerchange', () => {
  if (!had || nvOn) return; nvOn = true; if (!touched && quiet() && Date.now() - bootAt < 15000) return location.reload(); // recién abierta y sin usar: cambia de inmediato
  const b = document.createElement('button'); b.id = 'nvr'; b.dataset.a = 'newver'; b.textContent = 'Hay una versión nueva. Actualizar'; document.body.append(b);
});
let day0 = new Date().toDateString();
function wake() { // al volver a la app y cada media hora
  if (document.hidden) { if (nvOn && quiet()) location.reload(); return; }
  if (guest) return; newSw(); loadCatalog(); const d = new Date().toDateString(); if (d !== day0) { day0 = d; softRender(); } drawFresh();
}
document.addEventListener('visibilitychange', wake); setInterval(() => { if (!document.hidden) wake(); }, 18e5); setInterval(() => { if (!document.hidden) drawFresh(); }, 6e4);
addEventListener('online', () => { if (guest) return; frBad = false; render(); sync(); loadCatalog(); loadPrices(); }); addEventListener('offline', () => drawFresh());

/* ---------- tirar hacia abajo para actualizar ---------- */
let pt = null; const ptr = () => $('#ptr') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'ptr' }));
document.addEventListener('touchstart', e => { pt = !guest && e.touches.length === 1 && scrollY <= 0 && !document.querySelector('dialog[open]') && e.target.closest('#main') && !e.target.closest('input,select,#lgp') ? { x: e.touches[0].clientX, y: e.touches[0].clientY, d: 0, on: false } : null; }, { passive: true });
document.addEventListener('touchmove', e => {
  if (!pt) return; const t = e.touches[0], dy = t.clientY - pt.y, dx = Math.abs(t.clientX - pt.x); if (!pt.on) { if (dy < -6 || dx > 14 && dx > dy) { pt = null; return; } if (dy < 14 || scrollY > 0) return; pt.on = true; }
  pt.d = Math.max(0, Math.min(110, dy * .5)); const p = ptr(); p.className = pt.d >= 60 ? 'ok' : ''; p.style.cssText = `opacity:${Math.min(1, pt.d / 40)};transform:translate(-50%,${pt.d}px) rotate(${pt.d * 4}deg)`;
}, { passive: true });
const ptEnd = go => { if (!pt?.on) { pt = null; return; } const ok = go && pt.d >= 60, p = ptr(); pt = null; if (!ok) { p.style.cssText = ''; return; } navigator.vibrate?.(15); p.style.cssText = 'opacity:1'; p.className = 'go'; refreshAll().finally(() => { p.className = ''; p.style.cssText = ''; }); };
document.addEventListener('touchend', () => ptEnd(true)); document.addEventListener('touchcancel', () => ptEnd(false));

/* ---------- el abanico sigue al dedo o al mouse ---------- */
document.addEventListener('pointermove', e => { const h = e.target.closest?.('.hero'); if (!h || calm()) return; const r = h.getBoundingClientRect(); h.style.setProperty('--mx', ((e.clientX - r.left) / r.width - .5).toFixed(2)); }, { passive: true });
