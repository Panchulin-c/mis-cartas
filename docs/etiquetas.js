'use strict';
/* Etiquetas con código para carpetas y cajas: se imprimen, se leen con la cámara y abren lo que hay adentro. Se carga antes que app.js.
   El código es la dirección de la app con #b=<id> (main = caja principal); no lleva datos de las cartas. */
const LSIZE = { big: { c: 2, r: 5, t: 'Grandes', n: 10 }, small: { c: 3, r: 8, t: 'Chicas', n: 24 } }, LW = 1700, LH = 2200; // hoja carta a 200 puntos por pulgada
let tagB = (location.hash.match(/^#b=([\w-]{1,40})$/) || [])[1] || ''; if (tagB) history.replaceState(null, '', location.pathname);
const tagUrl = id => `${/github\.io$/.test(location.hostname) || NUBE && !NB_LOCAL ? location.origin + location.pathname.replace(/[^/]*$/, '') : 'https://panchulin-c.github.io/mis-cartas/'}#b=${id}`, tagPlaces = () => [...all('binder').sort((a, b) => a.name.localeCompare(b.name)).map(b => ({ id: b.id, n: b.name, t: 'Carpeta', c: COLORS[b.color] || COLORS.azul })), { id: 'main', n: boxName(''), t: 'Caja', c: '#a87842' }, ...all('box').sort((a, b) => a.name.localeCompare(b.name)).map(b => ({ id: b.id, n: b.name, t: b.deck ? 'Mazo armado' : 'Caja', c: '#a87842' }))];
const tagTop = id => { const P = places(), l = id === 'main' ? P.rest : recs.get(id)?.type === 'binder' ? [...P.slots.get(id).values()].filter(x => !x.gone).map(x => ({ c: x.c, s: sk(x) })) : P.boxes.get(id) || []; return l.slice().sort((a, b) => (lpS(b) || 0) - (lpS(a) || 0))[0]; };
async function tagPage(L, size) { // una hoja lista para imprimir
  const { c, r } = LSIZE[size], k = document.createElement('canvas'); k.width = LW; k.height = LH; const x = k.getContext('2d'), M = 90, w = (LW - 2 * M) / c, h = (LH - 2 * M) / r, big = size === 'big'; x.fillStyle = '#fff'; x.fillRect(0, 0, LW, LH);
  const bm = await Promise.all(L.map(p => { const t = big && tagTop(p.id); return t ? cardBmp({ c: t.c, st: t.s }).catch(() => null) : null; }));
  L.forEach((p, i) => {
    const X = M + i % c * w, Y = M + (i / c | 0) * h; x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); const bar = big ? 34 : 20; x.fillStyle = p.c; x.fillRect(X, Y, bar, h);
    const q = qrcode(4, 'L'); q.addData(tagUrl(p.id)); q.make(); const n = q.getModuleCount(), m = Math.floor((h - (big ? 60 : 40)) / (n + 8)), Q = m * n, qx = X + w - Q - m * 4 - (big ? 14 : 4), qy = Y + (h - Q) / 2; x.fillStyle = '#000'; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (q.isDark(a, b)) x.fillRect(qx + b * m, qy + a * m, m, m);
    const tx = X + bar + (big ? 34 : 20), tw = qx - m * 3 - tx; let ty = Y + (big ? 40 : 34); const b = bm[i]; if (b) { const ih = 170; x.save(); x.beginPath(); x.roundRect(tx, ty, tw, ih, 18); x.clip(); const z = tw * 1.12 / b.width; x.drawImage(b, tx - tw * .06, ty + ih / 2 - b.height * z * .32, b.width * z, b.height * z); x.restore(); ty += ih + 22; }
    x.textAlign = 'left'; x.textBaseline = 'top'; let z = b ? 50 : big ? 58 : 38, ls1; const wrap = () => { x.font = fiFont(800, z); const out = []; for (const wd of p.n.split(/\s+/)) { const t = out.length ? `${out.at(-1)} ${wd}` : wd; if (out.length && x.measureText(t).width <= tw) out[out.length - 1] = t; else out.push(wd); } return out; }; while ((ls1 = wrap()).length > (b ? 2 : 3) || ls1.some(t => x.measureText(t).width > tw)) if ((z -= 2) < 18) break;
    if (!b) ty = Y + (h - ls1.length * z * 1.12 - (big ? 48 : 34)) / 2; x.fillStyle = '#141b33'; ls1.slice(0, 4).forEach((t, j) => x.fillText(t, tx, ty + j * z * 1.12, tw)); x.font = fiFont(600, big ? 30 : 22); x.fillStyle = '#4c5678'; x.fillText(p.t, tx, ty + Math.min(4, ls1.length) * z * 1.12 + 8, tw); x.restore();
    x.strokeStyle = '#aab3cc'; x.lineWidth = 2; x.setLineDash([10, 10]); x.strokeRect(X, Y, w, h); x.setLineDash([]);
  });
  return new File([await new Promise(r => k.toBlob(r, 'image/png'))], 'etiquetas.png', { type: 'image/png' });
}
let tagT = 0, tagU = [];
function drawTags() {
  const o = cur, P = tagPlaces(), L = P.filter(p => o.on.has(p.id)), can = !!navigator.canShare?.({ files: [new File(['x'], 'x.png', { type: 'image/png' })] }), pg = Math.ceil(L.length / LSIZE[o.size].n);
  sheet(`${head('Imprimir etiquetas')}<p class="dim">Pega una en cada carpeta o caja. Al leerla con la cámara, ves lo que hay adentro.</p>
  <div class="seg" role="group" aria-label="Tamaño">${Object.entries(LSIZE).map(([k, s]) => `<button data-a="tagsize" data-v="${k}" class="${o.size === k ? 'on' : ''}" aria-pressed="${o.size === k}">${s.t}</button>`).join('')}</div>
  <div class="chips">${P.map(p => `<button data-a="tagpick" data-v="${esc(p.id)}" class="wa ${o.on.has(p.id) ? 'on' : ''}" aria-pressed="${o.on.has(p.id)}"><i class="tgd" style="background:${p.c}"></i>${esc(p.n)}</button>`).join('')}</div>
  <div class="tgp" id="tgp" aria-live="polite">${L.length ? '<p>Armando la hoja…</p>' : '<p>Elige al menos una.</p>'}</div>${pg > 1 ? `<p class="dim ctr">Son ${pg} hojas.</p>` : ''}
  <div class="two"><button class="pri" data-a="tagprint" disabled>Imprimir</button><button data-a="${can ? 'tagshare' : 'tagsave'}" disabled>${can ? 'Compartir hoja' : 'Descargar hoja'}</button></div><p class="dim">Hoja tamaño carta. Si tu celular no abre la impresora, comparte la hoja e imprímela desde ahí.</p>`);
  clearTimeout(tagT); o.files = null; const n = o.n = (o.n || 0) + 1; if (L.length) tagT = setTimeout(async () => {
    let f; try { const z = LSIZE[o.size].n; f = []; for (let i = 0; i < L.length; i += z) f.push(await tagPage(L.slice(i, i + z), o.size)); } catch { if (cur === o && n === o.n) $('#tgp').innerHTML = '<p>No pude armar la hoja. Prueba otra vez.</p>'; return; }
    if (cur !== o || n !== o.n) return; o.files = f; tagU.forEach(u => URL.revokeObjectURL(u)); tagU = f.map(x => URL.createObjectURL(x)); $('#tgp').innerHTML = `<img src="${tagU[0]}" alt="Hoja con ${L.length} ${L.length === 1 ? 'etiqueta' : 'etiquetas'}">`; document.querySelectorAll('[data-a=tagprint],[data-a=tagshare],[data-a=tagsave]').forEach(b => { b.disabled = false; });
  }, 120);
}
function openPlace(id) { // abre la carpeta o caja de una etiqueta
  const r = recs.get(id); if (id !== 'main' && (!r || r.del || !/^(binder|box)$/.test(r.type))) return false; if ($('#sheet').open) close(); sub = 'bind'; tab = 'cards'; bk.mv = -1; msel = null; typeF = ''; bk.p = 0; limit = 120; bk.id = r?.type === 'binder' ? id : ''; bk.box = r?.type === 'binder' ? '' : id; render(); scrollTo(0, 0); return true;
}
function openTag(last) { // al entrar desde la cámara del celular
  if (!tagB || guest) return; if (openPlace(tagB) && (tagB !== 'main' || stock().size)) { tagB = ''; return; } if (!last) return; tagB = ''; cur = { k: 'tag' };
  sheet(`${head('Etiqueta')}<p>${stock().size ? 'Esa carpeta o caja ya no existe.' : 'Aquí no están tus cartas. Abre Mis cartas desde el ícono de tu inicio y toca <b>Leer etiqueta</b> en Carpetas.'}</p>`);
}
async function readerSheet() {
  cur = { k: 'lector' }; const me = cur; sheet(`${head('Leer etiqueta')}<div class="lct"><video id="lcv" playsinline muted autoplay></video><i aria-hidden="true"></i></div><p id="lcm" class="ctr" role="status">Apunta al código de la etiqueta.</p>`); let st;
  try { st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } }); } catch { if (cur === me) $('#lcm').textContent = 'No pude abrir la cámara. Dale permiso en los ajustes del navegador.'; return; }
  const v = $('#lcv'), live = () => cur === me && v?.isConnected && $('#sheet').open, off = () => st.getTracks().forEach(t => t.stop()); if (!live()) return off(); v.srcObject = st; v.play().catch(() => {}); const k = document.createElement('canvas'); k.width = k.height = 600; const x = k.getContext('2d', { willReadFrequently: true });
  const go = () => { if (!live()) return off(); if (v.videoWidth && !document.hidden) { const s = Math.min(v.videoWidth, v.videoHeight); x.drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, 0, 0, 600, 600); let t = ''; try { t = readQR(x.getImageData(0, 0, 600, 600).data, 600, 600); } catch { } if (t) { const id = t.match(/#b=([\w-]{1,40})$/)?.[1]; if (id && openPlace(id)) { navigator.vibrate?.(25); return off(); } $('#lcm').textContent = id ? 'Esa carpeta o caja ya no existe.' : 'Ese código no es de una etiqueta tuya.'; } } setTimeout(go, 130); }; go();
}
const TAGS = {
  labels: e => { cur = { k: 'tags', size: ls.get('tagsz') === 'small' ? 'small' : 'big', on: new Set(e.v ? [e.v] : tagPlaces().map(p => p.id)) }; drawTags(); $('#sheet').scrollTop = 0; }, lector: () => readerSheet(),
  tagsize: e => { cur.size = e.v; ls.set('tagsz', e.v); drawTags(); }, tagpick: e => { if (!cur.on.delete(e.v)) cur.on.add(e.v); drawTags(); },
  tagprint: async () => { if (!cur.files) return; let p = $('#prn'); if (!p) { p = document.createElement('div'); p.id = 'prn'; document.body.append(p); } p.innerHTML = tagU.map(u => `<img src="${u}" alt="">`).join(''); await Promise.all([...p.children].map(i => i.decode().catch(() => {}))); print(); },
  tagshare: async () => { if (!cur.files) return; try { await navigator.share({ files: cur.files }); } catch (e) { if (e.name !== 'AbortError') toast('No se pudo compartir. Prueba con Imprimir.'); } }, tagsave: () => cur.files?.forEach((f, i) => download(`etiquetas${i ? '-' + (i + 1) : ''}.png`, 'image/png', f)),
};
if (!guest) addEventListener('hashchange', () => { const m = location.hash.match(/^#b=([\w-]{1,40})$/); if (m) { tagB = m[1]; history.replaceState(null, '', location.pathname); openTag(true); } });
