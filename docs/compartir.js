'use strict';
/* Compartir: un enlace que lleva dentro solo las cartas elegidas, y la página que ve quien lo abre. Nada se sube a ningún lado. */
const guest = location.hash.startsWith('#v='), MAXSH = 500;
let sh = null, G = null; // sh: lo que estoy por compartir; G: lo que me compartieron
const shOpt = () => ({ p: {}, det: true, qty: true, pick: true, ...parse('sho', {}) }), shSave = o => ls.set('sho', JSON.stringify(o));
const PRC = { '': 'Sin precio', mine: 'Mi precio', 1: 'Precio de hoy', '.9': 'Hoy −10%', '.8': 'Hoy −20%' };
const waOf = t => { const d = String(t || '').replace(/\D/g, ''); return /[a-z@]/i.test(t || '') || d.length < 8 ? '' : d.length === 9 && d[0] === '9' ? '56' + d : d; };
function openShare(kind, title, items, book) { // items: { c, s, q, i?, p? }
  items = items.filter(x => byId.has(x.c)); if (!items.length) return toast('No hay cartas para compartir'); let cut = 0;
  if (items.length > MAXSH) { cut = items.length; const top = new Set(items.slice().sort((a, b) => (stPrice(b.c, b.s) || 0) - (stPrice(a.c, a.s) || 0)).slice(0, MAXSH)); items = items.filter(x => top.has(x)); }
  sh = { kind, title, items, book, cut }; cur = { k: 'share' }; drawShare();
}
const shPrice = (x, m) => m === '' ? null : m === 'mine' ? x.p ?? null : (p => p == null ? null : nice(p * +m))(stPrice(x.c, x.s));
function shItems() { const o = shOpt(), m = o.p[sh.kind] ?? (sh.kind === 'offer' ? 'mine' : ''); return sh.items.map(x => { const [v, g, k] = x.s.split('|'); return { c: x.c, s: o.det ? x.s : `${v}|${g === 'ja' ? 'ja' : ''}|`, q: o.qty ? x.q || 1 : 1, p: shPrice(x, m), i: x.i }; }); }
const detOf = x => { const [v, g, k] = x.s.split('|'); return [LS[g], vName(x.c, v), k ? k.toUpperCase() : g ? 'NM' : ''].filter(Boolean).join(' · '); };
function drawShare() {
  const o = shOpt(), m = o.p[sh.kind] ?? (sh.kind === 'offer' ? 'mine' : ''), l = shItems(), n = l.length, wish = sh.kind === 'wish', tog = (k, t, s) => `<button class="tg" data-a="shtog" data-v="${k}" role="switch" aria-checked="${!!o[k]}"><span>${t}${s ? `<small>${s}</small>` : ''}</span><i></i></button>`;
  sheet(`${head('Compartir')}<div class="shp">${l.slice().sort((a, b) => (stPrice(b.c, b.s) || 0) - (stPrice(a.c, a.s) || 0)).slice(0, 3).map(x => `<div class="card"${tint(x.c)}>${pic(x.c, 2, x.s.split('|')[1], x.s.split('|')[0])}${x.q > 1 ? `<span class="q num">${x.q}</span>` : ''}<strong>${esc(nameOf(x.c))}</strong>${m !== '' ? `<b class="num">${x.p == null ? 'A convenir' : money(x.p)}</b>` : ''}${o.det && !wish ? `<span class="dim">${esc(detOf(x))}</span>` : ''}</div>`).join('')}</div>
  <p class="dim ctr">Así se ven. ${sh.cut ? `Son ${sh.cut} cartas: van las ${MAXSH} de más valor.` : `${n === 1 ? 'Va 1 carta' : `Van ${n} cartas distintas`}, nada más de tu colección.`}</p>
  ${wish ? '' : `<div class="chips strip pch" role="group" aria-label="Precio">${Object.entries(PRC).filter(([k]) => k !== 'mine' || sh.kind === 'offer').sort(([a], [b]) => ['', 'mine', '1', '.9', '.8'].indexOf(a) - ['', 'mine', '1', '.9', '.8'].indexOf(b)).map(([k, t]) => `<button data-a="shpr" data-v="${k}" class="${k === m ? 'on' : ''}" aria-pressed="${k === m}">${t}</button>`).join('')}</div>`}
  <div class="tgs">${wish ? '' : tog('det', 'Idioma y estado') + tog('qty', 'Cuántas tengo')}${tog('pick', wish ? 'Que marquen las que tienen' : 'Que elijan y me escriban', 'Te llega el mensaje con la lista')}</div>
  <div class="two"><label>Título<input id="shti" maxlength="40" value="${esc(sh.title)}" autocomplete="off"></label><label>Tu WhatsApp o Instagram<input id="ocon" maxlength="60" value="${esc(ls.get('ocon') || '')}" placeholder="Opcional" autocomplete="off"></label></div>
  <button class="pri big1" data-a="shlink">${ico('send')}Enviar enlace</button><div class="two"><button data-a="shsee">Ver cómo queda</button><button data-a="shimg">Crear imagen</button><button data-a="shtext">Copiar como texto</button></div>
  <p class="dim">Quien abra el enlace ve las cartas como están hoy. Si cambias algo, envía uno nuevo.</p>`);
}
/* empaquetar: ids sin repetir la expansión, comprimido y dentro del enlace */
const toU64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unU64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u, T, k) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new T(k))).arrayBuffer());
async function packShare() {
  const o = shOpt(), S = [], at = s => { const i = S.indexOf(s); return i < 0 ? S.push(s) - 1 : i; }; let set = '', next = 0; const l = shItems().map(x => { const id = byId.get(x.c).set.id, c = id === set ? x.c.slice(id.length) : x.c; set = id; const r = [c, at(x.s), x.q > 1 ? x.q : 0, x.p ?? 0, x.i != null && x.i !== next ? x.i - next : 0]; if (x.i != null) next = x.i + 1; while (r.length > 1 && !r.at(-1)) r.pop(); return r.length > 1 ? r : c; });
  const m = o.p[sh.kind] ?? (sh.kind === 'offer' ? 'mine' : ''), b = sh.book, D = { t: sh.title, k: sh.kind, b: b ? [b.cols, b.rows, b.color] : 0, m: m === '' || sh.kind === 'wish' ? 0 : cur1(), d: +!!o.det, e: +!!o.pick, w: ls.get('ocon') || '', s: S, l };
  const raw = new TextEncoder().encode(JSON.stringify(D)); let u = raw, f = '0'; try { u = await pipe(raw, CompressionStream, 'deflate-raw'); f = '1'; } catch { u = raw; }
  return `${location.origin}${location.pathname}#v=${f}${toU64(u)}`;
}
async function unpackShare(h) {
  let u = unU64(h.slice(1)); if (h[0] === '1') u = await pipe(u, DecompressionStream, 'deflate-raw'); if (u.length > 2e6) throw 0; const D = JSON.parse(new TextDecoder().decode(u)), str = (x, n) => String(x ?? '').slice(0, n); let set = '', next = 0;
  const S = (D.s || []).map(x => str(x, 20)), num = x => Number.isFinite(+x) ? +x : 0;
  const B = Array.isArray(D.b) ? { cols: Math.min(4, Math.max(1, num(D.b[0]) | 0)), rows: Math.min(4, Math.max(1, num(D.b[1]) | 0)), color: str(D.b[2], 12) } : null;
  const l = D.l.slice(0, 1000).map(r => { r = Array.isArray(r) ? r : [r]; let c = str(r[0], 60); if (c[0] === '-') c = set + c; else set = c.slice(0, c.lastIndexOf('-')); const i = Math.max(0, Math.min(5000, next + (num(r[4]) | 0))); next = i + 1; return { c, s: S[num(r[1])] || '||', q: Math.max(1, num(r[2]) | 0), p: num(r[3]) || null, i }; });
  return { t: str(D.t, 40) || 'Cartas', k: str(D.k, 8), b: B, m: /^[A-Z]{3}$/.test(D.m) ? D.m : '', d: !!D.d, e: !!D.e, w: str(D.w, 60), l, on: new Set(), view: B ? 'book' : 'grid', p: 0, q: '' };
}

