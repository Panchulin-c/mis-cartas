'use strict';
/* Ficha para vender: una imagen de una sola carta con precio, estado y contacto. Se carga antes que app.js. */
const FI_OPT = { neg: 'Precio conversable', trade: 'Acepto cambios', ship: 'Hago envíos' };
const fiFont = (w, s) => `${w} ${s}px ui-rounded,"SF Pro Rounded",system-ui,"Segoe UI",Roboto,sans-serif`;
const fiPrefs = () => parse('ficha', { fmt: 'post', neg: false, trade: false, ship: false });
const fiCond = k => COND[k].replace(/ \(.*/, ''), fiBits = o => { const [v, g] = o.st.split('|'), t = vName(o.c, v); return [LANG[g] || '', t && t !== 'Normal' ? t : '', fiCond(o.kd)].filter(Boolean); };
const fiCash = o => o.val == null ? 'A convenir' : money(o.val), fiMore = o => ['trade', 'ship'].filter(k => o[k]).map(k => FI_OPT[k]);
function fiText(o) { const c = byId.get(o.c); return [`Vendo ${nameOf(o.c)} ${code(c)}`, `${c.set.es}. ${fiBits(o).join(', ')}`, fiCash(o) + (o.neg && o.val != null ? ', conversable' : ''), fiMore(o).join('. '), ls.get('ocon') || ''].filter(Boolean).join('\n'); }
async function fiDraw(o, b, con) { // o: {c, st, kd, val, fmt, neg, trade, ship, own}, b: foto
  const W = 1080, story = o.fmt === 'story', H = story ? 1920 : 1350, k = document.createElement('canvas'); k.width = W; k.height = H; const x = k.getContext('2d'), c = byId.get(o.c), tone = TINT[tyOf(c)] || '#7c8bb5';
  const fit = (t, w) => { if (x.measureText(t).width <= w) return t; while (t.length > 1 && x.measureText(t + '…').width > w) t = t.slice(0, -1); return t.trim() + '…'; }, size = (t, w, s, max, min) => { let z = max; do x.font = fiFont(w, z); while (x.measureText(t).width > s && (z -= 2) > min); return fit(t, s); };
  x.fillStyle = '#141b33'; x.fillRect(0, 0, W, H);
  if (b) { // el fondo es la misma carta, muy desenfocada
    const m = document.createElement('canvas'); m.width = 10; m.height = Math.round(10 * H / W); const y = m.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(b, b.width * .08, b.height * .1, b.width * .84, b.height * .42, 0, 0, m.width, m.height); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    const n = document.createElement('canvas'); n.width = 90; n.height = Math.round(90 * H / W); const z = n.getContext('2d'); z.imageSmoothingQuality = 'high'; z.drawImage(m, 0, 0, n.width, n.height); x.drawImage(n, 0, 0, W, H);
  }
  x.globalAlpha = .28; x.fillStyle = tone; x.fillRect(0, 0, W, H); x.globalAlpha = 1; const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#141b3366'); gr.addColorStop(.5, '#141b3399'); gr.addColorStop(.72, '#141b33f2'); gr.addColorStop(1, '#141b33'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
  const top = story ? 230 : 56, ch = story ? 940 : 770, r = b ? Math.min(1.25, Math.max(.6, b.width / b.height)) : 63 / 88, ow = o.own ? Math.min(W - 120, ch * r) : ch * 63 / 88, oh = o.own ? ow / r : ch, cx = W / 2, cy = top + ch / 2;
  x.save(); x.shadowColor = '#000a'; x.shadowBlur = 70; x.shadowOffsetY = 26; x.fillStyle = '#d5dcef'; x.beginPath(); x.roundRect(cx - ow / 2, cy - oh / 2, ow, oh, o.own ? 28 : ow * .045); x.fill(); x.restore();
  x.save(); x.beginPath(); x.roundRect(cx - ow / 2, cy - oh / 2, ow, oh, o.own ? 28 : ow * .045); x.clip(); x.textBaseline = 'middle'; x.textAlign = 'center';
  if (b) { const z = Math.max(ow / b.width, oh / b.height); x.drawImage(b, cx - b.width * z / 2, cy - b.height * z / 2, b.width * z, b.height * z); } else { x.fillStyle = '#141b33'; x.font = fiFont(700, 44); x.fillText(fit(nameOf(o.c), ow - 40), cx, cy); } x.restore();
  x.textAlign = 'center'; x.textBaseline = 'middle'; let y = top + ch + 66; x.fillStyle = '#fff'; x.fillText(size(nameOf(o.c), 800, W - 110, 74, 46), cx, y);
  y += 60; x.fillStyle = '#c9d3f0'; x.font = fiFont(500, 34); x.fillText(fit(`${c.set.es} · ${code(c)}`, W - 110), cx, y);
  y += 38; const P = fiBits(o), more = [...o.neg && o.val != null ? ['Conversable'] : [], ...fiMore(o)]; x.font = fiFont(700, 32); const pw = P.map(t => x.measureText(t).width + 48), tot = pw.reduce((a, w) => a + w + 14, -14); let px = cx - tot / 2; P.forEach((t, i) => { x.fillStyle = '#ffffff26'; x.beginPath(); x.roundRect(px, y, pw[i], 58, 29); x.fill(); x.fillStyle = '#fff'; x.fillText(t, px + pw[i] / 2, y + 30); px += pw[i] + 14; });
  y += 86; const cash = size(fiCash(o), 900, W - 260, 92, 50), w = x.measureText(cash).width + 90; x.fillStyle = '#ffcb05'; x.beginPath(); x.roundRect(cx - w / 2, y, w, 124, 34); x.fill(); x.fillStyle = '#141b33'; x.fillText(cash, cx, y + 65);
  y += story ? 178 : 158; const foot = more.join(' · '); if (foot) { x.font = fiFont(600, 32); x.fillStyle = '#c9d3f0'; x.fillText(fit(foot, W - 100), cx, y); y += story ? 58 : 46; } if (con) { x.font = fiFont(700, 38); x.fillStyle = '#fff'; x.fillText(fit(con, W - 100), cx, y); }
  if (!o.own && b) { x.font = fiFont(500, 22); x.fillStyle = '#ffffffb3'; x.textAlign = 'right'; x.save(); x.translate(cx + ow / 2 + 26, cy + oh / 2); x.rotate(-Math.PI / 2); x.textAlign = 'left'; x.fillText('Foto referencial', 0, 0); x.restore(); }
  return new File([await new Promise(r => k.toBlob(r, 'image/jpeg', .92))], `vendo-${norm(c.en).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'carta'}.jpg`, { type: 'image/jpeg' });
}
let fiT = 0;
function drawFicha() {
  const o = cur, on = recs.get(offId(o.c, o.st)), sale = on && !on.del, can = !!navigator.canShare?.({ files: [new File(['x'], 'x.jpg', { type: 'image/jpeg' })] }), own = have(o.c, o.st) > 0;
  sheet(`${head('Ficha para vender')}<div class="fic"><div class="fiv ${o.fmt}" id="fiv" aria-live="polite"><p>Armando tu ficha…</p></div><div class="fio">
  <div class="two"><label>Precio (${esc(cur1())})<input id="fival" type="number" inputmode="decimal" min="0" step="any" value="${o.val ?? ''}" placeholder="A convenir"></label><label>Estado<select id="ficd">${opts(COND, o.kd)}</select></label></div>
  <div class="seg" role="group" aria-label="Tamaño">${[['post', 'Publicación'], ['story', 'Historia']].map(([k, t]) => `<button data-a="fifmt" data-v="${k}" class="${o.fmt === k ? 'on' : ''}" aria-pressed="${o.fmt === k}">${t}</button>`).join('')}</div>
  <div class="chips">${Object.entries(FI_OPT).map(([k, t]) => `<button data-a="fiopt" data-v="${k}" class="${o[k] ? 'on' : ''}" aria-pressed="${!!o[k]}">${t}</button>`).join('')}</div>
  <label>Tu WhatsApp o Instagram<input id="ficon" maxlength="60" value="${esc(ls.get('ocon') || '')}" placeholder="Opcional" autocomplete="off"></label>
  ${can ? '<button class="pri big1" data-a="fishare" disabled>Compartir</button>' : ''}<div class="two"><button class="${can ? '' : 'pri'}" data-a="fisave" disabled>Descargar</button><button data-a="fitext">Copiar texto</button></div>
  <div class="two"><label class="fip">${o.own ? 'Cambiar mi foto' : 'Usar una foto mía'}<input id="fifile" type="file" accept="image/*"></label>${o.own ? '<button data-a="ficat">Usar la del catálogo</button>' : ''}</div>
  <p class="dim">${o.own ? 'Tu foto no se guarda ni se sube a ninguna parte.' : 'Una foto real de tu carta da más confianza, sobre todo en cartas caras.'}</p>
  ${own && !sale ? '<button data-a="fisale">Agregar a mi lista en venta</button>' : ''}<button class="link" data-a="card" data-c="${esc(o.c)}" data-st="${esc(o.st)}">Ver la carta</button></div></div>`); fiMake();
}
async function fiMake() { // vuelve a armar la imagen; no deja compartir una anterior con datos viejos
  clearTimeout(fiT); const o = cur, n = o.n = (o.n || 0) + 1, btn = v => document.querySelectorAll('[data-a=fishare],[data-a=fisave]').forEach(b => { b.disabled = v; }); o.files = null; btn(true);
  if (!o.own && o.b === undefined) o.b = await cardBmp({ c: o.c, st: o.st }); if (cur !== o || n !== o.n) return;
  let f; try { f = await fiDraw(o, o.own || o.b, ls.get('ocon') || ''); } catch { if (cur === o) $('#fiv').innerHTML = '<p>No pude armar la imagen. Prueba otra vez.</p>'; return; }
  if (cur !== o || n !== o.n) return; o.files = [f]; opics.forEach(u => URL.revokeObjectURL(u)); opics = [URL.createObjectURL(f)]; $('#fiv').innerHTML = `<img src="${opics[0]}" alt="${esc(`Ficha: ${fiText(o).replace(/\n/g, '. ')}`)}">`; btn(false);
}
const fiSoon = () => { cur.files = null; cur.n = (cur.n || 0) + 1; document.querySelectorAll('[data-a=fishare],[data-a=fisave]').forEach(b => { b.disabled = true; }); clearTimeout(fiT); const me = cur; fiT = setTimeout(() => { if (cur === me) fiMake(); }, 350); };
const fiKeep = () => ls.set('ficha', JSON.stringify({ fmt: cur.fmt, neg: cur.neg, trade: cur.trade, ship: cur.ship }));
const FICHA = {
  ficha: e => { const r = recs.get(offId(e.c, e.st)), p = r && !r.del ? r.val == null ? null : nice(convert(r.val, r.cur)) : nice(stPrice(e.c, e.st)); cur = { k: 'ficha', c: e.c, st: e.st, kd: unsk(e.st).k || '', val: p, ...fiPrefs() }; drawFicha(); $('#sheet').scrollTop = 0; },
  fifmt: e => { cur.fmt = e.v; fiKeep(); drawFicha(); }, fiopt: (e, b) => { cur[e.v] = !cur[e.v]; fiKeep(); b.classList.toggle('on', cur[e.v]); b.setAttribute('aria-pressed', cur[e.v]); fiMake(); }, ficat: () => { cur.own = null; drawFicha(); },
  fishare: async () => { if (!cur.files) return; const files = cur.files, text = fiText(cur); try { await navigator.share(navigator.canShare({ files, text }) ? { files, text } : { files }); } catch (e) { if (e.name !== 'AbortError') toast('No se pudo compartir. Prueba con Descargar.'); } },
  fisave: () => { if (cur.files) download(cur.files[0].name, 'image/jpeg', cur.files[0]); }, fitext: async () => { try { await navigator.clipboard.writeText(fiText(cur)); toast('Texto copiado'); } catch { toast('No pude copiar el texto en este equipo'); } },
  fisale: () => { putAll([{ ...offRec(cur.c, cur.st, 1), val: cur.val }], 'Puesta en venta'); drawFicha(); },
};
document.addEventListener('input', e => { const t = e.target; if (cur?.k !== 'ficha') return; if (t.id === 'fival') { cur.val = t.value === '' || !(+t.value >= 0) ? null : +t.value; fiSoon(); } if (t.id === 'ficon') { ls.set('ocon', t.value.trim()); fiSoon(); } });
document.addEventListener('change', async e => { const t = e.target; if (cur?.k !== 'ficha') return; const o = cur;
  if (t.id === 'ficd') { o.kd = t.value; fiMake(); } if (t.id === 'fival') { const r = recs.get(offId(o.c, o.st)); if (r && !r.del) putAll([{ ...r, val: o.val, cur: cur1(), ...offMk(r.c, r.st) }]); }
  if (t.id === 'fifile' && t.files[0]) try { const b = await createImageBitmap(t.files[0], { imageOrientation: 'from-image' }); if (cur === o) { o.own = b; drawFicha(); } } catch { toast('No pude abrir esa foto. Prueba con otra.'); } });
