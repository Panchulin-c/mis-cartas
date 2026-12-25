'use strict';
/* Mi vitrina: un estante para acomodar cartas favoritas y compartirlo como imagen. Se carga antes que app.js.
   Registro pref:vit { name: nombre, bg: fondo, n: repisas (1 a 4), s: [{ c, st } | null] } con 3 lugares por repisa. */
const VBG = { // fondo de arriba, de abajo, repisa, canto de la repisa, luz
  noche: ['Noche', '#16224d', '#070c20', '#33437a', '#1d2850', '#9db8ff'], madera: ['Madera', '#6b4426', '#331d0e', '#a8713f', '#6e4322', '#ffd9a0'], hielo: ['Hielo', '#cfe8f6', '#8fbcd8', '#ffffff', '#a9cde2', '#ffffff'],
  bosque: ['Bosque', '#2c6a49', '#0d2b1e', '#7d5a35', '#523818', '#d8ffc2'], lava: ['Lava', '#8c2a16', '#240806', '#4a2620', '#260f0c', '#ffb45e'], rosa: ['Rosa', '#f3c6db', '#d183ab', '#fff3f8', '#e3a7c4', '#ffffff'],
};
const vitRec = () => { const r = recs.get('pref:vit'), D = { id: 'pref:vit', type: 'pref', name: 'Mi vitrina', bg: 'noche', n: 2, s: [] }; return r && !r.del ? { ...D, ...r } : D; };
const vitSlots = r => Array.from({ length: r.n * 3 }, (_, i) => { const x = r.s[i]; return x && byId.has(x.c) ? x : null; });
const vitLight = bg => bg === 'hielo' || bg === 'rosa', vitCss = bg => { const [, a, b, c, d, e] = VBG[bg] || VBG.noche; return `--va:${a};--vb:${b};--vc:${c};--vd:${d};--ve:${e};--vi:${vitLight(bg) ? '#141b33' : '#fff'}`; };
let vpick = -1, vq = '', vmove = -1, vd = null, vdAt = 0;
function vitSave(x, msg) {
  const first = !recs.has('pref:vit'), h = recs.get('pref:home'), r = { ...vitRec(), ...x }; delete r.del; const L = [r]; if (first && h && !h.del && !h.l.includes('vit')) L.push({ ...h, l: [h.l[0], 'vit', ...h.l.slice(1)].filter(Boolean) }); putAll(L, msg);
}
const vitCard = x => { const [v, g] = x.st.split('|'); return pic(x.c, 2, g, v); };
function vitScene(r, edit) {
  const L = vitSlots(r); return `<div class="vts${edit ? '' : ' mini'}" style="${vitCss(r.bg)}">${Array.from({ length: r.n }, (_, k) => `<div class="vtr">${L.slice(k * 3, k * 3 + 3).map((x, j) => { const i = k * 3 + j; return !edit ? `<span class="vtc${x ? '' : ' em'}">${x ? vitCard(x) : ''}</span>` : x ? `<button class="vtc${vmove === i ? ' sel' : ''}" data-a="vtap" data-i="${i}" aria-label="${esc(nameOf(x.c))}, lugar ${i + 1}">${vitCard(x)}</button>` : `<button class="vtc em" data-a="vtap" data-i="${i}" aria-label="${vmove >= 0 ? 'Mover aquí' : 'Poner una carta'}, lugar ${i + 1}">${vmove >= 0 ? '↓' : '+'}</button>`; }).join('')}</div>`).join('')}</div>`;
}
function vitHtml() {
  const r = vitRec(), n = vitSlots(r).filter(Boolean).length, has = holdings().length;
  return `<div class="bkh"><button data-a="go" data-v="cards:cards" aria-label="Volver a mis cartas">‹</button><input id="vtt" class="vtt" value="${esc(r.name)}" maxlength="40" aria-label="Nombre de la vitrina"></div>
  ${vitScene(r, true)}<p class="dim ctr" role="status">${vmove >= 0 ? 'Toca el lugar donde la quieres.' : n > 1 ? `${fine() ? 'Arrastra' : 'Mantén apretada'} una carta para moverla.` : 'Toca un lugar para poner una carta.'}</p>
  ${!n && has ? '<button class="pri big1" data-a="vfill">Llenar con mis mejores cartas</button>' : n ? `<button class="pri big1" data-a="vshare">${ico('send')}Compartir como imagen</button>` : ''}
  <h2>Fondo</h2><div class="vbg" role="group" aria-label="Fondo">${Object.entries(VBG).map(([k, b]) => `<button data-a="vbg" data-v="${k}" class="${k === r.bg ? 'on' : ''}" aria-pressed="${k === r.bg}"><i style="${vitCss(k)}"></i>${b[0]}</button>`).join('')}</div>
  <h2>Repisas</h2><div class="seg" role="group" aria-label="Repisas">${[1, 2, 3, 4].map(k => `<button data-a="vrow" data-v="${k}" class="${k === r.n ? 'on' : ''}" aria-pressed="${k === r.n}">${k}</button>`).join('')}</div>${n ? '<button class="link bdl" data-a="vclear">Vaciar la vitrina</button>' : ''}`;
}
const vitHome = () => { const r = vitRec(); return recs.has('pref:vit') && vitSlots(r).some(Boolean) ? `<h2>${esc(r.name)}</h2><button class="vth" data-a="go" data-v="cards:vit" aria-label="Abrir ${esc(r.name)}">${vitScene(r, false)}</button>` : ''; };
function vitList() {
  const on = new Set(vitSlots(vitRec()).filter(Boolean).map(x => x.c + '#' + x.st)), hit = vq.trim() ? new Set(match(vq, { own: true }).map(c => c.id)) : null, L = holdings().filter(h => h.q > 0 && byId.has(h.c) && !on.has(h.c + '#' + h.s) && (!hit || hit.has(h.c))).sort((a, b) => (b.p || 0) - (a.p || 0)).slice(0, 60);
  return L.length ? `<div class="grid">${L.map(h => `<button class="card${special(h.c)}"${tint(h.c)} data-a="vput" data-c="${esc(h.c)}" data-st="${esc(h.s)}">${vitCard({ c: h.c, st: h.s })}<strong>${esc(nameOf(h.c))}</strong><span class="dim">${esc(stName(h.c, h.s))}</span></button>`).join('')}</div>` : `<p class="dim">${vq ? 'No tienes cartas con ese nombre.' : holdings().length ? 'Ya están todas en la vitrina.' : 'Primero agrega cartas a tu colección.'}</p>`;
}
function vitPick(i) { vpick = i; vq = ''; cur = { k: 'vit' }; sheet(`${head('Poner en la vitrina')}<input id="vq" placeholder="Buscar en mis cartas" aria-label="Buscar en mis cartas" autocomplete="off"><div id="vql">${vitList()}</div>`); $('#sheet').scrollTop = 0; }
function vitSwap(a, b) { const l = vitRec().s.slice(); while (l.length < 12) l.push(null); [l[a], l[b]] = [l[b], l[a]]; vmove = -1; vitSave({ s: l }); }
document.addEventListener('input', e => { if (e.target.id === 'vq') { vq = e.target.value; $('#vql').innerHTML = vitList(); } });
document.addEventListener('change', e => { if (e.target.id === 'vtt') vitSave({ name: e.target.value.trim() || 'Mi vitrina' }); });
document.addEventListener('keydown', e => { if (e.target.id === 'vtt' && e.key === 'Enter') e.target.blur(); if (e.key === 'Escape' && vmove >= 0) { vmove = -1; render(); } });

