'use strict';
/* Cartas en 3D: una vitrina que gira con tus cartas y cada carta como un objeto que puedes dar vuelta. Solo CSS 3D, sin bibliotecas. */
const v3 = { list: [], mode: 'ring', i: 0, a: 0, va: 0, rx: 0, ry: 0, vx: 0, vy: 0, to: null, raf: 0, drag: null, auto: false, gyro: false, solo: false };
const wrapI = i => (i % v3.list.length + v3.list.length) % v3.list.length, step3 = () => 360 / Math.max(7, v3.list.length);
const foilOf = x => { const n = vName(x.c, x.v) || '', c = byId.get(x.c), r = rars[c?.ra] || ''; return /reverse/i.test(n) ? 'rev' : /holo|prerelease|regional/i.test(n) || /holo|promo|secret|radiant|crown|ultra|double|illustration|hyper|shiny|ace/i.test(r) ? 'hol' : 'nor'; };
function open3(list, i = 0, solo = false) {
  v3.list = list.filter(x => byId.has(x.c)).slice(0, 24); if (!v3.list.length) return toast('Primero agrega cartas para verlas en 3D');
  Object.assign(v3, { mode: solo ? 'one' : 'ring', solo, i: Math.min(i, v3.list.length - 1), rx: 0, ry: solo ? -28 : 0, vx: 0, vy: 0, va: 0, drag: null, to: solo ? 0 : null, auto: !solo && !calm() }); v3.a = -v3.i * step3(); draw3(); const d = $('#v3'); if (!d.open) d.showModal(); cancelAnimationFrame(v3.raf); v3.last = 0; v3.raf = requestAnimationFrame(tick3);
}
function info3() { const x = v3.list[wrapI(v3.i)], c = byId.get(x.c); return `<strong>${esc(c.es)}</strong><span>${esc(setLine(x.c))}</span><span>${esc([vName(x.c, x.v), LANG[x.g], rarOf(c)].filter(Boolean).join(' · '))}</span><b class="num">${guest ? esc(x.p || '') : money(price(x.c, x.v, x.g))}</b>`; }
function draw3() {
  const x = v3.list[wrapI(v3.i)], one = v3.mode === 'one', n = v3.list.length, st = step3();
  const face = (x, hi) => `${pic(x.c, hi, x.g, x.v)}<i class="foil ${foilOf(x)}"></i>`;
  $('#v3').innerHTML = `<div class="v3h"><button data-a="${one && !v3.solo ? 'ring3' : 'close3'}">${one && !v3.solo ? 'Volver a la vitrina' : 'Cerrar'}</button>${one ? '' : `<button data-a="auto3" aria-pressed="${v3.auto}">${v3.auto ? 'Detener giro' : 'Girar sola'}</button>`}</div>
  <div class="v3s ${one ? 'one' : 'rings'}" style="--n:${n}" tabindex="0" aria-label="${one ? 'Carta en 3D. Arrástrala o usa las flechas para girarla' : 'Vitrina. Arrastra o usa las flechas para girarla'}">${one ? `<div class="c3">${[-2, -1, 0, 1, 2].map(z => `<i class="c3e" style="transform:translateZ(${z}px)"></i>`).join('')}<div class="c3f">${face(x, 1)}</div><div class="c3b"><span></span></div></div><i class="v3sh"></i>` : `<div class="ring">${v3.list.map((x, i) => `<button class="r3" data-a="pick3" data-i="${i}" aria-label="${esc(nameOf(x.c))}" style="--a:${i * st}deg">${face(x, 0)}</button>`).join('')}</div>`}</div>
  <div class="v3i" aria-live="polite">${info3()}</div><div class="v3f">${one ? `<button data-a="flip3">Dar vuelta</button>${matchMedia('(pointer:coarse)').matches && window.DeviceOrientationEvent ? `<button data-a="gyro3" aria-pressed="${v3.gyro}">${v3.gyro ? 'Dejar quieta' : 'Mover con el celular'}</button>` : ''}` : '<button data-a="prev3" aria-label="Carta anterior">‹</button><button class="pri" data-a="one3">Ver esta carta</button><button data-a="next3" aria-label="Carta siguiente">›</button>'}</div>`;
  put3();
}
function put3() {
  const s = $('#v3 .v3s'); if (!s) return;
  if (v3.mode === 'one') { const y = ((v3.ry % 360) + 540) % 360 - 180; s.style.setProperty('--rx', v3.rx.toFixed(2) + 'deg'); s.style.setProperty('--ry', v3.ry.toFixed(2) + 'deg'); s.style.setProperty('--x', Math.min(1, Math.max(0, .5 + y / 70)).toFixed(3)); s.style.setProperty('--y', Math.min(1, Math.max(0, .5 - v3.rx / 60)).toFixed(3)); return; }
  s.style.setProperty('--r', v3.a.toFixed(2) + 'deg'); s.style.setProperty('--tx', v3.rx.toFixed(2) + 'deg'); const k = Math.round(360 / step3()), n = v3.list.length, i = ((Math.round(-v3.a / step3()) % k) + k) % k, real = i < n ? i : i - n + 1 <= k - i ? n - 1 : 0;
  if (real !== v3.i || !s.querySelector('.front')) { v3.i = real; s.querySelectorAll('.r3').forEach((b, k) => b.classList.toggle('front', k === real)); const t = $('#v3 .v3i'); if (t) t.innerHTML = info3(); }
}
function tick3(t) {
  if (!$('#v3').open) return; v3.raf = requestAnimationFrame(tick3); const dt = Math.min(40, t - (v3.last || t)) / 16.7; v3.last = t; if (v3.drag || !dt) return; const fr = Math.pow(.94, dt); let mv = false;
  if (v3.mode === 'ring') {
    if (Math.abs(v3.va) > .15) { v3.a += v3.va * dt; v3.va *= fr; mv = true; v3.to = null; }
    else if (v3.auto) { v3.a -= .18 * dt; mv = true; }
    else { const st = step3(), g = v3.to ?? snap3(), d = g - v3.a; if (Math.abs(d) > .02) { v3.a += d * Math.min(1, .14 * dt); mv = true; } else v3.to = null; }
    if (Math.abs(v3.rx) > .05) { v3.rx *= fr; mv = true; }
  } else if (!v3.gyro) {
    if (Math.abs(v3.vy) > 2) { v3.ry += v3.vy * dt; v3.vy *= fr; v3.to = null; mv = true; }
    else { v3.vy = 0; const g = v3.to ?? Math.round(v3.ry / 180) * 180, d = g - v3.ry; if (Math.abs(d) > .05) { v3.ry += d * Math.min(1, .1 * dt); mv = true; } }
    if (Math.abs(v3.rx) > .05) { v3.rx -= v3.rx * Math.min(1, .1 * dt); mv = true; }
  }
  if (mv) put3();
}
function snap3() { const st = step3(), k = Math.round(360 / st), n = v3.list.length, at = Math.round(v3.a / st), i = ((-at % k) + k) % k; return (i < n ? at : i - n + 1 <= k - i ? at + i - n + 1 : at - (k - i)) * st; } // con pocas cartas quedan huecos: vuelve a la más cercana
function gyro3(e) { if (!v3.gyro || v3.mode !== 'one' || v3.drag || e.beta == null) return; v3.g0 ||= [e.beta, e.gamma]; v3.ry = Math.max(-50, Math.min(50, (e.gamma - v3.g0[1]) * 1.3)); v3.rx = Math.max(-40, Math.min(40, (v3.g0[0] - e.beta) * 1.1)); put3(); }
function turn3(n) { v3.auto = false; v3.va = 0; const st = step3(), at = Math.round((v3.to ?? v3.a) / st), k = Math.round(360 / st); let to = at - n; const idx = ((-to % k) + k) % k; if (idx >= v3.list.length) to = n > 0 ? to - (k - idx) : to + (idx - v3.list.length + 1); v3.to = to * st; if (calm()) { v3.a = v3.to; put3(); } }
const SHOW = {
  show3: e => {
    hideSug(); let l;
    if (e.v === 'book') { l = [...places().slots.get(e.id).entries()].sort((a, b) => a[0] - b[0]).map(x => x[1]).filter(x => !x.gone).map(x => ({ c: x.c, v: x.v || '', g: lg(x) })); }
    else if (e.v === 'deck') l = (cur?.r?.lines || []).filter(x => x.c).map(x => ({ c: x.c, v: '', g: M.g === 'ja' ? 'es' : M.g }));
    else l = holdings().sort((a, b) => (b.p || 0) * 1 - (a.p || 0)).slice(0, 24).map(i => ({ c: i.c, v: i.s.split('|')[0], g: i.g }));
    open3(l);
  },
  zoom: () => open3([{ c: cur.c, v: cur.v || '', g: isJa(cur.c) ? 'ja' : cur.g }], 0, true),
  close3: () => $('#v3').close(), one3: () => { Object.assign(v3, { mode: 'one', ry: -180, rx: 0, vy: 0, to: 0, auto: false }); if (calm()) v3.ry = 0; draw3(); }, ring3: () => { v3.mode = 'ring'; v3.gyro = false; v3.rx = 0; v3.to = null; v3.a = -v3.i * step3(); draw3(); },
  pick3: e => { if (v3.moved) return; const i = +e.i; if (i === v3.i) return SHOW.one3(); v3.auto = false; v3.va = 0; const st = step3(); let d = (-i * st - v3.a) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; v3.to = v3.a + d; if (calm()) { v3.a = v3.to; put3(); } },
  auto3: () => { v3.auto = !v3.auto; v3.va = 0; draw3(); }, prev3: () => turn3(-1), next3: () => turn3(1), flip3: () => { v3.gyro = false; v3.vy = 0; v3.to = (Math.round((v3.to ?? v3.ry) / 180) + 1) * 180; if (calm()) { v3.ry = v3.to; put3(); } },
  gyro3: async () => { if (!v3.gyro) { try { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return toast('Sin permiso para usar el movimiento'); } catch { return toast('Este celular no lo permite'); } v3.g0 = null; } v3.gyro = !v3.gyro; v3.to = 0; draw3(); },
};
function start3() { // se llama una vez, cuando la página ya existe
  const d = $('#v3'); addEventListener('deviceorientation', gyro3);
  d.addEventListener('close', () => { if (d.open) return; cancelAnimationFrame(v3.raf); v3.gyro = false; v3.drag = null; d.innerHTML = ''; });
  d.addEventListener('pointerdown', e => { if (!e.target.closest('.v3s') || !e.isPrimary) return; v3.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }; v3.moved = false; v3.va = v3.vx = v3.vy = 0; v3.to = null; });
  addEventListener('pointermove', e => {
    const g = v3.drag; if (g && e.pointerId === g.id) { const dx = e.clientX - g.x, dy = e.clientY - g.y, dt = Math.max(8, e.timeStamp - g.t) / 16.7; if (!v3.moved && Math.hypot(dx, dy) < 6) return; if (!v3.moved) { v3.moved = true; v3.auto = false; } if (v3.mode === 'ring') { v3.a += dx * .28; v3.va = dx * .28 / dt; v3.rx = Math.max(-14, Math.min(14, v3.rx - dy * .08)); } else { v3.ry += dx * .55; v3.vy = dx * .55 / dt; v3.rx = Math.max(-60, Math.min(60, v3.rx - dy * .4)); } g.x = e.clientX; g.y = e.clientY; g.t = e.timeStamp; put3(); return; }
    if (e.pointerType === 'mouse' && !calm()) { const p = e.target.closest?.('.grid .card .pic'); if (p !== v3.hov) { v3.hov?.style.removeProperty('transform'); v3.hov = p; } if (p) { const r = p.getBoundingClientRect(); p.style.transform = `perspective(700px) translateY(-4px) rotateY(${((e.clientX - r.left) / r.width - .5) * 18}deg) rotateX(${(.5 - (e.clientY - r.top) / r.height) * 14}deg)`; } }
  });
  const end = e => { if (v3.drag?.id !== e.pointerId) return; if (e.timeStamp - v3.drag.t > 90) v3.va = v3.vy = 0; if (calm()) v3.va = v3.vy = 0; v3.drag = null; setTimeout(() => { v3.moved = false; }, 60); }; addEventListener('pointerup', end); addEventListener('pointercancel', end);
  d.addEventListener('keydown', e => { const k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!k) return; e.preventDefault(); if (v3.mode === 'ring') turn3(k); else { v3.to = (Math.round((v3.to ?? v3.ry) / 180) + k) * 180; if (calm()) { v3.ry = v3.to; put3(); } } });
}
