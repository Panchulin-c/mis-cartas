'use strict';
/* Carpetas que se hojean como un libro y cajas de challa que se recorren con el dedo. Se carga antes que app.js. */
const fine = () => matchMedia('(pointer:fine)').matches, ICO = { x: '<path d="M6 6l12 12M18 6L6 18"/>', send: '<path d="M12 15V4M8 7.5L12 3.5l4 4M5 12v7a1 1 0 001 1h12a1 1 0 001-1v-7"/>', edit: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>', cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>', back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>' };
const ico = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`, ibtn = (a, k, label, x = '') => `<button class="ib" data-a="${a}" ${x} aria-label="${label}">${ico(k)}</button>`;

/* ---------- repisa ---------- */
function coverHtml(name, color, top, foot, attrs) {
  return `<button class="bind" style="--c:${COLORS[color] || COLORS.azul}" ${attrs}><span class="bcv"><span class="bpg"></span><span class="bfr"><span class="bwin">${top ? pic(top.c, 2, top.g, top.v) : ''}</span><span class="blb">${esc(name)}</span></span></span><span class="num bft">${foot}</span></button>`;
}
function boxHtml(id, l) {
  const n = l.reduce((s, x) => s + x.q, 0), top = l.slice().sort((a, b) => (lpS(b) || 0) - (lpS(a) || 0)).slice(0, 5);
  return `<button class="caja" data-a="box" data-v="${esc(id || 'main')}"><span class="cjt">${top.map((x, i) => `<span style="--i:${i - (top.length - 1) / 2}">${pic(x.c, 0, x.s.split('|')[1], x.s.split('|')[0])}</span>`).join('')}</span><span class="cjf"><span class="cjl"><strong>${esc(boxName(id))}</strong><span class="num">${n} ${n === 1 ? 'carta' : 'cartas'} · ${money(sumOf(l))}</span></span></span></button>`;
}
function binders() {
  const P = places(), B = all('binder').sort((a, b) => a.name.localeCompare(b.name)), X = all('box').sort((a, b) => a.name.localeCompare(b.name));
  if (bk.id && recs.get(bk.id)?.del) bk.id = ''; if (bk.id) return openBook(recs.get(bk.id), P); if (bk.box) return openBox(P);
  return `${stock().size ? `<div class="quick q2"><button class="pri" data-a="store">${ic('cards')}<span>Guardar mis cartas</span></button><button data-a="donde">${ic('find')}<span>¿Dónde está?</span></button></div>` : ''}<div class="two tgb"><button data-a="lector">Leer etiqueta</button><button data-a="labels">Imprimir etiquetas</button></div><h2 class="h1st">Carpetas</h2><div class="shf">${B.map(b => { const l = [...P.slots.get(b.id).values()].filter(x => !x.gone), t = l.slice().sort((x, y) => (lp(y) || 0) - (lp(x) || 0))[0]; return coverHtml(b.name, b.color, t && { c: t.c, g: lg(t), v: t.v }, `${l.length} de ${capOf(b)}<b>${money(l.reduce((s, x) => s + (lp(x) || 0), 0))}</b>`, `data-a="book" data-v="${esc(b.id)}"`); }).join('')}<button class="bind new" data-a="newbook"><span class="bcv"><span class="bfr"><b>+</b>Nueva carpeta</span></span></button></div>
  <h2>Cajas de challa</h2><div class="cajas">${boxHtml('', P.rest)}${X.map(b => boxHtml(b.id, P.boxes.get(b.id))).join('')}<button class="caja new" data-a="newbox"><b>+</b>Nueva caja</button></div>`;
}

/* ---------- carpeta abierta ---------- */
const wide = () => innerWidth >= 800;
let LB = null, flip = null; // LB: la carpeta en pantalla (mía o compartida): { pages, p, two, html(p), set(p) }
const pocketHtml = (x, a, i, extra = '') => `<button class="pk${x.cls || ''}" data-a="${a}" data-i="${i}" ${extra} aria-label="${esc(x.label)}">${x.html}</button>`;
function bookHtml(color, cols) {
  const L = LB, st = L.two ? 2 : 1, end = L.p + st >= L.pages; if (L.two) L.p -= L.p % 2;
  return `<div class="book${L.two ? ' two' : ''}" id="book" style="--c:${COLORS[color] || COLORS.azul};--k:${cols}">${L.html(L.p)}${L.two ? L.p + 1 < L.pages ? L.html(L.p + 1) : '<div class="page blank"></div>' : ''}</div>
  ${L.pages > 1 ? `<div class="pager">${ibtn('page', 'back', 'Página anterior', `data-d="-1"${L.p ? '' : ' disabled'}`)}<label><span id="bpl" class="num">${pageTxt(L.p)}</span><input type="range" id="bpage" min="0" max="${Math.floor((L.pages - 1) / st) * st}" step="${st}" value="${L.p}" aria-label="Ir a la página"></label>${ibtn('page', 'next', 'Página siguiente', `data-d="1"${end ? ' disabled' : ''}`)}</div>` : ''}`;
}
const pageTxt = p => `Página ${p + 1}${LB.two && p + 2 <= LB.pages ? ' y ' + (p + 2) : ''} de ${LB.pages}`;
function startFlip(d) { // levanta la hoja; deja debajo lo que viene
  const B = $('#book'); if (!LB || flip || !B) return null; const st = LB.two ? 2 : 1, p = LB.p, to = p + d * st; if (to < 0 || to >= LB.pages) return null;
  const H = q => q >= 0 && q < LB.pages ? LB.html(q) : '<div class="page blank"></div>', P = B.querySelectorAll(':scope>.page'), at = P[LB.two && d > 0 ? 1 : 0], leaf = document.createElement('div'), old = at.outerHTML;
  leaf.className = 'leaf ' + (d > 0 ? 'fw' : 'bw'); leaf.style.cssText = `left:${at.offsetLeft}px;top:${at.offsetTop}px;width:${at.offsetWidth}px;height:${at.offsetHeight}px`;
  if (LB.two) { leaf.innerHTML = `<div class="lf">${old}</div><div class="lf bk">${d > 0 ? H(to) : H(to + 1)}</div>`; at.outerHTML = d > 0 ? H(to + 1) : H(to); }
  else { leaf.innerHTML = `<div class="lf">${d > 0 ? old : H(to)}</div>`; if (d > 0) at.outerHTML = H(to); leaf.classList.add('uno'); }
  leaf.setAttribute('inert', ''); B.append(leaf); flip = { d, to, leaf, t: 0, two: LB.two }; lift(0); return flip;
}
const angle = t => flip.two ? (flip.d > 0 ? -180 : 180) * t : flip.d > 0 ? -125 * t : -125 * (1 - t);
function lift(t) { flip.t = t; flip.leaf.style.transform = `rotateY(${angle(t)}deg)`; flip.leaf.style.setProperty('--s', Math.sin(Math.PI * t).toFixed(3)); if (!flip.two) flip.leaf.style.opacity = Math.min(1, 4 * (1 - (flip.d > 0 ? t : 1 - t))); }
function drop(ok) { // la hoja termina de caer, o vuelve
  const f = flip, t0 = f.t, t1 = ok ? 1 : 0, ms = Math.max(120, 460 * Math.abs(t1 - t0)), s = performance.now(); f.fall = true;
  const go = n => { if (flip !== f) return; const k = Math.min(1, (n - s) / ms), e = 1 - Math.pow(1 - k, 3); lift(t0 + (t1 - t0) * e); if (k < 1 && f.leaf.isConnected) return requestAnimationFrame(go); flip = null; LB.set(ok ? f.to : LB.p); }; requestAnimationFrame(go);
}
function turn(d) { if (!LB || flip) return; if (calm()) { const p = LB.p + d * (LB.two ? 2 : 1); if (p >= 0 && p < LB.pages) LB.set(p); return; } if (startFlip(d)) drop(true); }
let sw0 = null, holdT = 0;
document.addEventListener('touchstart', e => {
  clearTimeout(holdT); const b = e.touches.length === 1 && e.target.closest?.('#book'); sw0 = b && !flip ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp, w: b.offsetWidth } : null; if (!sw0) return;
  const el = e.target, end = e => { el.removeEventListener('touchmove', drag0); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); letGo(e); }; el.addEventListener('touchmove', drag0, { passive: true }); el.addEventListener('touchend', end); el.addEventListener('touchcancel', end); // en el elemento mismo: al levantar la hoja sale de la página y document ya no se entera
  const k = e.target.closest('.pk[data-a=pocket]:not(.em)'); if (k && bk.mv < 0) holdT = setTimeout(() => { sw0 = null; bk.mv = +k.dataset.i; bk.hold = true; navigator.vibrate?.(25); render(); }, 420); // mantener apretado: tomar la carta
}, { passive: true });
function drag0(e) {
  if (!sw0) return; const dx = e.touches[0].clientX - sw0.x, dy = e.touches[0].clientY - sw0.y; if (Math.hypot(dx, dy) > 9) clearTimeout(holdT);
  if (!sw0.f) { if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { sw0 = null; return; } if (Math.abs(dx) < 12 || calm()) return; sw0.f = startFlip(dx < 0 ? 1 : -1); if (!sw0.f) { sw0 = null; return; } }
  if (flip === sw0.f && !flip.fall) lift(Math.min(1, Math.max(0, -dx * sw0.f.d / (sw0.w * .8))));
}
const letGo = e => { clearTimeout(holdT); if (bk.hold) { bk.hold = false; bk.held = Date.now(); } const s = sw0; sw0 = null; if (!s) return; const dx = (e.changedTouches?.[0]?.clientX ?? s.x) - s.x; if (s.f && flip === s.f) drop(flip.t > .3 || Math.abs(dx) / Math.max(1, e.timeStamp - s.t) > .45); else if (!s.f && calm() && Math.abs(dx) > 50) turn(dx < 0 ? 1 : -1); };
document.addEventListener('contextmenu', e => { if (e.target.closest?.('.pk') && !fine()) e.preventDefault(); });

function openBook(b, P) {
  const m = P.slots.get(b.id), n = per(b), L = b.set ? setCards(b.set) : null, drag = fine() ? 'draggable="true"' : '';
  bk.p = Math.min(bk.p, b.pages - 1);
  LB = { pages: b.pages, p: bk.p, two: wide() && b.pages > 1, set: p => { bk.p = p; render(); }, html: p => `<div class="page">${Array.from({ length: n }, (_, j) => { const i = p * n + j, x = m.get(i), gh = !x && L?.[i]; return pocketHtml(x ? { cls: (x.gone ? ' gone' : '') + (bk.mv === i ? ' mv' : ''), label: nameOf(x.c), html: pic(x.c, 2, lg(x), x.v) + (x.gone ? '<em>Ya no la tienes</em>' : '') } : { cls: ' em', label: gh ? 'Falta ' + nameOf(gh) : 'Bolsillo vacío', html: gh ? pic(gh, 0, M.g) + `<em>${esc(code(byId.get(gh)).split('/')[0])}</em>` : '<i>+</i>' }, 'pocket', i, x ? drag : ''); }).join('')}</div>` };
  const ok = [...m.values()].filter(x => !x.gone), gone = m.size - ok.length, wait = L ? fillList(b, {}).length : 0, free = !L && !m.size && loose().length;
  return `<div class="bkh">${ibtn('bookback', 'back', 'Volver a mis carpetas')}<div><h1>${esc(b.name)}</h1><p class="dim num">${ok.length} de ${capOf(b)} · ${money(ok.reduce((s, x) => s + (lp(x) || 0), 0))}</p></div>${ok.length ? ibtn('shbook', 'send', 'Compartir esta carpeta') : ''}${ibtn('editbook', 'edit', 'Editar carpeta')}</div>
  ${bk.mv >= 0 ? `<div class="note"><span>Toca el bolsillo donde quieres dejar ${esc(nameOf(m.get(bk.mv)?.c))}.</span><button data-a="mvstop">Cancelar</button></div>` : ''}${gone ? `<div class="note"><span>${gone === 1 ? 'Una carta de esta carpeta ya no está en tu colección.' : gone + ' cartas de esta carpeta ya no están en tu colección.'}</span><button data-a="cleangone">Vaciar bolsillos</button></div>` : ''}${wait ? `<div class="note"><span>${wait === 1 ? 'Tienes una carta en challa que va aquí.' : `Tienes ${wait} cartas en challa que van aquí.`}</span><button class="pri" data-a="fillset">Guardarlas</button></div>` : ''}${free ? `<div class="note"><span>¿La llenamos con las cartas de tu challa? Quedan ordenadas solas.</span><button class="pri" data-a="fill">Llenar sola</button></div>` : ''}
  ${bookHtml(b.color, b.cols)}
  <div class="bka">${ok.length ? `<button data-a="show3" data-v="book" data-id="${esc(b.id)}">${ico('cube')}Ver en 3D</button>` : ''}<button data-a="scanbook">${ic('scan')}Escanear aquí</button>${L || free ? '' : `<button data-a="fill">${ic('cards')}Llenar sola</button>`}</div>${m.size > 1 && bk.mv < 0 ? `<p class="dim ctr">${fine() ? 'Arrastra una carta para cambiarla de bolsillo.' : 'Mantén apretada una carta para cambiarla de bolsillo.'}</p>` : ''}`;
}

/* ---------- caja de challa ---------- */
const rf = { l: [], i: 0, drag: null, raf: 0, box: '' };
const groupBy = { value: (a, b) => (lpS(b) || 0) - (lpS(a) || 0), name: (a, b) => nameOf(a.c).localeCompare(nameOf(b.c)), set: (a, b) => (byId.get(b.c)?.s - byId.get(a.c)?.s) || (parseInt(byId.get(a.c)?.num) - parseInt(byId.get(b.c)?.num)), qty: (a, b) => b.q - a.q };
function openBox(P) {
  const id = bk.box === 'main' ? '' : bk.box; if (id && recs.get(id)?.del) { bk.box = ''; return binders(); }
  const A = [...id ? P.boxes.get(id) : P.rest].filter(x => byId.has(x.c)), have = new Set(A.map(x => tyOf(byId.get(x.c)))), l = A.filter(x => !typeF || tyOf(byId.get(x.c)) === typeF).sort(groupBy[sort] || groupBy.qty);
  rf.l = l.slice(0, 200); if (rf.box !== bk.box + typeF + sort) { rf.i = Math.min(3, rf.l.length >> 1); rf.box = bk.box + typeF + sort; } rf.i = Math.min(rf.i, Math.max(0, rf.l.length - 1)); queueMicrotask(startRif);
  return `<div class="bkh">${ibtn('bookback', 'back', 'Volver a mis carpetas')}<div><h1>${esc(boxName(id))}</h1><p class="dim num">${A.reduce((s, x) => s + x.q, 0)} cartas · ${money(sumOf(A))}</p></div>${A.length ? ibtn('shbox', 'send', 'Compartir esta caja') : ''}${id ? ibtn('editbox', 'edit', 'Editar caja') : ''}</div>
  ${id && A.length && recs.get(id).deck ? `<div class="note"><span>¿Desarmaste el mazo? Te digo dónde estaba cada carta.</span><button class="pri" data-a="store" data-v="${esc(id)}">Devolver a su lugar</button></div>` : ''}${A.length ? `${rf.l.length > 2 ? `<div class="rif" id="rif" tabindex="0" role="slider" aria-label="Hojear la caja" aria-valuemin="1" aria-valuemax="${rf.l.length}"><div class="rst">${rf.l.map((x, i) => `<div class="rc" data-i="${i}"></div>`).join('')}</div><div class="rfr"><span class="cjl" id="ril"></span></div></div>` : ''}
  ${typeDots('tyf', typeF, have)}<div class="tools bar1"><select id="sort" aria-label="Ordenar">${opts({ value: 'Más caras', name: 'Nombre', set: 'Expansión', qty: 'Cantidad' }, sort)}</select><button data-a="msel" class="${msel ? 'act' : ''}">${msel ? 'Dejar de elegir' : 'Elegir varias'}</button></div>
  <div class="grid">${l.slice(0, limit).map(x => stackCard(x, lpS(x))).join('')}</div>${l.length > limit ? '<div class="tools"><button data-a="more">Mostrar más</button></div>' : ''}${selBar(l)}` : empty('Esta caja está vacía. Para guardar una carta aquí, ábrela y elige la caja en Dónde está.')}`;
}
function stackCard(x, p) { const y = msel?.has(x.c + '#' + x.s); return `<button class="card${special(x.c)}${msel ? ' osl' : ''}${y ? ' on' : ''}"${tint(x.c)} data-a="${msel ? 'mpick' : 'card'}" data-c="${esc(x.c)}" data-st="${esc(x.s)}"${msel ? ` aria-pressed="${!!y}"` : ''}>${pic(x.c, 2, x.s.split('|')[1], x.s.split('|')[0])}<span class="q num">${y ? '✓' : x.q}</span><strong>${esc(nameOf(x.c))}</strong><b class="num">${money(p)}</b><span class="dim">${esc(stName(x.c, x.s))}</span></button>`; }
function startRif() { const r = $('#rif'); if (r) putRif(); }
function putRif() {
  const r = $('#rif'); if (!r) return; const near = Math.round(rf.i), k = Math.min(1, r.offsetWidth / 420);
  r.querySelectorAll('.rc').forEach((e, i) => {
    const o = i - rf.i, a = Math.abs(o); if (a > 8) { if (!e.hidden) e.hidden = true; return; } e.hidden = false; if (!e.firstChild) { const x = rf.l[i]; e.innerHTML = pic(x.c, 2, x.s.split('|')[1], x.s.split('|')[0]); }
    const c = Math.min(1, a), s = Math.sign(o); e.style.transform = `translateX(${(s * (c * 74 + Math.max(0, a - 1) * 27) * k).toFixed(1)}px) translateY(${(c * 34).toFixed(1)}px) translateZ(${(-c * 70 - a * 6).toFixed(1)}px) rotateY(${(-s * c * 46).toFixed(1)}deg)`; e.style.zIndex = 100 - Math.round(a * 4);
  });
  if (rf.at !== near || !$('#ril').firstChild) { if (rf.at !== near && rf.drag) navigator.vibrate?.(4); rf.at = near; const x = rf.l[near]; $('#ril').innerHTML = `<strong>${esc(nameOf(x.c))}</strong><span class="num">${money(lpS(x))}${x.q > 1 ? ` · ×${x.q}` : ''} · ${near + 1} de ${rf.l.length}</span>`; r.setAttribute('aria-valuenow', near + 1); r.setAttribute('aria-valuetext', nameOf(x.c)); }
}
function goRif(to) { to = Math.max(0, Math.min(rf.l.length - 1, Math.round(to))); cancelAnimationFrame(rf.raf); if (calm()) { rf.i = to; return putRif(); } const go = () => { const d = to - rf.i; rf.i = Math.abs(d) < .01 ? to : rf.i + d * .16; putRif(); if (rf.i !== to && $('#rif')) rf.raf = requestAnimationFrame(go); }; go(); }
document.addEventListener('pointerdown', e => { const r = e.target.closest?.('#rif'); if (!r || !e.isPrimary) return; cancelAnimationFrame(rf.raf); rf.drag = { id: e.pointerId, x: e.clientX, i: rf.i, lx: e.clientX, lt: e.timeStamp, v: 0, mv: false }; });
document.addEventListener('pointermove', e => { const d = rf.drag; if (!d || d.id !== e.pointerId) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 6) d.mv = true; if (!d.mv) return; const dt = Math.max(1, e.timeStamp - d.lt); d.v = .7 * (e.clientX - d.lx) / dt + .3 * d.v; d.lx = e.clientX; d.lt = e.timeStamp; rf.i = Math.max(-.4, Math.min(rf.l.length - .6, d.i - dx / 44)); putRif(); });
const endRif = e => { const d = rf.drag; if (!d || d.id !== e.pointerId) return; rf.drag = null; if (d.mv) return goRif(rf.i - (e.timeStamp - d.lt > 80 ? 0 : d.v * 6)); if (e.type === 'pointercancel') return goRif(rf.i); const c = document.elementFromPoint(e.clientX, e.clientY)?.closest('.rc'); if (!c) return goRif(rf.i); const i = +c.dataset.i; if (i === Math.round(rf.i)) { const x = rf.l[i]; ACT.card({ c: x.c, st: x.s }); } else goRif(i); };
document.addEventListener('pointerup', endRif); document.addEventListener('pointercancel', endRif);
document.addEventListener('dragstart', e => { if (e.target.closest?.('#rif')) e.preventDefault(); });
document.addEventListener('keydown', e => { if (e.target.id !== 'rif') return; const d = { ArrowRight: 1, ArrowLeft: -1, Home: -1e4, End: 1e4 }[e.key]; if (d) { e.preventDefault(); goRif(Math.round(rf.i) + d); } else if (e.key === 'Enter') { const x = rf.l[Math.round(rf.i)]; ACT.card({ c: x.c, st: x.s }); } });

/* ---------- elegir varias ---------- */
let msel = null; // conjunto de "carta#pila" elegidas
const selItems = () => [...msel || []].map(k => { const i = k.indexOf('#'); return { c: k.slice(0, i), s: k.slice(i + 1) }; });
function selBar(l) {
  if (!msel) return ''; const n = msel.size, B = all('binder'), X = all('box'), box = sub === 'bind' ? (bk.box === 'main' ? '' : bk.box) : null;
  return `<div class="selb"><div><b class="num">${n ? `${n} ${n === 1 ? 'elegida' : 'elegidas'}` : 'Toca las cartas'}</b><button class="lnk" data-a="${n && n >= l.length ? 'mnone' : 'mall'}">${n && n >= l.length ? 'Ninguna' : 'Todas'}</button><button class="ib" data-a="msel" aria-label="Dejar de elegir">${ico('x')}</button></div><div class="sba"><select id="mto" aria-label="Guardar en"${n ? '' : ' disabled'}><option value="-">Guardar en</option>${B.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')}${['', ...X.map(b => b.id)].filter(b => b !== box).map(b => `<option value="${esc(b || 'main')}">${esc(boxName(b))}</option>`).join('')}</select><button data-a="msell"${n ? '' : ' disabled'}>Vender</button><button class="pri" data-a="mshare"${n ? '' : ' disabled'}>Compartir</button></div></div>`;
}
function moveMany(to) {
  const b = recs.get(to), L = selItems(), P = places(), from = sub === 'bind' ? (bk.box === 'main' ? '' : bk.box) : null, out = L.length;
  if (b?.type === 'binder') {
    const free = new Set(loose().map(x => x.c + '#' + x.s)), used = new Set(P.slots.get(b.id).keys()), l = []; let i = 0;
    for (const x of L) { if (!free.has(x.c + '#' + x.s)) continue; let k; if (b.set) k = setCards(b.set).indexOf(x.c); else { while (used.has(i)) i++; k = i; } if (k < 0 || k >= capOf(b) || used.has(k)) continue; used.add(k); l.push([k, x.c, x.s]); }
    if (!l.length) return toast('Ninguna de esas cartas tiene un bolsillo libre ahí'); msel = null; return store2book(b, l, `${l.length === out ? l.length : `${l.length} de ${out}`} en ${b.name}`);
  }
  const x = to === 'main' ? '' : to, r = []; for (const y of L) { const k = y.c + '#' + y.s; let q = 0; for (const w of (P.where.get(k) || []).filter(w => w.box && w.b !== x && (from === null || w.b === from))) { q += w.q; if (w.b) r.push({ ...recs.get(`loc:${w.b}:${k}`), del: 1 }); } if (q) r.push(...toBox(y.c, y.s, q, x)); }
  msel = null; if (r.length) putAll(r, `En ${boxName(x)}`); else { toast(`Ya estaban en ${boxName(x)}`); render(); }
}
const SELECT = {
  msel: () => { msel = msel ? null : new Set(); render(); }, mpick: e => { const k = e.c + '#' + e.st; if (!msel.delete(k)) msel.add(k); render(); }, mnone: () => { msel = new Set(); render(); },
  mall: () => { const l = sub === 'bind' ? boxItems() : shown(holdings()).filter(i => !typeF || tyOf(byId.get(i.c)) === typeF); msel = new Set(l.map(x => x.c + '#' + x.s)); render(); },
  msell: () => { const on = new Set(offers().map(o => o.r.id)), l = selItems().filter(x => !on.has(offId(x.c, x.s))); msel = null; if (l.length) putAll(l.map(x => offRec(x.c, x.s, 1)), `${l.length} ${l.length === 1 ? 'carta puesta' : 'cartas puestas'} en venta`); else { toast('Ya estaban en venta'); render(); } },
  mshare: () => openShare('cards', 'Mis cartas', selItems().map(x => ({ ...x, q: have(x.c, x.s) }))),
};
const boxItems = () => { const P = places(), id = bk.box === 'main' ? '' : bk.box; return (id ? P.boxes.get(id) || [] : P.rest).filter(x => byId.has(x.c) && (!typeF || tyOf(byId.get(x.c)) === typeF)); };