/* ---------- lo que ve quien recibe el enlace ---------- */
async function bootGuest() {
  document.body.classList.add('guest'); document.title = 'Cartas compartidas'; addEventListener('hashchange', () => location.reload());
  try { G = await unpackShare(location.hash.slice(3)); document.title = G.t; } catch { $('#main').innerHTML = empty('Este enlace está incompleto. Pide que te lo envíen de nuevo.'); return; }
  $('#main').innerHTML = '<p class="dim ctr">Abriendo las cartas</p>'; idb = await openDb(); extra = await kvGet('extra') || extra; liga = await kvGet('liga') || liga; staffs = await kvGet('staffs') || staffs; pre = await kvGet('pre') || pre; const c = await kvGet('catalog'); if (c) useCatalog(c);
  start3(); if (cards.length) guestRender(); loadCatalog().then(() => { if (!cards.length) $('#main').innerHTML = empty('No pude cargar las cartas. Revisa tu conexión y vuelve a abrir el enlace.'); });
}
const gPrice = x => G.m ? x.p == null ? 'A convenir' : money(x.p, G.m) : '', gYes = () => G.k === 'wish' ? 'La tengo' : 'Me interesa';
const gName = x => nameOf(x.c), gSub = x => [code(byId.get(x.c)), G.d && G.k !== 'wish' ? detOf(x) : ''].filter(Boolean).join(' · ');
function guestRender() {
  if (!G || !cards.length || flip) return; G.L = G.l.map((x, n) => ({ ...x, n })).filter(x => byId.has(x.c)); const n = G.L.reduce((s, x) => s + x.q, 0), book = G.b && G.view === 'book', top = G.L.slice().sort((a, b) => rk(byId.get(b.c)) - rk(byId.get(a.c)))[0];
  if (book) { const per = G.b.cols * G.b.rows, m = new Map(G.L.map(x => [x.i, x])), pages = Math.floor(Math.max(0, ...m.keys()) / per) + 1; LB = { pages, p: Math.min(G.p, pages - 1), two: wide() && pages > 1, set: p => { G.p = p; guestRender(); }, html: p => `<div class="page">${Array.from({ length: per }, (_, j) => { const x = m.get(p * per + j); return x ? pocketHtml({ cls: G.on.has(x.n) ? ' yes' : '', label: gName(x), html: pic(x.c, 2, x.s.split('|')[1], x.s.split('|')[0]) + (G.m ? `<em class="num">${gPrice(x)}</em>` : '') }, 'gsee', x.n) : '<span class="pk em"></span>'; }).join('')}</div>` }; }
  const a = document.activeElement?.id === 'gq', y = scrollY;
  $('#main').innerHTML = `<section class="ghd"${top ? tint(top.c) : ''}><p>${{ wish: 'Busca estas cartas', offer: 'Cartas en venta' }[G.k] || 'Cartas compartidas'}</p><h1>${esc(G.t)}</h1><p class="num">${n} ${n === 1 ? 'carta' : 'cartas'}${G.w && !waOf(G.w) ? ` · ${esc(G.w)}` : ''}</p></section>
  ${G.e ? `<p class="ctr ghint">${G.k === 'wish' ? '¿Tienes alguna? Márcala y avísale.' : '¿Te gusta alguna? Márcala y envía tu lista.'}</p>` : ''}${canCross() ? '<button class="big1" data-a="gcross">Cruzar con mis cartas</button>' : ''}
  ${G.b ? `<div class="seg gseg">${[['book', 'Carpeta'], ['grid', 'Todas juntas']].map(([k, t]) => `<button data-a="gview" data-v="${k}" class="${G.view === k ? 'on' : ''}" aria-pressed="${G.view === k}">${t}</button>`).join('')}</div>` : ''}
  ${book ? bookHtml(G.b.color, G.b.cols) : `${G.L.length > 15 ? `<input id="gq" type="search" value="${esc(G.q)}" placeholder="Buscar entre estas cartas" aria-label="Buscar entre estas cartas">` : ''}<div class="grid big2" id="ggr">${gGrid()}</div>`}
  ${G.on.size ? gBar() : ''}`; if (a) $('#gq')?.focus(); scrollTo(0, y);
}
function gGrid() { return G.L.filter(x => !G.q || norm(`${gName(x)} ${byId.get(x.c).en} ${code(byId.get(x.c))}`).includes(norm(G.q.trim()))).map(x => { const y = G.on.has(x.n), c = byId.get(x.c); return `<div class="card${special(x.c)}${y ? ' yes' : ''}"${tint(x.c)}><button class="open" data-a="gsee" data-i="${x.n}">${pic(x.c, 2, x.s.split('|')[1], x.s.split('|')[0])}${x.q > 1 ? `<span class="q num">${x.q}</span>` : ''}<strong>${esc(gName(x))}</strong><span class="ln">${sym(c)}<span>${esc(rarOf(c) || c.set.es)}</span></span><span class="ln num"><span>${esc(gSub(x))}</span></span></button><div class="foot"><b class="num">${gPrice(x)}</b>${G.e ? `<button class="plus ${y ? 'act' : 'pri'}" data-a="gpick" data-i="${x.n}" aria-pressed="${y}" aria-label="${gYes()}: ${esc(gName(x))}">${y ? '✓' : '+'}</button>` : ''}</div></div>`; }).join('') || '<p class="dim">Ninguna carta coincide.</p>'; }
function gBar() { const l = G.L.filter(x => G.on.has(x.n)), t = l.reduce((s, x) => s + (x.p || 0), 0); return `<div class="selb gb"><div><b class="num">${l.length} ${l.length === 1 ? 'carta' : 'cartas'}${t ? ` · ${money(t, G.m)}` : ''}</b><button class="lnk" data-a="gnone">Quitar</button></div><button class="pri" data-a="gsend">${waOf(G.w) ? 'Escribirle por WhatsApp' : 'Enviar mi lista'}</button></div>`; }
const gText = () => { const l = G.L.filter(x => G.on.has(x.n)), t = l.reduce((s, x) => s + (x.p || 0), 0); return [G.k === 'wish' ? `Hola, tengo estas cartas que buscas:` : `Hola, me interesan estas cartas de "${G.t}":`, ...l.map(x => `• ${gName(x)} ${gSub(x)}${G.m && x.p ? ': ' + money(x.p, G.m) : ''}`), t && l.length > 1 ? `Total: ${money(t, G.m)}` : ''].filter(Boolean).join('\n'); };
const txtShare = () => { const m = shOpt().p[sh.kind] ?? (sh.kind === 'offer' ? 'mine' : ''); return [sh.title, ...shItems().map(x => `${x.q > 1 ? x.q + ' × ' : ''}${nameOf(x.c)} ${code(byId.get(x.c))}${sh.kind !== 'wish' && detOf(x) ? ` (${detOf(x)})` : ''}${m === '' || sh.kind === 'wish' ? '' : ': ' + (x.p == null ? 'a convenir' : money(x.p))}`), ls.get('ocon') || ''].filter(Boolean).join('\n'); };
async function shImgs() {
  const m = sh.kind === 'wish' ? '' : shOpt().p[sh.kind] ?? (sh.kind === 'offer' ? 'mine' : ''), O = shItems().map(x => ({ r: { c: x.c, st: x.s }, n: x.q, p: x.p })), me = cur = { k: 'oimg', files: [] }; opics.forEach(u => URL.revokeObjectURL(u)); opics = []; const T = 'Imagen para compartir';
  sheet(`${head(T)}<p role="status">Armando la imagen con las fotos de tus cartas.</p>`);
  try { me.files = await offerPics(O, sh.title, ls.get('ocon') || '', ofmt, m !== '', x => detOf({ c: x.c, s: x.st })); } catch { if (cur === me) sheet(`${head(T)}<p>No pude armar la imagen. Revisa tu conexión y prueba otra vez.</p>`); return; }
  if (cur !== me) return; opics = me.files.map(f => URL.createObjectURL(f)); const can = navigator.canShare?.({ files: me.files }), n = me.files.length, max = n * (ofmt === 'story' ? 12 : 8);
  sheet(`${head(T)}<div class="seg">${[['post', 'Publicación o chat'], ['story', 'Historia']].map(([k, t]) => `<button data-a="shfmt" data-v="${k}" class="${k === ofmt ? 'on' : ''}">${t}</button>`).join('')}</div><div class="two">${can ? '<button class="pri" data-a="oshare">Compartir</button>' : ''}<button${can ? '' : ' class="pri"'} data-a="osave">Descargar${n > 1 ? ` las ${n}` : ''}</button><button data-a="shback">Volver</button></div>${O.length > max ? `<p class="dim">Entran ${max} cartas en 10 imágenes. Para mostrarlas todas, usa el enlace.</p>` : ''}<div class="opv">${opics.map((u, i) => `<img src="${u}" alt="Imagen ${i + 1} de ${n}">`).join('')}</div>`);
}
const SHARE = {
  shbook: () => { const b = recs.get(bk.id); openShare('book', b.name, [...places().slots.get(b.id).values()].filter(x => !x.gone).sort((a, z) => a.i - z.i).map(x => ({ c: x.c, s: sk(x), q: 1, i: x.i })), b); },
  shbox: () => { const id = bk.box === 'main' ? '' : bk.box; openShare('box', boxName(id), boxItems().sort(groupBy[sort] || groupBy.qty)); },
  shoffer: () => openShare('offer', ls.get('otit') || 'Vendo cartas', offers().map(o => ({ c: o.r.c, s: o.r.st, q: o.n, p: o.p }))),
  share: () => openShare('cards', 'Mis cartas', shown(holdings()).filter(i => !typeF || tyOf(byId.get(i.c)) === typeF).map(i => ({ c: i.c, s: i.s, q: i.q }))),
  sharewish: () => openShare('wish', 'Cartas que busco', all('wish').map(r => ({ c: r.c, s: '||', q: 1 }))),
  shpr: e => { const o = shOpt(); o.p = { ...o.p, [sh.kind]: e.v }; shSave(o); drawShare(); }, shtog: e => { const o = shOpt(); o[e.v] = !o[e.v]; shSave(o); drawShare(); }, shback: () => { cur = { k: 'share' }; drawShare(); },
  shlink: async () => { const url = await packShare(); if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { return await navigator.share({ title: sh.title, text: sh.title, url }); } catch (e) { if (e.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(url); toast('Enlace copiado. Pégalo en el chat.'); } catch { sheet(`${head('Tu enlace')}<p>Cópialo y pégalo en el chat.</p><textarea id="shurl" rows="6" readonly>${esc(url)}</textarea>`); $('#shurl').select(); } },
  shsee: () => { const w = open('about:blank', '_blank'); packShare().then(u => { if (w) { w.opener = null; w.location = u; } else toast('Tu navegador bloqueó la ventana. Usa Enviar enlace.'); }); }, shimg: () => shImgs(), shfmt: e => { ofmt = e.v; ls.set('ofmt', ofmt); shImgs(); }, shtext: () => shareText(sh.title, txtShare()),
  gview: e => { G.view = e.v; guestRender(); }, gpick: e => { const i = +e.i; if (!G.on.delete(i)) G.on.add(i); navigator.vibrate?.(10); if ($('#sheet').open) SHARE.gsee(e); guestRender(); }, gnone: () => { G.on.clear(); guestRender(); },
  gsee: e => { const x = G.L.find(x => x.n === +e.i), c = byId.get(x.c), [v, g] = x.s.split('|'), y = G.on.has(x.n); cur = { k: 'gsee' }; sheet(`${head(gName(x))}<div class="big"${tint(x.c)}><button class="zb" data-a="g3d" data-i="${x.n}" aria-label="Ver en 3D">${pic(x.c, 1, g, v)}<span class="b3">Ver en 3D</span></button><div>${G.m ? `<h1 class="num" style="font-size:34px;line-height:1.1">${gPrice(x)}</h1>` : ''}<dl><dt>Número</dt><dd>${esc(code(c))}</dd><dt>Expansión</dt><dd>${esc(c.set.es)}</dd>${rarOf(c) ? `<dt>Rareza</dt><dd>${esc(rarOf(c))}</dd>` : ''}${G.d && G.k !== 'wish' ? `<dt>Versión</dt><dd>${esc(detOf(x))}</dd>` : ''}${x.q > 1 ? `<dt>Tiene</dt><dd>${x.q}</dd>` : ''}</dl></div></div>${G.e ? `<button class="${y ? 'act' : 'pri'} big1" data-a="gpick" data-i="${x.n}" aria-pressed="${y}">${y ? '✓ ' : ''}${gYes()}</button>` : ''}`); },
  g3d: e => { const x = G.L.find(x => x.n === +e.i), [v, g] = x.s.split('|'); open3([{ c: x.c, v, g, p: gPrice(x) }], 0, true); },
  gsend: () => { const w = waOf(G.w); if (w) open(`https://wa.me/${w}?text=${encodeURIComponent(gText())}`, '_blank', 'noopener'); else shareText(G.t, gText()); },
};
document.addEventListener('input', e => { const t = e.target; if (t.id === 'shti' && sh) { sh.title = t.value; if (sh.kind === 'offer') ls.set('otit', t.value); } if (t.id === 'gq') { G.q = t.value; $('#ggr').innerHTML = gGrid(); } if (t.id === 'bpage' && LB) $('#bpl').textContent = pageTxt(+t.value); });
document.addEventListener('change', e => { if (e.target.id === 'bpage' && LB) LB.set(+e.target.value); if (e.target.id === 'mto' && e.target.value !== '-') moveMany(e.target.value); });