/* arrastrar: con el mouse de inmediato, con el dedo después de mantener apretado */
const vtAt = (x, y) => document.elementsFromPoint(x, y).map(z => z.closest?.('.vts:not(.mini) .vtc')).find(z => z && z !== vd?.el);
function vdOn() { vd.on = true; vmove = -1; vd.el.classList.add('drg'); if (vd.touch) navigator.vibrate?.(20); }
function vdEnd(ok) { const d = vd; vd = null; if (!d) return; clearTimeout(d.t); if (!d.on) return; vdAt = Date.now(); const to = ok && d.to; d.el.classList.remove('drg'); d.to?.classList.remove('ovr'); if (to) { d.el.style.transform = ''; navigator.vibrate?.(12); return vitSwap(+d.el.dataset.i, +to.dataset.i); } slideBack2(d.el); }
const slideBack2 = el => { const t = el.style.transform; el.style.transform = ''; if (!calm() && t) el.animate([{ transform: t }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' }); };
document.addEventListener('pointerdown', e => { const el = e.target.closest?.('.vts:not(.mini) .vtc:not(.em)'); if (!el || !e.isPrimary || e.button) return; const touch = e.pointerType !== 'mouse'; vd = { el, id: e.pointerId, x: e.clientX, y: e.clientY, touch, t: touch ? setTimeout(() => vd?.el === el && vdOn(), 260) : 0 }; });
document.addEventListener('pointermove', e => {
  if (!vd || e.pointerId !== vd.id) return; const dx = e.clientX - vd.x, dy = e.clientY - vd.y; if (!vd.on) { if (Math.hypot(dx, dy) < 7) return; if (vd.touch) { clearTimeout(vd.t); vd = null; return; } vdOn(); }
  vd.el.style.transform = `translate(${dx}px,${dy}px) scale(1.1) rotate(${Math.max(-8, Math.min(8, dx / 14))}deg)`; const to = vtAt(e.clientX, e.clientY); if (to !== vd.to) { vd.to?.classList.remove('ovr'); to?.classList.add('ovr'); vd.to = to; }
});
document.addEventListener('pointerup', e => { if (vd?.id === e.pointerId) vdEnd(true); }); document.addEventListener('pointercancel', e => { if (vd?.id === e.pointerId) vdEnd(false); });
document.addEventListener('touchmove', e => { if (vd?.on && e.cancelable) e.preventDefault(); }, { passive: false }); document.addEventListener('dragstart', e => { if (e.target.closest?.('.vts')) e.preventDefault(); }); document.addEventListener('contextmenu', e => { if (e.target.closest?.('.vts') && !fine()) e.preventDefault(); });

/* imagen para compartir */
async function vitImg() {
  const r = vitRec(), L = vitSlots(r), rows = r.n, [, A, B, C, D, E] = VBG[r.bg] || VBG.noche, W = 1080, H = [1080, 1350, 1350, 1920][rows - 1], ink = vitLight(r.bg) ? '#141b33' : '#fff', k = document.createElement('canvas'); k.width = W; k.height = H; const x = k.getContext('2d'), F = (w, s) => `${w} ${s}px ui-rounded,"SF Pro Rounded",system-ui,"Segoe UI",Roboto,sans-serif`;
  const bm = await Promise.all(L.map(o => o ? cardBmp({ c: o.c, st: o.st }) : null)), g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, A); g.addColorStop(1, B); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; let s = 76; do x.font = F(800, s); while (x.measureText(r.name).width > W - 100 && (s -= 4) > 30); x.fillText(r.name, W / 2, 100);
  const top = 170, rh = (H - top - 60) / rows, h = Math.min(rh - 64, 290 * 88 / 63), w = h * 63 / 88, gap = Math.min(330, w + 44);
  for (let q = 0; q < rows; q++) {
    const base = top + (q + 1) * rh - 34, lr = rh * .52, lg = x.createRadialGradient(0, 0, 10, 0, 0, lr); lg.addColorStop(0, E + '55'); lg.addColorStop(1, E + '00'); x.save(); x.translate(W / 2, base - h * .5); x.scale(W * .5 / lr, 1); x.fillStyle = lg; x.fillRect(-lr, -lr, lr * 2, lr * 2); x.restore();
    x.fillStyle = C; x.fillRect(40, base - 6, W - 80, 16); x.fillStyle = D; x.fillRect(40, base + 10, W - 80, 20);
    const row = L.slice(q * 3, q * 3 + 3); row.forEach((o, j) => {
      if (!o) return; const cx = W / 2 + (j - 1) * gap, y = base - h, b = bm[q * 3 + j]; x.save(); x.shadowColor = '#000a'; x.shadowBlur = 26; x.shadowOffsetY = 8; x.beginPath(); x.roundRect(cx - w / 2, y, w, h, w * .045); x.fillStyle = '#d5dcef'; x.fill(); x.shadowColor = 'transparent'; x.clip();
      if (b) { const z = Math.max(w / b.width, h / b.height); x.drawImage(b, cx - b.width * z / 2, y + h / 2 - b.height * z / 2, b.width * z, b.height * z); b.close?.(); } else { x.fillStyle = '#141b33'; let t = nameOf(o.c); x.font = F(700, 30); while (t.length > 3 && x.measureText(t).width > w - 24) t = t.slice(0, -2) + '…'; x.fillText(t, cx, y + h / 2); }
      x.restore();
    });
  }
  return new File([await new Promise(f => k.toBlob(f, 'image/jpeg', .92))], 'mi-vitrina.jpg', { type: 'image/jpeg' });
}
async function vitShare() {
  const me = cur = { k: 'oimg', files: [] }, T = 'Tu vitrina en imagen'; opics.forEach(u => URL.revokeObjectURL(u)); opics = []; sheet(`${head(T)}<p role="status">Armando la imagen con las fotos de tus cartas.</p>`);
  try { me.files = [await vitImg()]; } catch { if (cur === me) sheet(`${head(T)}<p>No pude armar la imagen. Revisa tu conexión y prueba otra vez.</p>`); return; } if (cur !== me) return; opics = [URL.createObjectURL(me.files[0])]; const can = navigator.canShare?.({ files: me.files });
  sheet(`${head(T)}<div class="two">${can ? '<button class="pri" data-a="oshare">Compartir</button>' : ''}<button${can ? '' : ' class="pri"'} data-a="osave">Descargar</button></div><div class="opv"><img src="${opics[0]}" alt="${esc(vitRec().name)}"></div>`);
}
const VIT = {
  vbg: e => vitSave({ bg: e.v }), vrow: e => { vmove = -1; vitSave({ n: +e.v }); }, vshare: vitShare, vclear: () => vitSave({ s: [] }, 'Vitrina vacía'),
  vfill: () => { const had = new Set(), l = holdings().filter(h => h.q > 0 && !h.odd && byId.has(h.c)).sort((a, b) => (b.p || 0) - (a.p || 0)).filter(h => !had.has(h.c) && had.add(h.c)).slice(0, vitRec().n * 3).map(h => ({ c: h.c, st: h.s })); vitSave({ s: l }); },
  vtap: e => {
    if (Date.now() - vdAt < 350) return; const i = +e.i, x = vitSlots(vitRec())[i]; if (vmove >= 0) { if (vmove === i) { vmove = -1; return render(); } return vitSwap(vmove, i); } if (!x) return vitPick(i);
    cur = { k: 'vit' }; vpick = i; sheet(`${head(nameOf(x.c))}<div class="vtm">${vitCard(x)}</div><div class="two"><button class="pri" data-a="vsee">Ver la carta</button><button data-a="vmv">Mover</button><button data-a="vchg">Cambiar por otra</button><button data-a="voff">Quitar</button></div>`);
  },
  vsee: () => { const x = vitSlots(vitRec())[vpick]; openCard(x.c, x.st); $('#sheet').scrollTop = 0; }, vmv: () => { vmove = vpick; close(); render(); }, vchg: () => vitPick(vpick),
  voff: () => { const l = vitRec().s.slice(); l[vpick] = null; close(); vitSave({ s: l }, 'Quitada de la vitrina'); }, vput: e => { const l = vitRec().s.slice(); while (l.length < 12) l.push(null); l[vpick] = { c: e.c, st: e.st }; close(); vitSave({ s: l }); $(`.vtc[data-i="${vpick}"]`)?.animate?.(calm() ? [] : [{ transform: 'translateY(-40px) scale(1.15)', opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,1.3,.4,1)' }); },
};
