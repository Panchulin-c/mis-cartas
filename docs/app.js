'use strict';
/* Mis cartas. Todo se guarda primero en el equipo (IndexedDB) y luego se sincroniza con
   db.json en un repositorio privado de GitHub. Catálogo y precios vienen de TCGdex.
   Registros: mov  {kind: add|sale|trade|buy, out:[{c,v,g,k,q}], in:[...], cash, cur, date, note}
              deck {name, lines:[{c,q}|{n,q}]}   game {deck, opp, res: W|L|T, first, date, note, tour, rd}  tour y rd: torneo y ronda
              tour {name, kind, date, hour, plan, url, place, deck | dname, pos, n, w,l,t_, pts, fee, prize, cur, note}  torneo; w,l,t_ (empates; t es la hora del registro) solo si no se anotaron rondas; plan: agendado antes de jugarlo; id 'ev:<id>' si viene de docs/calendario.json
              mp   {val, cur}  mi precio para una carta, versión e idioma
              offer {c, st, q, val|null, cur}  carta en venta: pila, cuántas ofrezco y precio por copia
              cost {val, cur}  cuánto me costó cada copia que no entró por una compra (id cost:carta|versión|idioma)
              val  {val, n, cur}  cuánto valía la colección ese día   wish {c, max, cur}  carta que busco y hasta cuánto pagaría
              binder {name, cols, rows, pages, set, color}  carpeta     slot {b, i, c,v,g,k}  carta en el bolsillo i de la carpeta b
              box {name}  caja de challa   loc {b, c,v,g,k, q}  cartas en esa caja. Lo que no está en ningún lado queda en la caja principal
   watch {c}  carta cuyo precio pedí en TCGMatch     set {cur, src}
   Línea: c carta, v versión (''|h|r|f), g idioma (es|en|pt), k estado (''=NM|lp|mp|hp|dm), q cantidad.
   Las japonesas llevan 'ja:' delante del id y su idioma va implícito.
   El stock no se guarda: es la suma de los movimientos, así dos equipos nunca se pisan. */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const today = () => new Date().toLocaleDateString('sv');
const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const VAR = { '': 'Normal', h: 'Holo', r: 'Reverse', f: '1ª edición', l: 'Liga', m: 'Liga holo', g: 'Regional', p: 'Prerelease' };
const LANG = { es: 'Español', en: 'Inglés', pt: 'Portugués', ja: 'Japonés' }, LS = { es: 'ES', en: 'EN', pt: 'PT', ja: 'JP' }, LBIT = { en: 1, es: 2, pt: 4, ja: 8 };
const COND = { '': 'Casi nueva (NM)', lp: 'Poco uso (LP)', mp: 'Uso moderado (MP)', hp: 'Muy usada (HP)', dm: 'Dañada (DMG)' };
const TYPE = { Grass: 'Planta', Fire: 'Fuego', Water: 'Agua', Lightning: 'Rayo', Psychic: 'Psíquico', Fighting: 'Lucha', Darkness: 'Oscuridad', Metal: 'Metal', Fairy: 'Hada', Dragon: 'Dragón', Colorless: 'Incoloro', Trainer: 'Entrenador', Energy: 'Energía' };
const RAR = { Common: 'Común', Uncommon: 'Infrecuente', Rare: 'Rara', 'Rare Holo': 'Rara holo', 'Holo Rare': 'Rara holo', 'Double rare': 'Doble rara', 'Triple Rare': 'Triple rara', 'Ultra Rare': 'Ultra rara', 'Illustration rare': 'Ilustración rara', 'Special illustration rare': 'Ilustración especial rara', 'Hyper rare': 'Híper rara', 'Mega Hyper Rare': 'Mega híper rara', 'Secret Rare': 'Secreta', 'Shiny rare': 'Shiny rara', 'Shiny Ultra Rare': 'Shiny ultra rara', 'Amazing Rare': 'Asombrosa', 'Radiant Rare': 'Radiante', 'ACE SPEC Rare': 'AS TÁCTICO', Promo: 'Promo', 'Full Art Trainer': 'Entrenador full art', 'Character Rare': 'Personaje', 'Character Super Rare': 'Personaje súper rara' };
const isJa = id => String(id).startsWith('ja:');
const parse = (k, d) => { try { return { ...d, ...JSON.parse(ls.get(k)) }; } catch { return d; } };
const opts = (o, v) => Object.entries(o).map(([k, t]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
const KIND = { add: 'Agregadas', sale: 'Venta', trade: 'Cambio', buy: 'Compra' };

/* ---------- almacenamiento ---------- */
let idb = null;
const recs = new Map(), meta = {};
const openDb = () => new Promise(ok => {
  try {
    const r = indexedDB.open('mis-cartas-web', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('recs', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => ok(null);
  } catch { ok(null); }
});
const readAll = st => new Promise(ok => { if (!idb) return ok([]); const r = idb.transaction(st).objectStore(st).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => ok([]); });
const kvGet = k => new Promise(ok => { if (!idb) return ok(); const r = idb.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => ok(); });
const kvSet = (k, v) => { if (idb) idb.transaction('kv', 'readwrite').objectStore('kv').put(v, k); };
const store = r => { recs.set(r.id, r); if (idb) idb.transaction('recs', 'readwrite').objectStore('recs').put(r); };
const all = type => [...recs.values()].filter(r => r.type === type && !r.del);

function put(r, msg) {
  const old = recs.get(r.id);
  store({ ...r, t: Math.max(Date.now(), (old?.t || 0) + 1), dirty: 1 });
  changed();
  if (msg) toast(msg, () => put(old ? { ...old } : { ...r, del: 1 }));
}
function putAll(rs, msg) { // varios registros en un solo paso, con un solo Deshacer
  const old = rs.map(r => recs.get(r.id) || { ...r, del: 1 }); for (const r of rs) store({ ...r, t: Math.max(Date.now(), (recs.get(r.id)?.t || 0) + 1), dirty: 1 });
  changed(); if (msg) toast(msg, () => putAll(old));
}
function changed() { stockMemo = null; render(); clearTimeout(syncT); syncT = setTimeout(sync, 2500); clearTimeout(priceT); priceT = setTimeout(() => loadPrices(), 400); }
let priceT;

/* ---------- sincronización con GitHub ---------- */
const OWNER = 'Panchulin-c', REPO = 'mis-cartas-datos';
const FILE = `https://api.github.com/repos/${OWNER}/${REPO}/contents/db.json`;
let key = new URLSearchParams(location.hash.slice(1)).get('k') || ls.get('key') || '';
if (key) ls.set('key', key); // la clave queda en la URL para que sobreviva a "Agregar a inicio"
let syncT, syncing = false, online = null, problem = '', etag = '', sha = '', wait = 0;
const gh = (url, o = {}) => fetch(url, { cache: 'no-store', ...o, headers: { authorization: 'Bearer ' + key, accept: 'application/vnd.github+json', ...o.headers }, signal: AbortSignal.timeout(20000) });
const b64 = t => { const u = new TextEncoder().encode(t); let b = ''; for (let i = 0; i < u.length; i += 8192) b += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(b); };
const unb64 = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0)));
function fail(msg) { const e = new Error(msg); e.known = true; return e; }

async function pull0() { // trae lo que hicieron los otros equipos
  const r = await gh(FILE, etag ? { headers: { 'if-none-match': etag } } : {});
  if (r.status === 304) return;
  if (r.status === 401) throw fail('La clave no sirve o venció. Crea una nueva en Ajustes.');
  if (r.status === 404) throw fail(`La clave no tiene acceso a ${REPO}. Revisa que elegiste ese repositorio.`);
  if (r.status === 403 || r.status === 429) throw fail('GitHub rechazó la conexión por ahora. Se reintentará solo.');
  if (!r.ok) throw new Error(r.status);
  const f = await r.json(), tag = r.headers.get('etag') || '';
  if (f.sha !== sha) {
    let txt = f.content;
    if (txt) txt = unb64(txt);
    else { const b = await gh(`https://api.github.com/repos/${OWNER}/${REPO}/git/blobs/${f.sha}`); if (!b.ok) throw new Error(b.status); txt = unb64((await b.json()).content); }
    const remote = JSON.parse(txt).recs || {}; let news = false;
    for (const x of Object.values(remote)) {
      if (!x || typeof x.id !== 'string' || typeof x.type !== 'string' || !Number.isFinite(x.t)) continue;
      const mine = recs.get(x.id);
      if (!mine || x.t > mine.t) { store({ ...x, dirty: 0 }); news = true; }
    }
    for (const m of [...recs.values()]) if (!m.dirty && !(remote[m.id]?.t >= m.t)) store({ ...m, dirty: 1 }); // falta allá: se reenvía
    if (news) { stockMemo = null; softRender(); setTimeout(() => loadPrices(), 300); }
  }
  sha = f.sha; etag = tag;
}
async function push() { // siempre después de pull0: sube el conjunto completo
  const list = [...recs.values()].map(({ dirty, rev, ...x }) => x), sent = [...recs.values()].filter(x => x.dirty).map(x => [x.id, x.t]);
  if (!sent.length) return;
  const doc = '{"recs":{\n' + list.map(x => JSON.stringify(x.id) + ':' + JSON.stringify(x)).join(',\n') + '\n}}';
  const r = await gh(FILE, { method: 'PUT', body: JSON.stringify({ message: 'Mis cartas', content: b64(doc), sha }) });
  if (r.status === 409 || r.status === 422) { sha = etag = ''; throw new Error('otro equipo guardó antes'); }
  if (r.status === 403 || r.status === 404) throw fail('La clave solo puede leer. Necesita Contents: Read and write.');
  if (!r.ok) throw new Error(r.status);
  sha = (await r.json()).content.sha; etag = '';
  for (const [id, t] of sent) { const x = recs.get(id); if (x.t === t) store({ ...x, dirty: 0 }); }
}
async function sync() {
  if (!key) return;
  if (syncing) { again = true; return; }
  syncing = true; clearTimeout(syncT); again = false;
  try { await pull0(); await push(); wait = 0; problem = ''; setOnline(true); loadTm(); }
  catch (e) { problem = e.known ? e.message : ''; wait = Math.min(60000, (wait || 1500) * 2); setOnline(false, true); syncT = setTimeout(sync, wait); }
  syncing = false;
  if (again) syncT = setTimeout(sync, 1000);
}
let again = false;
function setOnline(v, force) { if (online !== v || force) { online = v; softRender(); } }

/* ---------- TCGMatch: lo consulta un proceso del repositorio privado y deja tcgmatch.json ---------- */
let tm = { cards: {} }, tmTag = '', tmAt = 0;
async function loadTm() {
  if (!key || Date.now() - tmAt < 25000) return; tmAt = Date.now();
  try {
    const r = await gh(FILE.replace('db.json', 'tcgmatch.json'), { headers: { accept: 'application/vnd.github.raw+json', ...(tmTag ? { 'if-none-match': tmTag } : {}) } });
    if (!r.ok) return;
    const d = await r.json(); if (!d?.cards) return;
    tm = d; tmTag = r.headers.get('etag') || ''; kvSet('tm', d); softRender();
    if (cur?.k === 'card' && !/^(mp|wmax)$/.test(document.activeElement?.id)) drawCard();
  } catch {}
}
const westOf = id => isJa(id) ? byId.get(id)?.tw : id;
const tmKey = (w, v) => isLiga(v) ? `${w}|${v}` : w; // las de liga son otra ficha en TCGMatch
const tmCard = (id, v) => { const w = westOf(id), t = w && tm.cards[tmKey(w, v)]; return t && !t.none ? t : null; };
function tmOf(id, g, v) { const t = tmCard(id, v), x = t && (g ? t.by?.[g] : t.all); return x && x.n > 0 && (x.mkt || x.mid || x.low) ? x : null; }
const tmVal = x => convert(x.mkt || x.mid || x.low, 'CLP');
const tmUrl = t => `https://tcgmatch.cl/producto/catalogo/${+t.id}`;

/* ---------- precios (directo desde TCGdex) ---------- */
const API = 'https://api.tcgdex.net/v2', HOUR = 3600e3;
let prices = { cards: {}, fx: null, fxAt: 0 };
async function getJson(url) { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (r.status === 404) return null; if (!r.ok) throw new Error(r.status); return r.json(); }
const pos = x => (typeof x === 'number' && x > 0 ? x : null);
function readPrice(c) {
  const vd = (c.variants_detailed || []).filter(x => !x.stamp && !/jumbo/i.test(x.size || '')), any = k => c.pricing?.[k] || vd.map(x => x.pricing?.[k]).find(Boolean) || {};
  const t = any('tcgplayer'), m = any('cardmarket'), v = c.variants || {};
  const tp = (...ks) => { for (const k of ks) if (pos(t[k]?.marketPrice) ?? pos(t[k]?.midPrice)) return { low: pos(t[k].lowPrice), mkt: pos(t[k].marketPrice), mid: pos(t[k].midPrice), id: t[k].productId }; return null; };
  const T = { n: tp('normal', 'unlimited'), h: tp('holofoil', 'unlimited-holofoil'), r: tp('reverse-holofoil'), f: tp('1st-edition', '1st-edition-holofoil') };
  const usd = Object.fromEntries(Object.entries(T).map(([k, x]) => [k, x && (x.mkt ?? x.mid)])), tr = pos(m.trend) ?? pos(m.avg), foil = pos(m['trend-holo']);
  return {
    at: Date.now(), usd, T, il: c.illustrator || '', hp: c.hp || 0,
    eur: v.normal || !v.holo ? { n: tr, h: v.holo && !v.reverse ? foil : null, r: v.reverse ? foil : null } : { n: null, h: tr, r: v.reverse ? foil : null },
    a30: pos(m.avg30), a7: pos(m.avg7), low: pos(m.low), tr: pos(m.trend),
    cm: m.idProduct || vd.map(x => x.thirdParty?.cardmarket).find(Boolean) || 0, tp: (T.n || T.h || T.r || T.f)?.id || vd.map(x => x.thirdParty?.tcgplayer).find(Boolean) || 0,
  };
}
async function fetchPrice(id, maxAge = 6 * HOUR) {
  if (isOwn(id)) return null; // su precio viene en liga.json
  const old = prices.cards[id]; if (old && Date.now() - old.at < maxAge) return old;
  const u = encodeURIComponent(id.replace(/^ja:/, '')), c = isJa(id) ? await getJson(`${API}/ja/cards/${u}`) : await getJson(`${API}/en/cards/${u}`) || await getJson(`${API}/es/cards/${u}`);
  if (c) { prices.cards[id] = readPrice(c); clearTimeout(saveT); saveT = setTimeout(() => kvSet('prices2', { ...prices, busy: false }), 500); }
  return prices.cards[id] || null;
}
let saveT, more = false;
async function loadPrices(maxAge = 6 * HOUR) {
  if (prices.busy) { more = true; return; }
  const ids = new Set();
  for (const r of recs.values()) if (!r.del) for (const l of [...(r.lines || []), ...(r.out || []), ...(r.in || []), ...(r.type === 'wish' ? [r] : [])]) if (l.c) ids.add(l.c);
  const due = [...ids].filter(id => !isOwn(id) && Date.now() - (prices.cards[id]?.at || 0) > maxAge);
  for (const id in prices.cards) if (!ids.has(id) && Date.now() - prices.cards[id].at > 48 * HOUR) delete prices.cards[id];
  const fx = !prices.fx || Date.now() - prices.fxAt > maxAge;
  if (!due.length && !fx) return snap();
  prices.busy = true; let bad = 0;
  if (fx) try { const r = (await getJson('https://open.er-api.com/v6/latest/USD')).rates; prices.fx = { USD: 1, EUR: r.EUR, CLP: r.CLP }; prices.fxAt = Date.now(); } catch {}
  softRender();
  await Promise.all(Array.from({ length: 6 }, async () => { while (due.length) await fetchPrice(due.shift(), maxAge).catch(() => { bad++; }); }));
  prices.busy = false; kvSet('prices2', prices); softRender(); snap();
  if (more) { more = false; loadPrices(); }
  return bad;
}

/* ---------- cuánto vale la colección, día a día ---------- */
function holdings() { const l = []; for (const [c, o] of stock()) for (const s in o.st) { const [v, g] = s.split('|'); l.push({ c, s, g, q: o.st[s], p: price(c, v, g) }); } return l; }
const worth = l => l.reduce((s, i) => s + (i.p || 0) * i.q, 0), units = l => l.reduce((s, i) => s + i.q, 0);
function snap() { // un registro por día; se corrige si cambió la cantidad de cartas o pasaron 6 horas
  if (!prices.fx || prices.busy || !cards.length) return; const l = holdings(); if (!l.length || l.filter(i => i.p == null).length > l.length * .2) return;
  const id = 'val:' + today(), old = recs.get(id), val = Math.round(convert(worth(l), conf().cur, 'USD') * 100) / 100, n = units(l);
  if (!(val > 0) || (old && (old.val === val || (old.n === n && Date.now() - old.t < 6 * HOUR)))) return;
  put({ id, type: 'val', val, n, cur: 'USD' });
}

/* ---------- conectar un equipo ---------- */
const TOKEN_URL = `https://github.com/settings/personal-access-tokens/new?name=Mis+cartas&target_name=${OWNER}&expires_in=365&contents=write`;
function needKey() {
  cur = { k: 'key' };
  sheet(`${head('Conectar tus equipos')}<p>La clave se crea una sola vez. Si ya conectaste otro equipo, escanea el QR que aparece en sus Ajustes.</p>
  <ol><li><a href="${TOKEN_URL}" target="_blank" rel="noopener">Abre GitHub para crear la clave</a>.</li><li>En <b>Repository access</b> marca <b>Only select repositories</b> y elige <b>${REPO}</b>.</li><li>En <b>Permissions</b>, revisa que <b>Contents</b> diga <b>Read and write</b>.</li><li>Toca <b>Generate token</b>, copia la clave y pégala aquí.</li></ol>
  <input id="key" type="password" aria-label="Clave" placeholder="github_pat_…" autocomplete="off"><button class="pri" data-a="savekey">Conectar</button>`);
}

/* ---------- catálogo y búsqueda ---------- */
let sets = [], cards = [], rars = [], types = [], byId = new Map(), bySet = new Map(), jaOf = new Map(), catAt = 0;
function useCatalog(c) {
  if (c.v !== 2) return;
  catAt = c.at; rars = c.rars; types = c.types;
  sets = c.sets.map(([id, en, es, n, ab, p, pt, d]) => ({ id, en, es, n, ab, p, d, ja: isJa(id) }));
  byId = new Map(); bySet = new Map(); jaOf = new Map();
  cards = c.cards.map(([s, l, en, es, f, pt, a, ra, ty, vb, ja, tw, lb, no]) => { // lb y no: solo en cartas de liga con ficha propia
    const set = sets[s], num = norm(lb ? (no || l).split('/')[0] : l).replace(/^0+(?=.)/, '');
    const o = { id: set.id + '-' + l, s, set, l, num, en, es: es || en, f, a, ra, ty, vb, ja: ja || '', lb: lb || '', no: no || '', tot: lb ? +(no || '').split('/')[1] || 0 : set.n, hay: ' ' + norm(`${en} ${es || ''} ${pt || ''} ${ja || ''} ${set.ab} ${set.id.replace('ja:', '')} ${set.es} ${set.en} ${lb || ''}`), nm: [en, es || en, pt || en, ja || en].map(norm).join('|') };
    byId.set(o.id, o);
    for (const k of [set.ab, set.id.replace('ja:', '')]) if (k) { const q = k.toLowerCase() + ' ' + num; if (!set.ja || !bySet.has(q)) bySet.set(q, o); }
    return o;
  });
  c.cards.forEach((x, i) => { if (x[11] >= 0) { const w = cards[x[11]]; cards[i].tw = w.id; if (!jaOf.has(w.id)) jaOf.set(w.id, []); jaOf.get(w.id).push(cards[i].id); } });
}
async function loadCatalog() {
  getJson('staff.json').then(x => { if (x) { staffs = x; kvSet('staffs', x); } }).catch(() => {});
  getJson('meta.json').then(x => { if (x?.decks) { rec30 = x; kvSet('rec30', x); softRender(); } }).catch(() => {});
  getJson('calendario.json').then(x => { if (x?.ev) { evs = x; kvSet('evs', x); softRender(); } }).catch(() => {});
  getJson('pre.json').then(x => { if (x) { pre = x; kvSet('pre', x); softRender(); } }).catch(() => {});
  getJson('liga.json').then(x => { if (x) { liga = x; kvSet('liga', x); softRender(); } }).catch(() => {});
  getJson('imagenes.json').then(x => { if (x) { extra = x; kvSet('extra', x); softRender(); } }).catch(() => {});
  try { const c = await getJson('catalog.json?v=2'); if (c?.v === 2 && c.at !== catAt) { useCatalog(c); kvSet('catalog', c); stockMemo = null; softRender(); } } catch {}
}
function match(q, f = {}) { // f: own, ja (true|false|undefined), set, type, rar, ver
  const toks = norm(q).split(/\s+/).filter(Boolean);
  let num = null, total = null; const words = [];
  for (const t of toks) {
    const m = t.match(/^([a-z]*\d+[a-z]?)\/([a-z-]*\d+)$/);
    if (m) { num = m[1].replace(/^0+(?=.)/, ''); total = +m[2].replace(/\D/g, ''); } else words.push(t);
  }
  const full = `|${words.join(' ')}|`, st = stock(), out = [], bit = { n: 1, h: 2, r: 4, f: 8 }[f.ver];
  for (const c of cards) {
    if (f.ja !== undefined && c.set.ja !== f.ja) continue;
    if (f.own && !st.has(c.id)) continue;
    if (f.set && c.set.id !== f.set) continue;
    if (f.type && types[c.ty] !== f.type) continue;
    if (f.rar && rars[c.ra] !== f.rar) continue;
    if (bit && !(c.vb & bit)) continue;
    if (f.ver === 'l' && (!liga[c.id] || c.set.id === 'ligapre')) continue;
    if (f.ver === 'p' && !isPre(c)) continue;
    if (f.ver === 's' && !/staff/i.test(c.lb)) continue;
    if (f.miss && st.has(c.id)) continue;
    if (num !== null && (c.num !== num || (total && c.tot !== total))) continue;
    let score = (c.lb ? 0 : c.s / 1000) + (st.has(c.id) ? 3 : 0), ok = true;
    for (const w of words) {
      if (c.num === w.replace(/^0+(?=.)/, '')) score += 6;
      else if (c.nm.startsWith(w) || c.nm.includes('|' + w)) score += 4;
      else if (c.hay.includes(' ' + w)) score += 1;
      else if ((w.length > 2 || /[^ -~]/.test(w)) && c.nm.includes(w)) score += .5;
      else if (w === 'liga' && liga[c.id]) score += 1;
      else if (w === 'prerelease' && isPre(c)) score += 1;
      else if (/^regional(es)?$/.test(w) && (liga[c.id]?.[7] || liga[c.id]?.[4] === 3)) score += 1;
      else { ok = false; break; }
    }
    if (words.length && `|${c.nm}|`.includes(full)) score += 2; // el nombre exacto va antes que los que solo lo contienen
    if (ok) { c.score = score; out.push(c); }
  }
  return out.sort((a, b) => b.score - a.score);
}
const find = (q, f, max = 40) => q.trim() ? match(q, f).slice(0, max) : [];
const nameOf = c => byId.get(c)?.es || c;
const code = c => c.lb ? [c.no, c.lb].filter(Boolean).join(' · ') : `${c.l}${c.set.n ? '/' + String(c.set.n).padStart(/^\d{3}$/.test(c.l) ? 3 : 1, '0') : ''}`;
const setCode = c => c.set.ab || c.set.id.replace('ja:', '').toUpperCase();
const setLine = id => { const c = byId.get(id); return c ? `${c.set.es} · ${code(c)}` : ''; };
const rarOf = c => { const x = (rars[c.ra] || '').trim(); return RAR[x] || x; };
const vOpts = c => { // versiones que existen de esa carta; '' es la principal
  const b = c?.vb || 0, o = { '': b & 1 || !(b & 2) ? 'Normal' : 'Holo' };
  if (b & 1 && b & 2) o.h = 'Holo'; if (b & 4) o.r = 'Reverse'; if (b & 8) o.f = '1ª edición';
  const x = c && liga[c.id]; if (x?.[5] && b === 4) { o[''] = 'Reverse'; delete o.r; } else if (x && !x[5]) { if (x[0]) o.l = 'Liga'; if (x[2]) o.m = 'Liga holo'; if (x[7]) o.g = 'Regional'; }
  if (Array.isArray(pre[c?.id])) o.p = 'Prerelease'; else if (pre[c?.id] && Object.keys(o).length === 1) o[''] = 'Prerelease';
  return o;
};
const vName = (id, v) => vOpts(byId.get(id))[v] || VAR[v];
let pre = {}; // prerelease: id -> producto si la promo es de prerelease, o [producto, USD] si la carta normal también existe con ese sello
let staffs = {}; // cartas con versión Staff: id -> [fichas Staff]
let liga = {}; // cartas con sello de liga: id -> [producto, USD, productoHolo, USDholo, sello, propia, grupo]: ver liga.mjs
const isOwn = id => liga[id]?.[5] > 0; // no es versión de otra carta: tiene ficha propia
const isLiga = v => v === 'l' || v === 'm' || v === 'g' || v === 'p'; // con sello: precio propio
const isPre = c => !!pre[c.id] || /prerelease/i.test(c.lb);
const ligaUsd = (id, v) => v === 'p' ? pre[id]?.[1] || null : liga[id]?.[v === 'g' ? 8 : v === 'm' || v === 'h' ? 3 : 1] || null; // v: l, m, g, o '' y h en fichas propias
let extra = {}; // cartas sin imagen en TCGdex -> producto de TCGplayer
function imgUrl(c, hi, g, v) {
  const o = c && liga[c.id], sp = !c || isOwn(c.id) ? 0 : v === 'p' ? pre[c.id]?.[0] : v === 'g' ? o?.[7] : v === 'm' ? o?.[2] : v === 'l' ? o?.[0] : 0; // con sello: su propia foto
  if (sp) return `https://tcgplayer-cdn.tcgplayer.com/product/${+sp}_in_${hi ? '1000x1000' : '200x200'}.jpg`;
  if (c && isOwn(c.id)) return `https://tcgplayer-cdn.tcgplayer.com/product/${+liga[c.id][0]}_in_${hi ? '1000x1000' : '200x200'}.jpg`;
  if (c && (!c.f || !c.set.p) && extra[c.id]) return `https://tcgplayer-cdn.tcgplayer.com/product/${+extra[c.id]}_in_${hi ? '1000x1000' : '200x200'}.jpg`;
  if (!c?.f || !c.set.p) return '';
  const k = c.set.ja ? 'ja' : [g, 'es', 'en', 'pt'].find(x => c.f & LBIT[x]);
  return `https://assets.tcgdex.net/${k}/${c.set.p}/${c.l}/${hi ? 'high' : 'low'}.webp`;
}
function pic(id, hi, g, v) {
  const c = byId.get(id), other = c?.tw || (c && !c.set.ja && jaOf.get(id)?.[0]), own = imgUrl(c, hi, g, v), u = own || imgUrl(byId.get(other), hi, g);
  if (!u) return `<div class="pic"${tint(id)}><div class="ph">${esc(nameOf(id))}<br>${esc(c ? code(c) : '')}</div></div>`;
  const set = hi === 2 && u.includes('/high.webp') ? ` srcset="${esc(u.replace('/high.webp', '/low.webp'))} 245w, ${esc(u)} 600w" sizes="(min-width:800px) 170px, 44vw"` : '';
  return `<div class="pic"${hi === 2 ? tint(id) : ''}><img loading="lazy" src="${esc(set ? u.replace('/high.webp', '/low.webp') : u)}"${set} alt="${esc(nameOf(id))}">${own ? '' : `<i class="ref">Imagen en ${c.set.ja ? 'otro idioma' : 'japonés'}</i>`}</div>`;
}

/* ---------- stock y precios ---------- */
let stockMemo = null;
const lg = l => isJa(l.c) ? 'ja' : l.g || '';
const sk = l => `${l.v || ''}|${lg(l)}|${l.k || ''}`; // versión|idioma|estado
const unsk = s => { const [v, g, k] = s.split('|'); return { v, g: g === 'ja' ? '' : g, k }; };
const stName = (c, s) => { const [v, g, k] = s.split('|'); return [LS[g] || 'Sin idioma', vName(c, v), k ? k.toUpperCase() : 'NM'].join(' · '); };
function stock(skip) { // Map cartaId -> {total, st: {pila: cantidad}}
  if (!skip && stockMemo) return stockMemo;
  const m = new Map();
  const add = (l, sg) => { let o = m.get(l.c); if (!o) m.set(l.c, o = { total: 0, st: {} }); const k = sk(l); o.st[k] = (o.st[k] || 0) + sg * l.q; o.total += sg * l.q; if (!o.st[k]) delete o.st[k]; };
  for (const r of all('mov')) { if (r.id === skip) continue; (r.in || []).forEach(l => add(l, 1)); (r.out || []).forEach(l => add(l, -1)); }
  for (const [k, o] of m) if (!Object.keys(o.st).length) m.delete(k);
  if (!skip) stockMemo = m;
  return m;
}
const have = (c, s, skip) => stock(skip).get(c)?.st[s] || 0;
const conf = () => recs.get('settings') || { id: 'settings', type: 'set', cur: 'CLP', src: 'auto' };
function convert(x, from, to = conf().cur) {
  if (x == null || from === to) return x ?? null;
  const f = prices.fx; return f?.[from] && f?.[to] ? x / f[from] * f[to] : null;
}
const mpId = (c, v, g) => `mp:${c}|${v || ''}|${g || ''}`;
function mine(c, v, g) { const m = recs.get(mpId(c, v, g)); return m && !m.del ? convert(m.val, m.cur) : null; }
function market(c, v, src) { // precio de una fuente, en mi moneda
  if (isOwn(c)) return src === 'usd' ? convert(ligaUsd(c, v), 'USD') : null;
  if (isLiga(v)) return src === 'usd' ? convert(ligaUsd(c, v), 'USD') : null;
  const o = prices.cards[c]?.[src]; if (!o) return !prices.cards[c] && src === 'usd' && !v && rec30.p[c] ? convert(rec30.p[c], 'USD') : null; // precio de los mazos recomendados, mientras no se consulte la carta
  return convert(v === 'h' ? o.h : v === 'r' ? o.r : v === 'f' ? o.f : o.n ?? o.h ?? o.r, src.toUpperCase());
}
function price(c, v = '', g = '') {
  if (isJa(c)) g = 'ja';
  const m = mine(c, v, g); if (m != null) return m;
  if (conf().src === 'auto' && (!v || isLiga(v))) { const t = tmOf(c, g, v); if (t) return tmVal(t); } // TCGMatch no separa holo de reverse
  const s = conf().src, first = s === 'usd' || s === 'eur' ? s : ['es', 'pt', 'ja'].includes(g) ? 'eur' : 'usd';
  return market(c, v, first) ?? market(c, v, first === 'usd' ? 'eur' : 'usd');
}
const lp = l => price(l.c, l.v, l.g);
const money = (x, cur = conf().cur) => x == null ? '—' : new Intl.NumberFormat('es-CL', { style: 'currency', currency: cur, maximumFractionDigits: cur === 'CLP' ? 0 : 2 }).format(x || 0).replace(/^(\D*)-/, '−$1');
const value = lines => (lines || []).reduce((s, l) => s + (lp(l) || 0) * l.q, 0);
const signed = r => convert(r.cash || 0, r.cur || 'CLP') || 0;

/* agrega o quita unidades; junta toques seguidos en un solo registro */
let lastTap = null;
const M = parse('mode', { g: 'es', v: '', k: '' }); // cómo se agregan las cartas al tocar +
const saveM = () => ls.set('mode', JSON.stringify(M));
function modeFor(c) { const o = byId.get(c), v = M.v in vOpts(o) ? M.v : ''; return sk({ c, v, g: M.g === 'ja' ? 'es' : M.g, k: M.k }); }
function tap(c, s, d) {
  if (d < 0 && have(c, s) <= 0) return;
  const old = lastTap && recs.get(lastTap.id), side = d > 0 ? 'in' : 'out', key = c + s + side;
  const r = old && !old.del && lastTap.k === key && Date.now() - lastTap.at < 60000
    ? { ...old, [side]: [{ ...old[side][0], q: old[side][0].q + 1 }] }
    : { id: uid(), type: 'mov', kind: 'add', date: today(), in: [], out: [], [side]: [{ c, ...unsk(s), q: 1 }] };
  lastTap = { id: r.id, k: key, at: Date.now() };
  put(r, `${d > 0 ? '+' : '−'}${r[side][0].q} ${nameOf(c)} (${stName(c, s)})`);
}

/* ---------- vistas ---------- */
let tab = 'home', typeF = '', moreC = false, sub = 'cards', span = 90, sort = 'value', setF = '', langF = '', limit = 120;
const F = { set: '', type: '', rar: '', ver: '', own: false, miss: false, sort: '', open: false };
const langSeg = () => `<div class="seg" role="group" aria-label="Idioma">${Object.entries(LANG).map(([k, t]) => `<button data-a="lang" data-v="${k}" class="${M.g === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
let found = [], allSets = false;
function resHtml() {
  const q = $('#q').value.trim(), ja = M.g === 'ja', any = q || F.set || F.type || F.rar || F.ver || F.own || F.miss;
  if (!cards.length) return '<p>Cargando el catálogo de cartas.</p>';
  if (!any) { found = []; return `<h2>Agregar cartas</h2><div class="adds"><button class="pri" data-a="scan"><strong>Escanear</strong><span>Con la cámara o una foto</span></button><button data-a="qfocus"><strong>Escribir</strong><span>Nombre o número impreso</span></button><button data-a="paste"><strong>Pegar lista</strong><span>Muchas de una vez</span></button></div><h2>Expansiones</h2><div class="exps">${sets.filter(s => s.ja === ja && s.p).slice(-(allSets ? 999 : 18)).reverse().map(s => setTile(s)).join('')}</div>${allSets ? '' : '<div class="tools"><button data-a="allsets">Ver todas las expansiones</button></div>'}`; }
  let R = smart(q, { ...F, ja }, true), l = R.l, note = '';
  if (!l.length && q && !F.set) { R = smart(q, { ...F, ja: !ja }, true); l = R.l; if (l.length) note = `<p class="note">No está en ${ja ? 'japonés' : 'español, inglés ni portugués'}. Estas son las ${ja ? 'occidentales' : 'japonesas'}.</p>`; }
  if (!l.length && q) { R = smart(q, { ...F, ja }); l = R.l; }
  if (R.fix) note += `<p class="note"><span>Corregí tu búsqueda: <b>${esc(R.fix)}</b></span></p>`; if (R.chips.length) note += `<p class="note"><span>Entendí: <b>${esc(R.chips.join(', '))}</b></span></p>`;
  const n = (a, b) => (parseInt(a.num) || 9999) - (parseInt(b.num) || 9999) || a.num.localeCompare(b.num);
  if (F.sort === 'num' || (!F.sort && F.set && !q)) l.sort((a, b) => a.s - b.s || n(a, b));
  if (F.sort === 'rare') l.sort((a, b) => rk(b) - rk(a) || b.s - a.s || n(b, a)); if (F.sort === 'new') l.sort((a, b) => b.s - a.s || n(a, b)); if (F.sort === 'old') l.sort((a, b) => a.s - b.s || n(a, b));
  const per = new Map(); if (!F.set) for (const c of l) per.set(c.set, (per.get(c.set) || 0) + 1);
  const total = l.length; found = l.slice(0, limit);
  if (!total) return '<p>No encontré esa carta. Prueba con el número impreso, como 125/197, o quita filtros.</p>';
  const st = stock(), got = F.set ? l.filter(c => st.has(c.id)).length : 0, dimmed = F.set && got && !F.miss;
  const only = F.set && !q && !F.own && !F.miss && !F.type && !F.rar && !F.ver && !F.sort, S0 = F.set && sets.find(s => s.id === F.set);
  return `${note}${only ? setHead(S0, got, total) : ''}<div class="rbar"><p class="dim num">${total.toLocaleString('es-CL')} ${total === 1 ? 'carta' : 'cartas'}${S0 && !only ? ` en ${esc(S0.es)} · tienes ${got}` : ''}</p><button data-a="fast" class="${F.fast ? 'act' : ''}" aria-pressed="${!!F.fast}">${F.fast ? 'Marcando: toca las que tienes' : 'Marcar las que tengo'}</button></div>
  ${per.size > 1 ? `<div class="chips strip">${[...per].sort((a, b) => b[0].d.localeCompare(a[0].d)).slice(0, 20).map(([s, k]) => `<button data-a="fset" data-v="${esc(s.id)}">${esc(s.es)} <span class="dim">${k}</span></button>`).join('')}</div>` : ''}
  <div class="grid big2">${found.map((c, i) => { const h = st.get(c.id)?.total, s = modeFor(c.id), [v, g] = s.split('|'); return `<div class="card${dimmed && !h ? ' no' : ''}${special(c.id)}"${tint(c.id)}><button class="open" data-a="${F.fast ? 'tap" data-d="1" data-st="' + esc(s) : 'card'}" data-c="${esc(c.id)}">${pic(c.id, 2, M.g)}${h ? `<span class="q num">${h}</span>` : ''}<strong>${esc(c.es)}</strong><span class="ln">${sym(c)}<span>${esc(rarOf(c) || c.set.d.slice(0, 4))}</span></span><span class="ln num"><span>${esc(code(c))}${F.set ? '' : ' · ' + esc(c.set.es)}</span></span></button><div class="foot"><b class="num">${prices.cards[c.id] ? money(price(c.id, v, g)) : ''}</b><button class="plus pri" data-a="tap" data-d="1" data-st="${esc(s)}" data-c="${esc(c.id)}" aria-label="Agregar ${esc(c.es)} ${esc(vName(c.id, v))}">+</button></div></div>`; }).join('')}</div>
  ${total > found.length ? '<div class="tools"><button data-a="more">Mostrar más</button></div>' : ''}`;
}
let lazyT;
function lazyPrices() { // precios de lo que se ve, sin saturar la fuente
  clearTimeout(lazyT);
  lazyT = setTimeout(async () => {
    const q = found.slice(0, 24).map(c => c.id).filter(id => !prices.cards[id]), key = q.join(); if (!q.length) return;
    await Promise.all(Array.from({ length: 4 }, async () => { while (q.length && tab === 'find') await fetchPrice(q.shift()).catch(() => {}); }));
    if (tab === 'find' && key) showRes(true);
  }, 600);
}
function showRes(quiet) { const e = $('#res'); if (!e) return; const y = $('.strip')?.scrollLeft; e.innerHTML = resHtml(); if (y) $('.strip') && ($('.strip').scrollLeft = y); if (!quiet) lazyPrices(); }
const g = { deck: ls.get('gdeck') || '', opp: '', first: null };
/* ---------- ganancia por carta ---------- */
// Costo promedio por carta, versión e idioma. Una compra o venta de varias cartas se reparte según su precio de mercado al guardarla (l.u).
// En un cambio, lo recibido hereda lo que costó lo entregado, más o menos el dinero. Sin costo conocido no se inventa ganancia.
const costId = k => 'cost:' + k, cur1 = () => conf().cur;
function shares(l) { const w = l.map(x => l.every(y => y.u > 0) ? x.u : lp(x) || 0), ok = w.filter(x => x > 0), avg = ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : 1, z = l.map((x, i) => (w[i] || avg) * x.q), t = z.reduce((a, b) => a + b, 0) || 1; return z.map(x => x / t); }
function ledger() {
  const m = new Map(), by = new Map(), at = l => { const k = `${l.c}|${l.v || ''}|${lg(l)}`; return m.get(k) || m.set(k, { k, c: l.c, v: l.v || '', g: lg(l), q: 0, cost: 0, u: 0, sold: 0, su: 0, rev: 0, gain: 0 }).get(k); };
  const enter = (l, unit) => { const o = at(l), w = recs.get(costId(o.k)); if (unit == null && w && !w.del) unit = convert(w.val, w.cur); if (unit == null) o.u += l.q; else { o.q += l.q; o.cost += unit * l.q; } };
  const leave = l => { const o = at(l), n = Math.min(l.q, o.q), c = n ? o.cost / o.q * n : 0; o.q -= n; o.cost = o.q ? o.cost - c : 0; o.u = Math.max(0, o.u - (l.q - n)); return { o, n, c }; }; // primero salen las que tienen costo conocido
  const ord = { add: 0, buy: 0, trade: 1, sale: 2 };
  for (const r of all('mov').sort((a, b) => a.date.localeCompare(b.date) || ord[a.kind] - ord[b.kind] || a.id.localeCompare(b.id))) {
    const I = r.in || [], O = r.out || [], cash = signed(r);
    if (r.kind === 'buy') { const w = shares(I); I.forEach((l, i) => enter(l, -cash * w[i] / l.q)); continue; }
    const out = O.map(leave), full = out.every((x, i) => x.n === O[i].q);
    if (r.kind === 'sale') { const w = shares(O); let g = 0, any = false; out.forEach(({ o, n, c }, i) => { const rev = cash * w[i], p = n / O[i].q; o.sold += O[i].q; o.su += O[i].q - n; o.rev += rev; if (n) { any = true; o.gain += rev * p - c; g += rev * p - c; } }); if (any && full) by.set(r.id, g); }
    else if (r.kind === 'trade') { const c = out.reduce((a, x) => a + x.c, 0) - cash, w = shares(I), extra = full && O.length ? Math.max(0, -c) : 0; if (extra) shares(O).forEach((x, i) => { out[i].o.gain += extra * x; }); I.forEach((l, i) => enter(l, full && O.length || !O.length ? Math.max(0, c) * w[i] / l.q : null)); }
    else I.forEach(l => enter(l, null));
  }
  for (const o of m.values()) { o.p = price(o.c, o.v, o.g); o.unit = o.q ? o.cost / o.q : null; o.pend = o.q && o.p != null ? o.p * o.q - o.cost : null; o.all = o.gain + (o.pend || 0); o.known = o.q > 0 || o.sold > o.su || o.gain > 0; }
  return { l: [...m.values()], by };
}
const plusM = x => Math.abs(x) < .005 ? money(0) : (x > 0 ? '+' : '') + money(x), tone = x => x > .005 ? 'win' : x < -.005 ? 'loss' : '', stKey = o => { const st = Object.keys(stock().get(o.c)?.st || {}); return st.find(k => k.startsWith(`${o.v}|${o.g}|`)) || `${o.v}|${o.g}|`; };
let msub = 'hist', gsort = 'up', gask = false;
const holdName = o => [LS[o.g] || 'Sin idioma', vName(o.c, o.v)].join(' · ');
function gainHtml() {
  const L = ledger().l.filter(o => byId.has(o.c)), K = L.filter(o => o.known), ask = L.filter(o => o.u > 0 || o.su > 0).sort((a, b) => (b.p || 0) * (b.u + b.su) - (a.p || 0) * (a.u + a.su)), real = K.reduce((s, o) => s + o.gain, 0), pend = K.reduce((s, o) => s + (o.pend || 0), 0), tot = real + pend;
  const pct = o => o.unit > 0 && o.p != null ? (o.p / o.unit - 1) * 100 : null, by = { up: (a, b) => b.all - a.all, down: (a, b) => a.all - b.all, pct: (a, b) => (pct(b) ?? -1e9) - (pct(a) ?? -1e9), sold: (a, b) => b.gain - a.gain }, list = K.filter(o => gsort !== 'sold' || o.sold > o.su || o.gain).sort(by[gsort]);
  const askH = ask.length ? `<div class="log gask"><h2>${ask.length === 1 ? 'Falta lo que pagaste por 1 carta' : `Falta lo que pagaste por ${ask.length} cartas`}</h2><p class="dim">Pon cuánto te costó cada copia. Si te salió en un sobre, puedes poner 0.</p>${gask ? `${ask.slice(0, limit).map(o => `<div class="row">${pic(o.c, 0, o.g, o.v)}<div class="t">${esc(nameOf(o.c))}<small>${esc(holdName(o))} · ${o.u ? `tienes ${o.u} · vale ${money(o.p)}` : `vendiste ${o.su}`}</small></div><input class="gc" data-cost="${esc(o.k)}" type="number" inputmode="decimal" min="0" step="any" enterkeyhint="next" placeholder="${esc(cur1())} c/u" aria-label="Cuánto pagaste por cada ${esc(nameOf(o.c))}"></div>`).join('')}${ask.length > limit ? '<button data-a="more">Mostrar más</button>' : ''}<button class="pri" data-a="gask">Listo</button>` : '<div class="two"><button class="pri" data-a="gask">Anotar costos</button><button data-a="gtoday">Usar precio de hoy</button></div>'}</div>` : '';
  if (!K.length) return askH || empty('Cuando agregues o compres cartas, aquí verás cuánto vas ganando con cada una.');
  return `<div class="sum"><h1 class="num ${tone(tot)}">${plusM(tot)}</h1><p>${tot < 0 ? 'pérdida' : 'ganancia'} total<br><span class="dim num">Ya vendido ${plusM(real)} · Con lo que tienes ${plusM(pend)}</span></p></div>${askH}
  <div class="ofh"><h2>Por carta</h2><select id="gsort" aria-label="Ordenar">${opts({ up: 'Más ganancia', down: 'Más pérdida', pct: 'Más subió (%)', sold: 'Ya vendidas' }, gsort)}</select></div>
  ${list.slice(0, limit).map(o => { const sold = o.sold - o.su, x = gsort === 'sold' ? o.gain : o.all, pc = gsort !== 'sold' && pct(o); return `<div class="row">${pic(o.c, 0, o.g, o.v)}<button class="t" data-a="card" data-c="${esc(o.c)}" data-st="${esc(stKey(o))}">${esc(nameOf(o.c))}<small class="num">${esc(holdName(o))}${o.q ? `<br>${o.q} × pagaste ${money(o.unit)}, vale ${money(o.p)}` : ''}${sold ? `<br>Vendiste ${sold}, ${o.gain < 0 ? 'perdiste' : 'ganaste'} ${money(Math.abs(o.gain))}` : o.gain ? `<br>Ganaste ${money(o.gain)} en un cambio` : ''}</small></button><b class="num gx ${tone(x)}">${plusM(x)}${typeof pc === 'number' ? `<small>${pc > 0 ? '+' : pc < 0 ? '−' : ''}${Math.abs(Math.round(pc)).toLocaleString('es-CL')}%</small>` : ''}</b></div>`; }).join('') || '<p class="dim">Todavía no vendes cartas con costo anotado.</p>'}${list.length > limit ? '<div class="tools"><button data-a="more">Mostrar más</button></div>' : ''}
  <p class="dim" style="margin-top:12px">Si compraste o vendiste varias cartas juntas, el monto se reparte según el precio de cada una. En los cambios, lo que recibes hereda lo que te costó lo que entregaste.</p>`;
}
function gainBox(c, v, g) { // en la ficha de la carta
  const k = `${c}|${v || ''}|${g || ''}`, o = ledger().l.find(x => x.k === k); if (!o || !(o.known || o.u || o.su)) return ''; const w = recs.get(costId(k)), has = w && !w.del, sold = o.sold - o.su;
  return `<div class="side"><h3><span>Mi ganancia</span>${o.known ? `<span class="num ${tone(o.all)}">${plusM(o.all)}</span>` : ''}</h3>${o.known ? `<dl style="margin:0 0 10px">${o.q ? `<dt>Pagaste</dt><dd class="num">${money(o.unit)} cada una</dd><dt>Vale hoy</dt><dd class="num">${money(o.p)}</dd>${o.pend != null ? `<dt>Si vendes ${o.q === 1 ? 'la tuya' : `las ${o.q}`}</dt><dd class="num ${tone(o.pend)}">${plusM(o.pend)}</dd>` : ''}` : ''}${sold ? `<dt>Ya vendiste ${sold}</dt><dd class="num ${tone(o.gain)}">${plusM(o.gain)}</dd>` : o.gain ? `<dt>En un cambio</dt><dd class="num win">${plusM(o.gain)}</dd>` : ''}</dl>` : ''}
  ${o.u || o.su || has ? `<div class="two"><label>Me costó c/u (${esc(cur1())})<input id="gcost" type="number" inputmode="decimal" min="0" step="any" value="${has ? Math.round(convert(w.val, w.cur) * 100) / 100 : ''}" placeholder="0 si salió en un sobre"></label><button data-a="savecost" data-id="${esc(k)}" style="align-self:end">Guardar costo</button></div>` : ''}</div>`;
}
const costRec = (k, val) => ({ id: costId(k), type: 'cost', val, cur: cur1() });
const GAIN = {
  msub: e => { msub = e.v; gask = osel = false; limit = 120; render(); scrollTo(0, 0); }, gask: () => { gask = !gask; render(); if (gask) $('.gc')?.focus({ preventScroll: true }); },
  gtoday: () => { const l = ledger().l.filter(o => byId.has(o.c) && o.u > 0 && o.p != null); if (!l.length) return toast('Esas cartas no tienen precio todavía'); putAll(l.map(o => costRec(o.k, o.p)), l.length === 1 ? 'Costo anotado en 1 carta' : `Costo anotado en ${l.length} cartas`); },
  savecost: e => { const x = $('#gcost').value, old = recs.get(costId(e.id)); if (x === '' || !(+x >= 0)) { if (old && !old.del) put({ ...old, del: 1 }, 'Costo borrado'); } else put(costRec(e.id, +x), 'Costo guardado'); document.activeElement?.blur(); drawCard(); },
};
function saveCost(t) { // guarda sin redibujar, para pasar rápido a la siguiente
  const k = t.dataset.cost, old = recs.get(costId(k)), bad = t.value === '' || !(+t.value >= 0); if (bad && (!old || old.del)) return;
  store({ ...bad ? { ...old, del: 1 } : costRec(k, +t.value), t: Math.max(Date.now(), (old?.t || 0) + 1), dirty: 1 }); t.classList.toggle('ok', !bad); clearTimeout(syncT); syncT = setTimeout(sync, 2500);
}
/* ---------- cartas en venta e imagen para compartir ---------- */
const offId = (c, st) => `offer:${c}#${st}`, offers = () => all('offer').map(r => ({ r, n: Math.min(r.q, Math.max(0, have(r.c, r.st))), p: r.val == null ? null : convert(r.val, r.cur) })).filter(o => o.n > 0 && byId.has(o.r.c)).sort((a, b) => (b.p || 0) - (a.p || 0) || nameOf(a.r.c).localeCompare(nameOf(b.r.c)));
const nice = x => x == null ? null : cur1() === 'CLP' ? Math.max(100, Math.round(x / 100) * 100) : Math.round(x * 100) / 100, stPrice = (c, st) => { const [v, g] = st.split('|'); return price(c, v, g); };
const offRec = (c, st, q) => ({ id: offId(c, st), type: 'offer', c, st, q, val: nice(stPrice(c, st)), cur: cur1() });
let osel = false, oq = '', ofmt = ls.get('ofmt') || 'post', opics = [];
function pickOffer() {
  const on = new Set(offers().map(o => o.r.id)), l = holdings().filter(i => i.q > 0 && byId.has(i.c) && (!oq || norm(`${nameOf(i.c)} ${byId.get(i.c).en} ${code(byId.get(i.c))}`).includes(norm(oq.trim())))).sort((a, b) => (b.p || 0) - (a.p || 0));
  return `<div class="grid">${l.slice(0, limit).map(i => { const y = on.has(offId(i.c, i.s)); return `<button class="card osl${y ? ' on' : ''}"${tint(i.c)} data-a="otap" data-c="${esc(i.c)}" data-st="${esc(i.s)}" aria-pressed="${y}">${pic(i.c, 2, i.g, i.s.split('|')[0])}<span class="q num">${y ? '✓' : i.q}</span><strong>${esc(nameOf(i.c))}</strong><b class="num">${money(i.p)}</b><span class="dim">${esc(stName(i.c, i.s))}</span></button>`; }).join('') || '<p class="dim">No tienes cartas que coincidan.</p>'}</div>${l.length > limit ? '<div class="tools"><button data-a="more">Mostrar más</button></div>' : ''}`;
}
function offerHtml() {
  const O = offers(), dup = `<select id="odup" aria-label="Agregar repetidas"><option value="">Agregar repetidas</option><option value="1">Dejándome 1 de cada una</option><option value="4">Dejándome 4 de cada una</option></select>`;
  if (!holdings().length) return empty('Primero agrega tus cartas. Después eliges aquí las que quieres vender.');
  if (osel) return `<div class="ofh" style="margin-top:0"><h2>Toca las que vendes</h2><button class="pri" data-a="osel">Listo${O.length ? ` (${O.length})` : ''}</button></div><input id="oq" value="${esc(oq)}" placeholder="Buscar en mis cartas" aria-label="Buscar en mis cartas" autocomplete="off" style="margin:12px 0"><div id="opk">${pickOffer()}</div>`;
  if (!O.length) return empty('Elige las cartas que quieres vender, pon tu precio y arma una imagen para WhatsApp o Instagram.', `<div class="two"><button class="pri" data-a="osel">Elegir cartas</button>${dup}</div>`);
  const n = O.reduce((s, o) => s + o.n, 0);
  return `<div class="sum"><h1 class="num">${money(O.reduce((s, o) => s + (o.p || 0) * o.n, 0))}</h1><p>${n} ${n === 1 ? 'carta' : 'cartas'} en venta<br><span class="dim num">A precio de mercado ${money(O.filter(o => o.p != null).reduce((s, o) => s + (stPrice(o.r.c, o.r.st) || 0) * o.n, 0))}</span></p></div>
  <div class="cols"><section class="log ofi"><h2>Imagen para compartir</h2><div class="two"><label>Título<input id="otit" maxlength="40" value="${esc(ls.get('otit') ?? 'Vendo cartas')}"></label><label>Contacto (opcional)<input id="ocon" maxlength="60" value="${esc(ls.get('ocon') || '')}" placeholder="Tu Instagram o ciudad"></label></div><label>Tamaño<select id="ofmt">${opts({ post: 'Publicación o chat (8 por imagen)', story: 'Historia (12 por imagen)' }, ofmt)}</select></label><button class="pri" data-a="omake">Crear imagen</button></section>
  <section><div class="tools" style="margin-top:0"><button data-a="osel">Elegir cartas</button>${dup}<select id="oadj" aria-label="Cambiar todos los precios"><option value="">Cambiar precios</option>${[['1', 'Precio de hoy'], ['.9', 'Hoy menos 10%'], ['.8', 'Hoy menos 20%'], ['1.1', 'Hoy más 10%']].map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>
  ${O.slice(0, limit).map(({ r, n, p }) => `<div class="ofr"><div class="row">${pic(r.c, 0, r.st.split('|')[1], r.st.split('|')[0])}<button class="t" data-a="card" data-c="${esc(r.c)}" data-st="${esc(r.st)}">${esc(nameOf(r.c))}<small class="num">${esc(stName(r.c, r.st))} · vale ${money(stPrice(r.c, r.st))}</small></button><input class="gc" data-offer="${esc(r.id)}" type="number" inputmode="decimal" min="0" step="any" enterkeyhint="next" value="${p == null ? '' : nice(p)}" placeholder="A convenir" aria-label="Precio de ${esc(nameOf(r.c))} en ${esc(cur1())}"></div><div class="ofa">${have(r.c, r.st) > 1 ? stepper('oqty', n, `data-id="${esc(r.id)}"`) : ''}<button data-a="osold" data-id="${esc(r.id)}">Se vendió</button><button data-a="ooff" data-id="${esc(r.id)}">Quitar</button></div></div>`).join('')}${O.length > limit ? '<div class="tools"><button data-a="more">Mostrar más</button></div>' : ''}</section></div>`;
}
async function cardBmp(r) { // foto en grande; si no se puede usar, prueba otra versión u otro idioma
  const c = byId.get(r.c), [v, g] = r.st.split('|'), tw = byId.get(c.tw || (!c.set.ja && jaOf.get(c.id)?.[0]) || '');
  for (const u of new Set([imgUrl(c, 1, g, v), imgUrl(c, 1, g), imgUrl(tw, 1, g)].filter(Boolean))) try { const x = await fetch(u, { mode: 'cors', signal: AbortSignal.timeout(15000) }); if (x.ok) return await createImageBitmap(await x.blob()); } catch {}
  return null;
}
async function offerPics(O, tit, con, fmt) {
  const W = 1080, H = fmt === 'story' ? 1920 : 1350, per = fmt === 'story' ? 12 : 8, F = (w, s) => `${w} ${s}px ui-rounded,"SF Pro Rounded",system-ui,"Segoe UI",Roboto,sans-serif`, out = [], pages = Math.min(10, Math.ceil(O.length / per)), top = fmt === 'story' ? 330 : 170, bot = fmt === 'story' ? 220 : 90;
  const fit = (x, t, w) => { if (x.measureText(t).width <= w) return t; while (t.length > 1 && x.measureText(t + '…').width > w) t = t.slice(0, -1); return t.trim() + '…'; };
  for (let pg = 0; pg < pages; pg++) {
    const L = O.slice(pg * per, pg * per + per), B = await Promise.all(L.map(o => cardBmp(o.r))), k = document.createElement('canvas'); k.width = W; k.height = H; const x = k.getContext('2d');
    x.fillStyle = '#21409a'; x.fillRect(0, 0, W, H); x.fillStyle = '#edf1fb'; x.beginPath(); x.roundRect(24, top, W - 48, H - top - bot, 36); x.fill();
    x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = F(800, 68); const cnt = pages > 1 ? `${pg + 1}/${pages}` : ''; x.fillText(fit(x, tit, W - 96 - (cnt ? 130 : 0)), 48, top - 82); if (cnt) { x.textAlign = 'right'; x.font = F(700, 44); x.fillStyle = '#ffcb05'; x.fillText(cnt, W - 48, top - 80); x.textAlign = 'left'; }
    const cols = L.length === 1 ? 1 : L.length <= 4 ? 2 : L.length <= (fmt === 'story' ? 9 : 6) ? 3 : 4, rows = Math.ceil(L.length / cols), cw = (W - 80) / cols, ch = (H - top - bot - 32) / rows, big = cols < 3, tx = big ? 158 : 122;
    L.forEach((o, i) => {
      const row = Math.floor(i / cols), inRow = Math.min(cols, L.length - row * cols), cx = 40 + (W - 80 - inRow * cw) / 2 + (i % cols + .5) * cw, cy = top + 16 + row * ch, h = Math.min(ch - tx - 16, (cw - 28) * 88 / 63), w = h * 63 / 88, y = cy + (ch - h - tx) / 2, b = B[i];
      x.save(); x.beginPath(); x.roundRect(cx - w / 2, y, w, h, w * .045); x.fillStyle = '#d5dcef'; x.fill(); x.clip();
      if (b) { const z = Math.max(w / b.width, h / b.height); x.drawImage(b, cx - b.width * z / 2, y + h / 2 - b.height * z / 2, b.width * z, b.height * z); b.close?.(); } else { x.fillStyle = '#141b33'; x.textAlign = 'center'; x.font = F(700, 28); x.fillText(fit(x, nameOf(o.r.c), w - 20), cx, y + h / 2); x.font = F(500, 24); x.fillText(fit(x, code(byId.get(o.r.c)), w - 20), cx, y + h / 2 + 36); }
      x.restore(); x.textAlign = 'center';
      if (o.n > 1) { x.font = F(800, 32); const q = '×' + o.n, qw = x.measureText(q).width + 32; x.fillStyle = '#ffcb05'; x.beginPath(); x.roundRect(cx + w / 2 - qw + 10, y - 12, qw, 50, 25); x.fill(); x.fillStyle = '#141b33'; x.fillText(q, cx + w / 2 - qw / 2 + 10, y + 14); }
      x.fillStyle = '#141b33'; x.font = F(800, big ? 58 : 42); x.fillText(fit(x, o.p == null ? 'A convenir' : money(o.p), cw - 8), cx, y + h + (big ? 44 : 34));
      x.font = F(600, big ? 32 : 26); x.fillText(fit(x, nameOf(o.r.c), cw - 24), cx, y + h + (big ? 96 : 73)); x.fillStyle = '#55607f'; x.font = F(500, big ? 27 : 22); x.fillText(fit(x, stName(o.r.c, o.r.st), cw - 24), cx, y + h + (big ? 134 : 103)); x.textAlign = 'left';
    });
    if (con) { x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = F(700, 40); x.fillText(fit(x, con, W - 96), W / 2, H - bot + 46); }
    out.push(new File([await new Promise(r => k.toBlob(r, 'image/jpeg', .9))], `cartas-en-venta-${pg + 1}.jpg`, { type: 'image/jpeg' }));
  }
  return out;
}
const OFFER = {
  osel: () => { osel = !osel; oq = ''; limit = 120; render(); scrollTo(0, 0); },
  otap: e => { const id = offId(e.c, e.st), y = offers().some(o => o.r.id === id), r = recs.get(id); putAll([y ? { ...r, del: 1 } : offRec(e.c, e.st, 1)]); },
  offer: e => { const id = offId(e.c, e.st), y = offers().some(o => o.r.id === id); putAll([y ? { ...recs.get(id), del: 1 } : offRec(e.c, e.st, 1)], y ? 'Quitada de tus ventas' : 'Puesta en venta'); drawCard(); },
  oqty: e => { const r = recs.get(e.id), n = Math.min(r.q, have(r.c, r.st)) + +e.d; if (n >= 1 && n <= have(r.c, r.st)) putAll([{ ...r, q: n }]); }, ooff: e => putAll([{ ...recs.get(e.id), del: 1 }], 'Quitada de tus ventas'),
  osold: e => { const r = recs.get(e.id); openMov({ id: uid(), type: 'mov', kind: 'sale', in: [], out: [{ c: r.c, ...unsk(r.st), q: 1 }], ...r.val == null ? {} : { cash: r.val, cur: r.cur } }); },
  omake: async () => {
    const O = offers(), tit = $('#otit').value.trim() || 'Vendo cartas', con = $('#ocon').value.trim(), me = cur = { k: 'oimg', files: [] }; opics.forEach(u => URL.revokeObjectURL(u)); opics = [];
    sheet(`${head('Imagen para compartir')}<p role="status">Armando la imagen con las fotos de tus cartas.</p>`);
    try { me.files = await offerPics(O, tit, con, ofmt); } catch { if (cur === me) sheet(`${head('Imagen para compartir')}<p>No pude armar la imagen. Revisa tu conexión y prueba otra vez.</p>`); return; }
    if (cur !== me) return; opics = me.files.map(f => URL.createObjectURL(f)); const can = navigator.canShare?.({ files: me.files }), many = me.files.length > 1, max = me.files.length * (ofmt === 'story' ? 12 : 8);
    sheet(`${head('Imagen para compartir')}<div class="two">${can ? '<button class="pri" data-a="oshare">Compartir</button>' : ''}<button${can ? '' : ' class="pri"'} data-a="osave">Descargar${many ? ` las ${me.files.length}` : ''}</button><button data-a="otext">Copiar como texto</button></div>${O.length > max ? `<p class="dim">Entran ${max} cartas en 10 imágenes. Las demás quedaron fuera.</p>` : ''}<div class="opv">${opics.map((u, i) => `<img src="${u}" alt="Imagen ${i + 1} de ${opics.length}">`).join('')}</div>`);
  },
  oshare: async () => { try { await navigator.share({ files: cur.files }); } catch (e) { if (e.name !== 'AbortError') toast('No se pudo compartir. Prueba con Descargar.'); } },
  osave: () => cur.files.forEach((f, i) => setTimeout(() => download(f.name, f.type, f), i * 300)),
  otext: () => shareText('Vendo cartas', [ls.get('otit') || 'Vendo cartas', ...offers().map(o => `${o.n > 1 ? o.n + ' × ' : ''}${nameOf(o.r.c)} ${code(byId.get(o.r.c))} (${stName(o.r.c, o.r.st)}): ${o.p == null ? 'a convenir' : money(o.p) + (o.n > 1 ? ' c/u' : '')}`), ls.get('ocon') || ''].filter(Boolean).join('\n')),
};
function saveOffer(t) { const r = recs.get(t.dataset.offer); if (!r) return; const val = t.value === '' || !(+t.value >= 0) ? null : +t.value; store({ ...r, val, cur: cur1(), t: Math.max(Date.now(), (r.t || 0) + 1), dirty: 1 }); t.classList.add('ok'); clearTimeout(syncT); syncT = setTimeout(sync, 2500); }
function dupOffers(keep) { // ofrece lo que sobra de cada carta
  const by = new Map(), on = new Set(offers().map(o => o.r.id)), add = []; for (const i of holdings()) (by.get(i.c) || by.set(i.c, []).get(i.c)).push(i);
  for (const [c, l] of by) { let left = l.reduce((s, i) => s + i.q, 0) - keep; if (!byId.has(c)) continue; for (const i of l.sort((a, b) => (a.p || 0) - (b.p || 0))) { const n = Math.min(left, i.q); if (n <= 0) break; left -= n; if (!on.has(offId(c, i.s))) add.push(offRec(c, i.s, n)); } }
  if (add.length) putAll(add, `${add.length} ${add.length === 1 ? 'carta puesta' : 'cartas puestas'} en venta`); else { toast('No tienes más repetidas'); render(); }
}
function softRender() { const a = document.activeElement; if (a && $('#main').contains(a) && /INPUT|SELECT/.test(a.tagName)) return; render(); }
function render() {
  for (const b of document.querySelectorAll('#nav button')) b.classList.toggle('on', b.dataset.v === tab);
  $('#main').innerHTML = (!key ? '<div class="note"><span>Por ahora se guarda solo en este equipo.</span><button class="pri" data-a="connect">Conectar</button></div>' : problem ? `<div class="note"><span>${esc(problem)}</span><button data-a="connect">Revisar</button></div>` : online === false ? '<p class="dim">Sin conexión. Lo que marques se guarda aquí y se envía al volver.</p>' : '') + VIEWS[tab]();
  if (tab === 'find') lazyPrices();
}
const empty = (t, btn) => `<div class="empty"><p>${t}</p>${btn || ''}</div>`;
const shown = items => { // las cartas que se ven según los filtros de la pestaña
  const by = { value: (a, b) => (b.p || 0) - (a.p || 0), name: (a, b) => nameOf(a.c).localeCompare(nameOf(b.c)), set: (a, b) => (byId.get(b.c)?.s - byId.get(a.c)?.s) || (parseInt(byId.get(a.c)?.num) - parseInt(byId.get(b.c)?.num)), qty: (a, b) => b.q - a.q };
  return items.filter(i => (setF === '' || byId.get(i.c)?.set.id === setF) && (langF === '' || (i.g || 'x') === langF) && (sort !== 'dup' || i.q > 1)).sort(by[sort] || by.qty);
};
let spark = [];
function chart(now) { // valor de la colección en el tiempo; se recorre con el dedo o el mouse
  const all_ = all('val').map(r => ({ d: r.id.slice(4), y: convert(r.val, r.cur) })).filter(p => p.y > 0 && p.d < today()).sort((a, b) => a.d.localeCompare(b.d)); if (now > 0) all_.push({ d: today(), y: now });
  if (all_.length < 2) return '<p class="dim">Desde hoy anoto el valor de cada día. Mañana aparece aquí el gráfico.</p>';
  const T = d => Date.parse(d + 'T12:00'), end = T(all_.at(-1).d), long = end - T(all_[0].d) > 31 * 864e5; let l = long && span ? all_.filter(p => end - T(p.d) <= span * 864e5) : all_; if (l.length < 2) l = all_.slice(-2);
  const t0 = T(l[0].d), ys = l.map(p => p.y), lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo) * .12 || hi * .05, X = p => (T(p.d) - t0) / (end - t0) * 100, Y = p => 100 - (p.y - lo + pad) / (hi - lo + 2 * pad) * 100;
  spark = l.map(p => ({ ...p, x: X(p), h: Y(p) })); const path = spark.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${p.h.toFixed(2)}`).join(''), dif = l.at(-1).y - l[0].y, pc = l[0].y ? Math.round(dif / l[0].y * 100) : 0;
  return `<figure class="chart"><figcaption><span id="vtip"><b class="num">${dif > 0 ? '▲ Subió' : dif < 0 ? '▼ Bajó' : 'Sin cambio'}${dif ? ` ${money(Math.abs(dif))} (${Math.abs(pc)}%)` : ''}</b> <span class="dim">desde el ${fecha(l[0].d)}</span></span>${long ? `<select id="span" aria-label="Período">${opts({ 30: '30 días', 90: '90 días', 365: '1 año', 0: 'Todo' }, String(span))}</select>` : ''}</figcaption>
  <div class="plot" id="plot" role="img" aria-label="Valor de la colección, de ${money(l[0].y)} a ${money(l.at(-1).y)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="ar" d="${path}V100H0Z"/><path class="ln" d="${path}"/></svg><i class="dot" style="left:100%;top:${spark.at(-1).h}%"></i><i class="hair" hidden></i></div><div class="ax dim num"><span>${fecha(l[0].d)}</span><span>Hoy</span></div></figure>`;
}
function scrub(e) {
  const b = $('#plot').getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 100, p = spark.reduce((a, q) => Math.abs(q.x - x) < Math.abs(a.x - x) ? q : a), h = $('#plot .hair'), d = $('#plot .dot');
  h.hidden = false; h.style.left = d.style.left = p.x + '%'; d.style.top = p.h + '%'; $('#vtip').innerHTML = `<b class="num">${money(p.y)}</b> <span class="dim">${fecha(p.d)}</span>`;
}
function movers(items) { // las que más cambiaron frente a su promedio de 30 días
  const seen = new Set(), l = items.filter(i => !isLiga(i.s.split('|')[0]) && !isOwn(i.c) && !seen.has(i.c) && seen.add(i.c)).map(i => { const p = prices.cards[i.c]; return { ...i, ch: p?.tr && p?.a30 ? Math.round((p.tr / p.a30 - 1) * 100) : 0, usd: p?.tr || 0 }; }).filter(i => Math.abs(i.ch) >= 5 && i.usd >= .5).sort((a, b) => Math.abs(b.ch) - Math.abs(a.ch)).slice(0, 12);
  return l.length < 2 ? '' : `<h2>Lo que más se movió este mes</h2><div class="chips strip mv">${l.map(i => `<button data-a="card" data-c="${esc(i.c)}" data-st="${esc(i.s)}">${pic(i.c, 0, i.g)}<span><strong>${esc(nameOf(i.c))}</strong><b class="num ${i.ch > 0 ? 'win' : 'loss'}">${i.ch > 0 ? '▲' : '▼'} ${Math.abs(i.ch)}%</b></span></button>`).join('')}</div>`;
}
function months(l) { // vendido en los últimos 6 meses
  const m = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 5 + i); return { k: d.toLocaleDateString('sv').slice(0, 7), t: d.toLocaleDateString('es-CL', { month: 'short' }), v: 0 }; });
  for (const r of l) if (r.kind === 'sale') { const x = m.find(x => r.date.startsWith(x.k)); if (x) x.v += signed(r); }
  if (m.filter(x => x.v > 0).length < 2) return ''; const top = Math.max(...m.map(x => x.v)), short = x => conf().cur === 'CLP' && x >= 1e4 ? '$' + Math.round(x / 1000) + ' mil' : money(x);
  return `<h2>Vendido por mes</h2><div class="bars">${m.map(x => `<div title="${esc(x.t)}: ${money(x.v)}"><i style="height:${x.v > 0 ? Math.max(3, x.v / top * 100) : 0}%"><b class="num">${x.v > 0 ? short(x.v) : ''}</b></i><span class="dim">${esc(x.t)}</span></div>`).join('')}</div>`;
}
function albums() { // avance por expansión
  const st = stock(), tot = new Map(), got = new Map(); for (const c of cards) { tot.set(c.set, (tot.get(c.set) || 0) + 1); if (st.get(c.id)?.total > 0) got.set(c.set, (got.get(c.set) || 0) + 1); }
  return `<p class="dim" style="margin:12px 0">Toca una expansión para ver su álbum y lo que te falta.</p><div class="exps">${[...got].sort((a, b) => b[1] / tot.get(b[0]) - a[1] / tot.get(a[0])).map(([s, k]) => { const pc = k / tot.get(s) * 100; return setTile(s, `<span class="num">Tienes ${k} de ${tot.get(s)}${pc >= 99.95 ? ', completa' : ''}</span><span class="bar2"><i style="width:${Math.max(1.5, pc)}%"></i></span>`); }).join('')}</div>`;
}
const wishP = r => price(r.c, '', M.g === 'ja' || isJa(r.c) ? 'ja' : M.g), wished = r => { const p = wishP(r), m = r.max && convert(r.max, r.cur); return !!(p && m && p <= m); };
function wishHtml(l) {
  if (!l.length) return '<br>' + empty('Anota las cartas que quieres conseguir. Abre cualquier carta y toca La busco; te aviso cuando llegue al precio que quieres pagar.', '<button class="pri" data-a="tab" data-v="find">Buscar cartas</button>');
  const sum = l.reduce((s, r) => s + (wishP(r) || 0), 0), st = stock();
  return `<div class="sum" style="margin-top:14px"><h1 class="num">${money(sum)}</h1><p>costaría conseguirlas todas<br><span class="dim">${l.length} ${l.length === 1 ? 'carta' : 'cartas'}</span></p></div>${l.sort((a, b) => wished(b) - wished(a) || nameOf(a.c).localeCompare(nameOf(b.c))).map(r => `<div class="row">${pic(r.c)}<button class="t" data-a="card" data-c="${esc(r.c)}">${esc(nameOf(r.c))}<small>${esc(setLine(r.c))}${st.get(r.c)?.total > 0 ? ' · ya la tienes' : r.max ? ` · pagarías ${money(convert(r.max, r.cur))}` : ''}</small></button><div style="text-align:end"><b class="num">${money(wishP(r))}</b>${wished(r) ? '<br><span class="tag win">A tu precio</span>' : ''}</div><button class="plus" data-a="wish" data-c="${esc(r.c)}" aria-label="Quitar ${esc(nameOf(r.c))} de Busco">×</button></div>`).join('')}<div class="tools"><button data-a="sharewish">Compartir lista</button></div>`;
}
async function shareText(title, text) {
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { return await navigator.share({ title, text }); } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); toast('Lista copiada. Pégala donde quieras.'); } catch { toast('No pude copiar la lista en este equipo'); }
}

/* ---------- carpetas y cajas de challa ---------- */
const COLORS = { azul: '#21409a', rojo: '#b3262e', verde: '#1c7148', negro: '#23262f', morado: '#5d3a9b', naranja: '#b4540a' };
const bk = { id: '', box: '', p: 0, mv: -1, dir: 0, q: '', at: 0 }; // carpeta o caja abierta, página, y bolsillo que se está moviendo
const capOf = b => b.cols * b.rows * b.pages, per = b => b.cols * b.rows, slotId = (b, i) => `slot:${b}:${i}`, pkt = (b, i) => `página ${(i / per(b) | 0) + 1}, bolsillo ${i % per(b) + 1}`;
let placeMemo = null, setMemo = { id: '' };
function setCards(id) { if (setMemo.id !== id || setMemo.n !== cards.length) setMemo = { id, n: cards.length, l: cards.filter(c => c.set.id === id).sort((a, b) => (parseInt(a.num) || 9999) - (parseInt(b.num) || 9999) || a.num.localeCompare(b.num)).map(c => c.id) }; return setMemo.l; }
function places() { // dónde está cada carta. Si vendiste copias, se descuentan primero de la caja principal, luego de las otras y al final de las carpetas
  const st = stock(); if (placeMemo?.st === st) return placeMemo;
  const left = new Map(), slots = new Map(), boxes = new Map(), where = new Map(), K = l => l.c + '#' + sk(l), note = (k, x) => { if (!where.has(k)) where.set(k, []); where.get(k).push(x); };
  for (const [c, o] of st) for (const s in o.st) if (o.st[s] > 0) left.set(c + '#' + s, o.st[s]);
  for (const b of all('binder')) slots.set(b.id, new Map()); for (const b of all('box')) boxes.set(b.id, []);
  for (const r of all('slot').sort((a, b) => a.i - b.i)) { const m = slots.get(r.b); if (!m) continue; const k = K(r), n = left.get(k) || 0; m.set(r.i, { ...r, gone: n < 1 }); if (n > 0) { left.set(k, n - 1); note(k, { b: r.b, i: r.i, q: 1 }); } }
  for (const r of all('loc')) { const m = boxes.get(r.b); if (!m) continue; const k = K(r), q = Math.min(r.q, left.get(k) || 0); if (q > 0) { left.set(k, left.get(k) - q); m.push({ c: r.c, s: sk(r), q }); note(k, { b: r.b, q, box: 1 }); } }
  const rest = []; for (const [k, q] of left) if (q > 0) { const i = k.indexOf('#'), x = { c: k.slice(0, i), s: k.slice(i + 1), q }; rest.push(x); note(k, { b: '', q, box: 1 }); }
  return placeMemo = { st, slots, boxes, rest, where };
}
const boxName = id => id ? recs.get(id)?.name || '' : 'Caja de challa', lpS = x => { const [v, g] = x.s.split('|'); return price(x.c, v, g); }, sumOf = l => l.reduce((s, x) => s + (lpS(x) || 0) * x.q, 0);
const whereTxt = (c, s) => (places().where.get(c + '#' + s) || []).map(w => w.box ? `${boxName(w.b)}${w.q > 1 ? ` ×${w.q}` : ''}` : `${recs.get(w.b).name}, ${pkt(recs.get(w.b), w.i)}`).join(' · ');
function nextSlot(b, c, from = 0) { // el bolsillo que le toca: en carpeta de expansión, el suyo; si no, el primero vacío
  const m = places().slots.get(b.id) || new Map(); if (b.set) { const i = setCards(b.set).indexOf(c); return i >= 0 && i < capOf(b) && !m.has(i) ? i : -1; }
  for (let i = from; i < capOf(b); i++) if (!m.has(i)) return i; for (let i = 0; i < from; i++) if (!m.has(i)) return i; return -1;
}
const slotRec = (b, i, c, s) => ({ id: slotId(b.id, i), type: 'slot', b: b.id, i, c, ...unsk(s) }), noSlot = (b, i) => ({ ...recs.get(slotId(b, i)), del: 1 });
function binders() {
  const P = places(), B = all('binder').sort((a, b) => a.name.localeCompare(b.name)), X = all('box').sort((a, b) => a.name.localeCompare(b.name));
  if (bk.id && recs.get(bk.id)?.del) bk.id = ''; if (bk.id) return openBook(recs.get(bk.id), P); if (bk.box) return openBox(P);
  const cover = b => { const l = [...P.slots.get(b.id).values()].filter(x => !x.gone), v = l.reduce((s, x) => s + (lp(x) || 0), 0), top = l.sort((x, y) => (lp(y) || 0) - (lp(x) || 0))[0];
    return `<button class="cover" style="--c:${COLORS[b.color] || COLORS.azul}" data-a="book" data-v="${esc(b.id)}">${top ? pic(top.c, 0, lg(top), top.v) : '<span class="pic"></span>'}<span><strong>${esc(b.name)}</strong><span class="num">${l.length} de ${capOf(b)} cartas<br>${money(v)}</span></span></button>`; };
  const box = (id, l) => { const n = l.reduce((s, x) => s + x.q, 0); return `<button class="challa" data-a="box" data-v="${esc(id || 'main')}"><strong>${esc(boxName(id))}</strong><span class="num">${n} ${n === 1 ? 'carta' : 'cartas'} · ${money(sumOf(l))}</span>${id ? '' : '<span class="dim">Aquí queda todo lo que no está en una carpeta</span>'}</button>`; };
  return `<h2>Carpetas</h2><div class="covers">${B.map(cover).join('')}<button class="cover new" data-a="newbook"><b>+</b><span><strong>Nueva carpeta</strong><span>3x3, 360 cartas</span></span></button></div>
  <h2>Cajas de challa</h2><div class="covers">${box('', P.rest)}${X.map(b => box(b.id, P.boxes.get(b.id))).join('')}<button class="challa new" data-a="newbox"><strong>+ Nueva caja</strong></button></div>`;
}
const wide = () => innerWidth >= 800;
function openBook(b, P) {
  const m = P.slots.get(b.id), n = per(b), two = wide() && b.pages > 1; bk.p = Math.min(bk.p, b.pages - 1); if (two) bk.p -= bk.p % 2; const L = b.set ? setCards(b.set) : null;
  const page = p => `<div class="page" style="--k:${b.cols}">${Array.from({ length: n }, (_, j) => { const i = p * n + j, x = m.get(i), gh = !x && L?.[i]; return `<button class="pk${x ? '' : ' em'}${x?.gone ? ' gone' : ''}${bk.mv === i ? ' mv' : ''}" data-a="pocket" data-i="${i}"${x ? ' draggable="true"' : ''} aria-label="${x ? esc(nameOf(x.c)) : gh ? 'Falta ' + esc(nameOf(gh)) : 'Bolsillo vacío'}">${x ? pic(x.c, 0, lg(x), x.v) + (x.gone ? '<em>Ya no la tienes</em>' : '') : gh ? pic(gh, 0, M.g) + `<em>${esc(code(byId.get(gh)).split('/')[0])}</em>` : '+'}</button>`; }).join('')}</div>`;
  const ok = [...m.values()].filter(x => !x.gone), gone = m.size - ok.length, wait = L ? fillList(b, {}).length : 0, last = two ? Math.min(b.pages, bk.p + 2) : bk.p + 1;
  return `<div class="bkh"><button data-a="bookback" aria-label="Volver a mis carpetas">‹</button><div><h1>${esc(b.name)}</h1><p class="dim num">${ok.length} de ${capOf(b)} · ${money(ok.reduce((s, x) => s + (lp(x) || 0), 0))}</p></div>${ok.length ? `<button data-a="show3" data-v="book" data-id="${esc(b.id)}" aria-label="Ver la carpeta en 3D">3D</button>` : ''}<button data-a="editbook">Editar</button></div>
  ${bk.mv >= 0 ? `<div class="note"><span>Toca el bolsillo donde quieres dejar ${esc(nameOf(m.get(bk.mv)?.c))}.</span><button data-a="mvstop">Cancelar</button></div>` : ''}${gone ? `<div class="note"><span>${gone === 1 ? 'Una carta de esta carpeta ya no está en tu colección.' : gone + ' cartas de esta carpeta ya no están en tu colección.'}</span><button data-a="cleangone">Vaciar bolsillos</button></div>` : ''}${wait ? `<div class="note"><span>${wait === 1 ? 'Tienes una carta en challa que va aquí.' : `Tienes ${wait} cartas en challa que van aquí.`}</span><button data-a="fillset">Guardarlas</button></div>` : ''}
  <div class="book${two ? ' two' : ''}${bk.dir ? (bk.dir > 0 ? ' fwd' : ' bwd') : ''}" id="book" style="--c:${COLORS[b.color] || COLORS.azul}">${page(bk.p)}${two && bk.p + 1 < b.pages ? page(bk.p + 1) : ''}</div>
  <div class="pager"><button data-a="page" data-d="-1" aria-label="Página anterior"${bk.p ? '' : ' disabled'}>‹</button><select id="bpage" aria-label="Página">${Array.from({ length: b.pages }, (_, i) => i).filter(i => !two || i % 2 === 0).map(i => { let k = 0; for (let j = i * n; j < (i + (two ? 2 : 1)) * n; j++) k += m.has(j); return `<option value="${i}"${i === bk.p ? ' selected' : ''}>Página ${i + 1}${two && i + 1 < b.pages ? ' y ' + (i + 2) : ''} de ${b.pages}${k ? ` · ${k} cartas` : ''}</option>`; }).join('')}</select><button data-a="page" data-d="1" aria-label="Página siguiente"${last < b.pages ? '' : ' disabled'}>›</button></div>
  <div class="tools"><button class="pri" data-a="scanbook">Escanear a esta carpeta</button>${L ? '' : '<button data-a="fill">Llenar sola</button>'}</div>`;
}
function openBox(P) {
  const id = bk.box === 'main' ? '' : bk.box; if (id && recs.get(id)?.del) { bk.box = ''; return binders(); }
  const by = { value: (a, b) => (lpS(b) || 0) - (lpS(a) || 0), name: (a, b) => nameOf(a.c).localeCompare(nameOf(b.c)), set: (a, b) => (byId.get(b.c)?.s - byId.get(a.c)?.s) || (parseInt(byId.get(a.c)?.num) - parseInt(byId.get(b.c)?.num)), qty: (a, b) => b.q - a.q };
  const l = [...id ? P.boxes.get(id) : P.rest].sort(by[sort] || by.qty), other = ['', ...all('box').map(b => b.id)].filter(x => x !== id);
  return `<div class="bkh"><button data-a="bookback" aria-label="Volver a mis carpetas">‹</button><div><h1>${esc(boxName(id))}</h1><p class="dim num">${l.reduce((s, x) => s + x.q, 0)} cartas · ${money(sumOf(l))}</p></div>${id ? '<button data-a="editbox">Editar</button>' : ''}</div>
  <div class="tools"><select id="sort" aria-label="Ordenar">${opts({ value: 'Más caras', name: 'Nombre', set: 'Expansión', qty: 'Cantidad' }, sort)}</select>${other.length && l.length ? `<select id="boxall" aria-label="Pasar todo"><option value="-">Pasar todo a otra caja</option>${other.map(x => `<option value="${esc(x)}">${esc(boxName(x))}</option>`).join('')}</select>` : ''}</div>
  ${l.length ? `<div class="grid">${l.slice(0, limit).map(x => `<button class="card" data-a="card" data-c="${esc(x.c)}" data-st="${esc(x.s)}">${pic(x.c, 0, x.s.split('|')[1], x.s.split('|')[0])}<span class="q num">${x.q}</span><strong>${esc(nameOf(x.c))}</strong><b class="num">${money(lpS(x))}</b><span class="dim">${esc(stName(x.c, x.s))}</span></button>`).join('')}</div>${l.length > limit ? '<div class="tools"><button data-a="more">Mostrar más</button></div>' : ''}` : empty('Esta caja está vacía. Para guardar una carta aquí, ábrela y elige la caja en Dónde está.')}`;
}
const loose = () => { const P = places(), m = new Map(); for (const x of [...P.rest, ...[...P.boxes.values()].flat()]) { const k = x.c + '#' + x.s, o = m.get(k); if (o) o.q += x.q; else m.set(k, { ...x }); } return [...m.values()]; }; // lo que no está en carpetas
function fillList(b, f) { // qué cartas entrarían y en qué bolsillo
  const m = places().slots.get(b.id), out = [];
  if (b.set) { const L = setCards(b.set), l = loose(); for (let i = 0; i < Math.min(L.length, capOf(b)); i++) if (!m.has(i)) { const x = l.filter(x => x.c === L[i]).sort((a, z) => (lpS(z) || 0) - (lpS(a) || 0))[0]; if (x) out.push([i, x.c, x.s]); } return out; }
  const c = x => byId.get(x.c), num = x => parseInt(c(x)?.num) || 9999, by = { set: (a, z) => (c(z)?.s - c(a)?.s) || num(a) - num(z), value: (a, z) => (lpS(z) || 0) - (lpS(a) || 0), name: (a, z) => nameOf(a.c).localeCompare(nameOf(z.c)), type: (a, z) => (types[c(a)?.ty] || 'z').localeCompare(types[c(z)?.ty] || 'z') || nameOf(a.c).localeCompare(nameOf(z.c)) };
  const l = loose().filter(x => c(x) && (!f.set || c(x).set.id === f.set) && (lpS(x) || 0) >= (f.min || 0)).sort(by[f.by] || by.value).flatMap(x => Array(f.one ? 1 : x.q).fill(x)); let i = 0;
  for (const x of l) { while (m.has(i)) i++; if (i >= capOf(b)) break; out.push([i++, x.c, x.s]); } return out;
}
function store2book(b, l, msg) { // l: [bolsillo, carta, pila]; descuenta de las cajas lo que haga falta
  const recs_ = [], need = new Map(); for (const [i, c, s] of l) { recs_.push(slotRec(b, i, c, s)); need.set(c + '#' + s, (need.get(c + '#' + s) || 0) + 1); }
  for (const [k, q] of need) { let n = q; for (const w of (places().where.get(k) || []).filter(x => x.box).sort((a, z) => !!a.b - !!z.b)) { const t = Math.min(n, w.q); n -= t; if (w.b && t) { const r = recs.get(`loc:${w.b}:${k}`); recs_.push(w.q - t > 0 ? { ...r, q: w.q - t } : { ...r, del: 1 }); } } }
  putAll(recs_, msg);
}
function drawBook() { // crear o editar carpeta
  const r = cur.r, S = sets.slice().reverse().filter(s => s.ja === (M.g === 'ja') || s.id === r.set);
  sheet(`${head(cur.isNew ? 'Nueva carpeta' : 'Editar carpeta')}<label>Nombre<input id="bname" value="${esc(r.name)}" placeholder="Ej.: Mis favoritas" autocomplete="off"></label>
  <div class="two"><label>Bolsillos por página<select id="bsize">${opts({ '2x2': '2x2', '3x3': '3x3, la estándar', '4x3': '4x3' }, `${r.cols}x${r.rows}`)}</select></label><label>Páginas<input id="bpages" type="number" inputmode="numeric" min="1" max="200" value="${r.pages}"></label></div>
  <p class="dim num" id="bcap">Caben ${capOf(r)} cartas. La carpeta típica de 3x3 trae 20 hojas: 40 páginas contando ambos lados.</p>
  <label>Para qué es<select id="bset"><option value="">Libre: guardo lo que quiera</option>${S.map(s => `<option value="${esc(s.id)}"${s.id === r.set ? ' selected' : ''}>Completar ${esc(s.es)}</option>`).join('')}</select></label>
  <div class="sw" role="group" aria-label="Color">${Object.entries(COLORS).map(([k, c]) => `<button data-a="bcolor" data-v="${k}" style="background:${c}" class="${k === r.color ? 'on' : ''}" aria-label="${k}" aria-pressed="${k === r.color}"></button>`).join('')}</div>
  <button class="pri" data-a="savebook">Guardar carpeta</button>${cur.isNew ? '' : '<button class="loss" data-a="delbook">Eliminar carpeta y pasar sus cartas a challa</button>'}`);
}
const pullBook = () => { const r = cur.r; r.name = $('#bname').value.trim(); [r.cols, r.rows] = $('#bsize').value.split('x').map(Number); r.pages = Math.min(200, Math.max(1, parseInt($('#bpages').value) || 1)); r.set = $('#bset').value; };
function drawPick() { // elegir qué va en un bolsillo vacío
  const b = recs.get(bk.id), i = bk.at, gh = b.set && setCards(b.set)[i];
  sheet(`${head('Guardar una carta')}<p>Va en la <b>${pkt(b, i)}</b>.</p><input id="pkq" value="${esc(bk.q)}" placeholder="Buscar por nombre o número" aria-label="Buscar carta" autocomplete="off">${gh ? `<p class="dim">En este bolsillo va ${esc(nameOf(gh))} ${esc(code(byId.get(gh)))}.</p>` : ''}<div id="pkl">${pickList()}</div>`);
}
function pickList() {
  const l = loose(), gh = recs.get(bk.id).set && setCards(recs.get(bk.id).set)[bk.at], hit = bk.q ? new Set(match(bk.q).map(c => c.id)) : gh ? new Set([gh]) : null, show = l.filter(x => !hit || hit.has(x.c)).sort((a, b) => (lpS(b) || 0) - (lpS(a) || 0)).slice(0, 60);
  const tile = (x, a, t) => `<button class="card"${tint(x.c)} data-a="${a}" data-c="${esc(x.c)}" data-st="${esc(x.s)}">${pic(x.c, 2, x.s.split('|')[1], x.s.split('|')[0])}${x.q ? `<span class="q num">${x.q}</span>` : ''}<strong>${esc(nameOf(x.c))}</strong><span class="dim">${esc(t)}</span></button>`;
  const more = (bk.q ? find(bk.q, { ja: M.g === 'ja' }, 12) : gh ? [byId.get(gh)] : []).filter(c => !show.some(x => x.c === c.id));
  return `${show.length ? `<h3>En tu challa</h3><div class="grid">${show.map(x => tile(x, 'putin', stName(x.c, x.s))).join('')}</div>` : `<p class="dim">${bk.q ? 'No la tienes en challa.' : 'No te quedan cartas en challa. Busca una para agregarla.'}</p>`}${more.length ? `<h3>Agregar a mi colección y guardar</h3><div class="grid">${more.map(c => tile({ c: c.id, s: modeFor(c.id) }, 'addin', setCode(c) + ' ' + code(c))).join('')}</div>` : ''}`;
}
function drawFill() {
  const b = recs.get(bk.id), f = cur.f, l = fillList(b, f), own = [...new Set(loose().map(x => byId.get(x.c)?.s).filter(x => x != null))].sort((a, z) => z - a);
  sheet(`${head('Llenar sola')}<p>Toma cartas de tu challa y las ordena en los bolsillos vacíos.</p>
  <div class="two"><label>Orden<select id="fby">${opts({ value: 'Más caras primero', set: 'Expansión y número', type: 'Tipo', name: 'Nombre' }, f.by)}</select></label><label>Expansión<select id="fst"><option value="">Todas</option>${own.map(s => `<option value="${esc(sets[s].id)}"${sets[s].id === f.set ? ' selected' : ''}>${esc(sets[s].es)}</option>`).join('')}</select></label></div>
  <label>Solo desde este precio (${esc(conf().cur)})<input id="fmin" type="number" inputmode="decimal" min="0" value="${f.min || ''}" placeholder="Sin mínimo"></label>
  <label class="ck"><input id="fone" type="checkbox"${f.one ? ' checked' : ''}> Una sola copia de cada carta; las repetidas quedan en challa</label>
  <button class="pri" data-a="dofill"${l.length ? '' : ' disabled'}>${l.length ? `Guardar ${l.length} ${l.length === 1 ? 'carta' : 'cartas'}` : 'Ninguna carta cumple eso'}</button>`);
}
function whereBox(c, s) { // en la ficha de la carta: dónde está y a dónde pasarla
  const w = places().where.get(c + '#' + s); if (!w) return ''; const B = all('binder'), X = all('box'); if (!B.length && !X.length) return '';
  const to = x => `<select data-to="${esc(x.b)}" data-i="${x.i ?? ''}" aria-label="Mover a"><option value="-">Mover a</option>${B.filter(b => b.id !== x.b).map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')}${['', ...X.map(b => b.id)].filter(b => b !== x.b || !x.box).map(b => `<option value="${esc(b || 'main')}">${esc(boxName(b))}</option>`).join('')}</select>`;
  return `<div class="side"><h3><span>Dónde está</span></h3>${w.slice(0, 12).map(x => `<div class="row"><div class="t">${esc(x.box ? boxName(x.b) : recs.get(x.b).name)}<small>${x.box ? `${x.q} ${x.q === 1 ? 'copia' : 'copias'}` : esc(pkt(recs.get(x.b), x.i))}</small></div>${to(x)}</div>`).join('')}</div>`;
}
function toBox(c, s, q, to, extra = []) { // to: '' caja principal
  const id = `loc:${to}:${c}#${s}`, o = recs.get(id), n = o && !o.del ? o.q : 0; return to ? [...extra, { id, type: 'loc', b: to, c, ...unsk(s), q: n + q }] : extra;
}
function moveTo(c, s, from, i, to) { // mueve una copia (desde carpeta) o todas las de esa caja
  const w = places().where.get(c + '#' + s).find(x => i !== '' ? x.b === from && x.i === +i : x.box && x.b === from); if (!w) return;
  const off = i !== '' ? [noSlot(from, +i)] : [], b = recs.get(to);
  if (b?.type === 'binder') { const k = nextSlot(b, c); if (k < 0) return toast(b.set ? 'Esa carta no tiene un bolsillo libre en esa carpeta' : 'Esa carpeta está llena');
    const r = from && w.box ? recs.get(`loc:${from}:${c}#${s}`) : null; if (r) off.push(w.q > 1 ? { ...r, q: w.q - 1 } : { ...r, del: 1 }); putAll([...off, slotRec(b, k, c, s)], `En ${b.name}, ${pkt(b, k)}`); }
  else { const x = to === 'main' ? '' : to; if (w.box && from) off.push({ ...recs.get(`loc:${from}:${c}#${s}`), del: 1 }); putAll(toBox(c, s, w.q, x, off), `En ${boxName(x)}`); }
  drawCard();
}
const turn = d => { const b = recs.get(bk.id), st = wide() && b.pages > 1 ? 2 : 1, p = Math.min(b.pages - 1, Math.max(0, bk.p + d * st)); if (p === bk.p) return; bk.p = p; bk.dir = d; render(); bk.dir = 0; };
function swap(a, i) { // lleva la carta del bolsillo a al i; si había otra, cambian de lugar
  const b = bk.id, x = recs.get(slotId(b, a)), y = recs.get(slotId(b, i)), full = y && !y.del; bk.mv = -1; if (a === i || !x || x.del) return render();
  putAll([{ ...x, id: slotId(b, i), i }, full ? { ...y, id: slotId(b, a), i: a } : { ...x, del: 1 }], full ? 'Cambiadas de lugar' : 'Movida');
}
function placeScan(id, s) { // la recién escaneada va a la carpeta elegida; devuelve el bolsillo
  const b = recs.get(scan.into); if (!b || b.del) return ''; const i = nextSlot(b, id); if (i < 0) { toast(b.set ? 'Quedó en challa: no tiene bolsillo libre en esa carpeta' : 'Quedó en challa: la carpeta está llena'); return ''; }
  store2book(b, [[i, id, s]]); return slotId(b.id, i);
}
const BIND = {
  book: e => { bk.id = e.v; bk.p = 0; bk.mv = -1; render(); scrollTo(0, 0); }, box: e => { bk.box = e.v; limit = 120; render(); scrollTo(0, 0); }, bookback: () => { bk.id = bk.box = ''; bk.mv = -1; render(); },
  newbook: () => { cur = { k: 'book', isNew: true, r: { id: uid(), type: 'binder', name: '', cols: 3, rows: 3, pages: 40, set: '', color: Object.keys(COLORS)[all('binder').length % 6] } }; drawBook(); }, editbook: () => { cur = { k: 'book', r: { ...recs.get(bk.id) } }; drawBook(); },
  bcolor: e => { pullBook(); cur.r.color = e.v; drawBook(); },
  savebook: () => {
    pullBook(); const r = cur.r, old = recs.get(r.id), m = cur.isNew ? null : places().slots.get(r.id); if (!r.name) { toast('Ponle un nombre'); return $('#bname').focus(); }
    if (m?.size && Math.max(...m.keys()) >= capOf(r)) return toast('Hay cartas en páginas que quedarían fuera. Muévelas antes de achicarla.');
    if (m?.size && old.set !== r.set) return toast('Para cambiar para qué es, primero deja la carpeta vacía.');
    const isNew = cur.isNew; close(); if (isNew) { sub = 'bind'; bk.id = r.id; bk.p = 0; } put(r, isNew ? 'Carpeta creada' : 'Carpeta guardada');
  },
  delbook: () => { const id = cur.r.id; close(); bk.id = ''; putAll([{ ...recs.get(id), del: 1 }, ...all('slot').filter(x => x.b === id).map(x => ({ ...x, del: 1 }))], 'Carpeta eliminada. Sus cartas están en challa.'); },
  newbox: () => { cur = { k: 'box', r: { id: uid(), type: 'box', name: '' }, isNew: true }; BIND.drawbox(); }, editbox: () => { cur = { k: 'box', r: { ...recs.get(bk.box) } }; BIND.drawbox(); },
  drawbox: () => sheet(`${head(cur.isNew ? 'Nueva caja' : 'Editar caja')}<label>Nombre<input id="xname" value="${esc(cur.r.name)}" placeholder="Ej.: Challa agua" autocomplete="off"></label><button class="pri" data-a="savebox">Guardar caja</button>${cur.isNew ? '' : '<button class="loss" data-a="delbox">Eliminar caja y pasar todo a la principal</button>'}`),
  savebox: () => { const r = cur.r; r.name = $('#xname').value.trim(); if (!r.name) return toast('Ponle un nombre'); const n = cur.isNew; close(); put(r, n ? 'Caja creada' : 'Caja guardada'); },
  delbox: () => { const id = cur.r.id; close(); bk.box = ''; putAll([{ ...recs.get(id), del: 1 }, ...all('loc').filter(x => x.b === id).map(x => ({ ...x, del: 1 }))], 'Caja eliminada. Sus cartas están en la principal.'); },
  page: e => turn(+e.d), mvstop: () => { bk.mv = -1; render(); },
  pocket: e => {
    const i = +e.i, x = places().slots.get(bk.id).get(i); if (bk.mv >= 0) return swap(bk.mv, i); bk.at = i;
    if (!x) { bk.q = ''; cur = { k: 'pick' }; return drawPick(); }
    cur = { k: 'pk' }; const b = recs.get(bk.id), s = sk(x); sheet(`${head(nameOf(x.c))}<div class="big">${pic(x.c, 1, lg(x), x.v)}<div><h1 class="num" style="font-size:30px">${money(lp(x))}</h1><p class="dim">${esc(stName(x.c, s))}<br>${esc(setLine(x.c))}<br>${esc(pkt(b, i))}</p></div></div>${x.gone ? '<p>Ya no está en tu colección. Sácala también de la carpeta.</p>' : ''}<div class="two">${x.gone ? '' : '<button class="pri" data-a="mvgo">Mover</button>'}<button data-a="unpocket">${x.gone ? 'Vaciar bolsillo' : 'Pasar a challa'}</button><button data-a="card" data-c="${esc(x.c)}" data-st="${esc(s)}">Ver ficha</button></div>`);
  },
  mvgo: () => { bk.mv = bk.at; close(); render(); }, unpocket: () => { close(); putAll([noSlot(bk.id, bk.at)], 'Bolsillo vacío'); },
  cleangone: () => putAll([...places().slots.get(bk.id).values()].filter(x => x.gone).map(x => noSlot(bk.id, x.i)), 'Bolsillos vacíos'),
  putin: e => { const b = recs.get(bk.id), at = bk.at; store2book(b, [[at, e.c, e.st]], `${nameOf(e.c)} en ${pkt(b, at)}`); BIND.advance(b, at); },
  addin: e => { const b = recs.get(bk.id), at = bk.at; tap(e.c, e.st, 1); const u = undo; store2book(b, [[at, e.c, e.st]]); undo = () => { putAll([noSlot(b.id, at)]); u?.(); }; fetchPrice(e.c).then(softRender).catch(() => {}); BIND.advance(b, at); },
  advance: (b, at) => { const m = places().slots.get(b.id); let i = at + 1; while (i < capOf(b) && m.has(i)) i++; if (b.set || i >= capOf(b)) return close(); bk.at = i; bk.q = ''; bk.p = i / per(b) | 0; if (wide()) bk.p -= bk.p % 2; render(); drawPick(); $('#sheet').scrollTop = 0; },
  fill: () => { cur = { k: 'fill', f: { by: 'value', set: '', min: 0, one: true } }; drawFill(); }, dofill: () => { const b = recs.get(bk.id), l = fillList(b, cur.f); close(); store2book(b, l, `${l.length} ${l.length === 1 ? 'carta guardada' : 'cartas guardadas'} en ${b.name}`); },
  fillset: () => { const b = recs.get(bk.id), l = fillList(b, {}); store2book(b, l, `${l.length} ${l.length === 1 ? 'carta guardada' : 'cartas guardadas'}`); },
  scanbook: () => { scan.into = bk.id; ls.set('sinto', bk.id); openScan(''); },
};
document.addEventListener('dragstart', e => { const p = e.target.closest?.('.pk[draggable]'); if (p) { bk.drag = +p.dataset.i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); } });
document.addEventListener('dragover', e => { if (bk.drag >= 0 && e.target.closest?.('.pk')) e.preventDefault(); });
document.addEventListener('drop', e => { const p = e.target.closest?.('.pk'); if (p && bk.drag >= 0) { e.preventDefault(); swap(bk.drag, +p.dataset.i); } });
document.addEventListener('dragend', () => { bk.drag = -1; });
let sw0 = null; // pasar la página deslizando el dedo
document.addEventListener('touchstart', e => { sw0 = e.touches.length === 1 && e.target.closest?.('#book') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
document.addEventListener('touchend', e => { if (!sw0) return; const t = e.changedTouches[0], dx = t.clientX - sw0[0], dy = t.clientY - sw0[1]; sw0 = null; if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) turn(dx < 0 ? 1 : -1); }, { passive: true });
const VIEWS = {
  home: homeHtml,
  cards() {
    const items = holdings(), total = worth(items), n = units(items), wish = all('wish');
    const sw = `<div class="seg subs" role="group" aria-label="Ver">${[['cards', 'Mis cartas'], ['bind', 'Carpetas'], ['sets', 'Expansiones'], ['wish', `Busco${wish.length ? ` (${wish.length})` : ''}`]].map(([k, t]) => `<button data-a="sub" data-v="${k}" class="${sub === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    if (sub === 'wish') return sw + wishHtml(wish);
    if (!items.length) return (wish.length ? sw : '') + empty(cards.length ? 'Busca tu primera carta arriba. El número impreso es lo más rápido, por ejemplo 125/197. Toca + por cada copia.' : 'Cargando el catálogo de cartas.', '<div class="two"><button class="pri" data-a="tab" data-v="find">Explorar expansiones</button><button data-a="paste">Pegar una lista</button></div>');
    if (sub === 'bind') return (bk.id ? '' : sw) + binders();
    if (sub === 'sets') return sw + albums();
    const miss = items.filter(i => i.p == null).length, owned = [...new Set(items.map(i => byId.get(i.c)?.s).filter(x => x != null))].sort((a, b) => b - a), hit = wish.filter(wished).length;
    const list = shown(items).filter(i => !typeF || tyOf(byId.get(i.c)) === typeF), perLang = Object.entries(LANG).map(([k, t]) => [t, items.filter(i => i.g === k)]).filter(x => x[1].length), last = Math.max(0, ...items.map(i => prices.cards[i.c]?.at || 0));
    const have = new Set(items.map(i => tyOf(byId.get(i.c)))), nf = !!setF + !!langF;
    return `${sw}<div class="sum"><h1 class="num">${money(total)}</h1><p>${n} cartas, ${items.length} distintas<br><span class="dim">${last ? 'Precios del ' + new Date(last).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Buscando precios'}${miss ? ` · ${miss} sin precio` : ''}</span></p></div>
    ${typeDots('tyf', typeF, have)}
    <div class="tools bar1"><select id="sort" aria-label="Ordenar">${opts({ value: 'Más caras', name: 'Nombre', set: 'Expansión', qty: 'Cantidad', dup: 'Solo repetidas' }, sort)}</select><button data-a="morec" class="${moreC || nf ? 'act' : ''}" aria-expanded="${moreC}">${moreC ? 'Cerrar opciones' : `Filtros y opciones${nf ? ` (${nf})` : ''}`}</button></div>
    ${moreC ? `<div class="log flt"><label>Expansión<select id="setf"><option value="">Todas</option>${owned.map(s => `<option value="${esc(sets[s].id)}"${sets[s].id === setF ? ' selected' : ''}>${esc(sets[s].es)}</option>`).join('')}</select></label><label>Idioma<select id="langf">${opts({ '': 'Todos', ...LANG, x: 'Sin idioma' }, langF)}</select></label><button data-a="refresh">${prices.busy ? 'Actualizando' : 'Actualizar precios'}</button><button data-a="share">Compartir lista</button><button data-a="paste">Pegar lista</button><button data-a="show3" data-v="mine">Vitrina 3D</button>${perLang.length > 1 ? `<p class="num" style="grid-column:1/-1">${perLang.map(([t, l]) => `${t} <b>${money(worth(l))}</b>`).join(' · ')}</p>` : ''}</div>` : ''}
    ${list.length ? '' : '<p class="dim">Ninguna carta con esos filtros.</p>'}<div class="grid">${list.slice(0, limit).map(i => `<button class="card${special(i.c)}"${tint(i.c)} data-a="card" data-c="${esc(i.c)}" data-st="${esc(i.s)}">${pic(i.c, 2, i.g, i.s.split('|')[0])}<span class="q num">${i.q}</span><strong>${esc(nameOf(i.c))}</strong><b class="num">${money(i.p)}</b><span class="dim">${esc(stName(i.c, i.s))}</span></button>`).join('')}</div>
    ${list.length > limit ? `<div class="tools"><button data-a="more">Mostrar más</button></div>` : ''}`;
  },
  find() {
    const ja = M.g === 'ja', f = F, n = [f.rar, f.ver, f.own || f.miss, f.sort].filter(Boolean).length;
    const S = sets.map((s, i) => ({ s, i })).filter(x => x.s.ja === ja).reverse();
    const uni = (arr, tr) => Object.fromEntries(arr.filter(x => x).map(x => [x, tr[x.trim()] || x.trim()]).sort((a, b) => a[1].localeCompare(b[1])));
    return `<div class="tools bar1 fbar"><select id="flang" aria-label="Idioma de las cartas">${opts(LANG, M.g)}</select><select id="fset" aria-label="Expansión"><option value="">Expansiones</option>${S.map(({ s }) => `<option value="${esc(s.id)}"${s.id === f.set ? ' selected' : ''}>${esc(s.es)}${s.ab ? ` (${esc(s.ab)})` : ''}</option>`).join('')}</select><button data-a="filters" class="${f.open || n ? 'act' : ''}" aria-expanded="${f.open}">Filtros${n ? ` (${n})` : ''}</button></div>
    ${f.open ? `<div class="log flt"><label>Mostrar<select id="fown">${opts({ '': 'Todas', own: 'Las que tengo', miss: 'Me faltan' }, f.own ? 'own' : f.miss ? 'miss' : '')}</select></label><label>Rareza<select id="frar">${opts({ '': 'Todas', ...uni(rars, RAR) }, f.rar)}</select></label><label>Existe en<select id="fver">${opts({ '': 'Todas', n: 'Normal', h: 'Holo', r: 'Reverse', f: '1ª edición', l: 'De liga', p: 'Prerelease', s: 'Staff' }, f.ver)}</select></label><label>Orden<select id="fsort">${opts({ '': 'Más relevantes', rare: 'Más especiales', num: 'Número', new: 'Más nuevas', old: 'Más antiguas' }, f.sort)}</select></label><label>Al tocar +, versión<select id="mv">${opts({ '': 'Versión principal', h: 'Holo', r: 'Reverse', f: '1ª edición' }, M.v)}</select></label><label>Al tocar +, estado<select id="mk">${opts(COND, M.k)}</select></label><button data-a="fclear">Quitar filtros</button></div>` : ''}
    ${typeDots('ftyp', f.type)}
    <div id="res">${resHtml()}</div>`;
  },
  movs() {
    const sw = `<div class="seg subs three">${[['hist', 'Historial'], ['offer', 'En venta'], ['gain', 'Ganancia']].map(([k, t]) => `<button data-a="msub" data-v="${k}" class="${msub === k ? 'on' : ''}" aria-pressed="${msub === k}">${t}</button>`).join('')}</div>`; if (msub === 'gain') return sw + gainHtml(); if (msub === 'offer') return sw + offerHtml();
    const won = ledger().by;
    const l = all('mov').sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    const mon = today().slice(0, 7), sum = f => l.filter(f).reduce((s, r) => s + signed(r), 0);
    const head = `<div class="two"><button class="pri" data-a="mov" data-v="sale">Vender</button><button class="pri" data-a="mov" data-v="trade">Cambiar</button><button class="pri" data-a="mov" data-v="buy">Comprar</button></div>`;
    if (!l.length) return sw + head + '<br>' + empty('Aquí quedan tus ventas, cambios y compras. El stock se ajusta solo.');
    return sw + `<div class="sum"><h1 class="num">${money(sum(r => r.kind === 'sale' && r.date.startsWith(mon)))}</h1><p>vendido este mes<br><span class="dim num">Ventas ${money(sum(r => r.kind === 'sale'))} · Compras ${money(-sum(r => r.kind === 'buy'))} en total</span></p></div>${head}
    ${months(l)}<h2>Historial</h2>${l.slice(0, limit).map(r => {
      const d = (ls, s) => (ls || []).map(x => `${s}${x.q} ${nameOf(x.c)}`).join(', ');
      return `<div class="row mv1"><span class="tag">${KIND[r.kind]}</span><button class="t" data-a="movedit" data-id="${esc(r.id)}"><span class="cl2">${esc([d(r.out, '−'), d(r.in, '+')].filter(Boolean).join(' / ') || 'Sin cartas')}</span><small>${esc(fecha(r.date))}${r.note ? ' · ' + esc(r.note) : ''}${won.has(r.id) ? ` · <span class="${tone(won.get(r.id))}">${won.get(r.id) < 0 ? 'perdiste' : 'ganaste'} ${money(Math.abs(won.get(r.id)))}</span>` : ''}</small></button><b class="num ${r.cash > 0 ? 'win' : ''}">${r.cash ? money(r.cash, r.cur) : ''}</b></div>`;
    }).join('')}${l.length > limit ? '<div class="tools"><button data-a="more">Mostrar más</button></div>' : ''}`;
  },
  decks() {
    const top = `<div class="seg subs two2">${[['mine', 'Mis mazos'], ['meta', 'Recomendados']].map(([k, t]) => `<button data-a="dsub" data-v="${k}" class="${dsub === k ? 'on' : ''}" aria-pressed="${dsub === k}">${t}</button>`).join('')}</div>`;
    if (dsub === 'meta') return top + metaHtml();
    const L = all('deck').sort((a, b) => a.name.localeCompare(b.name)), hit = dq.trim() ? new Set(deckHits(dq).map(d => d.id)) : null, l = hit ? L.filter(d => hit.has(d.id)) : L, more = hit ? [...hit].filter(id => metaBy(id)).length : 0;
    return top + `<div class="tools"><button class="pri" data-a="deck" data-id="">Nuevo mazo</button></div>${L.length ? deckBox() : ''}${hit && !l.length ? '<p class="dim">Ninguno de tus mazos coincide.</p>' : L.length ? `<div class="decks">${l.map(d => {
      const s = deckStat(d), r = tally(all('game').filter(x => x.deck === d.id));
      return `<button class="deck dk" data-a="deck" data-id="${esc(d.id)}">${fan(d.lines)}<strong>${esc(d.name)}</strong><span>${s.n} cartas · ${money(s.val)}</span><span>${s.miss ? `Te faltan ${s.miss} · ${money(s.cost)}` : s.n ? 'Lo tienes completo' : 'Sin cartas todavía'}</span>${r.n ? `<span>${r.w}G ${r.l}P ${r.t}E · ${r.pct}% ganadas</span>${meter(r)}` : '<span class="dim">Sin partidas</span>'}</button>`;
    }).join('')}</div>` : empty('Crea un mazo pegando la lista de Pokémon TCG Live, o carta por carta. Verás qué te falta y cuánto cuesta.', '<button data-a="dsub" data-v="meta">Ver mazos recomendados</button>')}` + (more ? `<div class="tools"><button data-a="dsub" data-v="meta">Ver ${more} ${more === 1 ? 'recomendado' : 'recomendados'} que ${more === 1 ? 'coincide' : 'coinciden'}</button></div>` : '');
  },
  games() {
    const top = `<div class="seg subs three four">${[['log', 'Partidas'], ['tour', 'Torneos'], ['cal', 'Calendario'], ['stats', 'Estadísticas']].map(([k, t]) => `<button data-a="gsub" data-v="${k}" class="${gv.sub === k ? 'on' : ''}" aria-pressed="${gv.sub === k}">${t}</button>`).join('')}</div>`;
    if (gv.sub === 'tour') return gv.id ? tourPage() : top + tourList(); if (gv.sub === 'cal') return top + calHtml(); if (gv.sub === 'stats') return top + statsHtml();
    const decks = all('deck').sort((a, b) => a.name.localeCompare(b.name)), games = all('game').sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    if (!decks.length) return top + soon() + empty('Para marcar partidas, crea primero un mazo. Basta con el nombre.', '<button class="pri" data-a="deck" data-id="">Nuevo mazo</button>');
    if (!decks.some(d => d.id === g.deck)) g.deck = decks[0].id;
    const mine = games.filter(x => x.deck === g.deck), t = tally(mine), vs = new Map();
    for (const x of mine) { const k = x.opp || 'Sin anotar'; if (!vs.has(k)) vs.set(k, []); vs.get(k).push(x); }
    const turn = f => { const r = tally(mine.filter(x => x.first === f)); return r.n ? `${r.pct}% (${r.n})` : '—'; };
    return top + soon() + `<div class="log"><div class="chips" aria-label="Mi mazo">${decks.map(d => `<button data-a="gdeck" data-id="${esc(d.id)}" class="${d.id === g.deck ? 'on' : ''}">${esc(d.name)}</button>`).join('')}</div>
    ${logPanel(games)}</div>
    <div class="cols"><section><h2>${esc(recs.get(g.deck).name)}</h2>${t.n ? `<div class="sum"><h1 class="num">${t.pct}%</h1><p>${t.w} ganadas, ${t.l} perdidas, ${t.t} empates<br><span class="dim">Partiendo primero ${turn(true)} · segundo ${turn(false)}${streak(mine)}</span></p></div>${[...vs].sort((a, b) => b[1].length - a[1].length).map(([k, x]) => { const r = tally(x); return `<div class="row"><div class="t">${esc(k)}${meter(r)}</div><span class="num">${r.w}-${r.l}-${r.t}</span><b class="num">${r.pct}%</b></div>`; }).join('')}` : '<p class="dim">Todavía no hay partidas con este mazo.</p>'}</section>
    <section><h2>Últimas partidas</h2>${games.slice(0, 30).map(x => gameRow(x, [deckOf(x), recs.get(x.tour)?.name, fecha(x.date), x.note])).join('') || '<p class="dim">Nada por ahora.</p>'}</section></div>`;
  },
};
const fecha = d => new Date(d + 'T12:00').toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: d.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' });
function tally(l) { const w = l.filter(x => x.res === 'W').length, t = l.filter(x => x.res === 'T').length, n = l.length; return { w, t, n, l: n - w - t, pct: n ? Math.round(w / n * 100) : 0 }; }
const streak = l => { let k = 0; while (l[k] && l[k].res === l[0].res) k++; return k > 1 ? `<br>${l[0].res === 'W' ? `Racha: ${k} ganadas seguidas` : l[0].res === 'L' ? `Llevas ${k} perdidas seguidas` : ''}` : ''; }; // l: de la más nueva a la más antigua
const meter = r => `<div class="meter"><i style="width:${r.w / r.n * 100}%"></i><i style="width:${r.t / r.n * 100}%"></i></div>`;
const same = c => (byId.get(c)?.en || c).replace(/^Basic (?=.* Energy$)/, ''); // las energías básicas cambiaron de nombre entre ediciones
function owned() { const m = new Map(); for (const [c, o] of stock()) { const k = same(c); m.set(k, (m.get(k) || 0) + Math.max(0, o.total)); } return m; }
function deckStat(d) { // cuenta como tuya cualquier edición con el mismo nombre
  const own = owned(), need = new Map(); let n = 0, val = 0, miss = 0, cost = 0;
  for (const l of d.lines || []) {
    n += l.q; const p = l.c ? price(l.c, '') || 0 : 0; val += p * l.q;
    const k = l.c ? same(l.c) : null, left = k ? own.get(k) || 0 : 0, use = Math.min(left, l.q);
    if (k) own.set(k, left - use);
    l.c && need.set(l.c, l.q - use); if (l.c) { miss += l.q - use; cost += (l.q - use) * p; }
  }
  return { n, val, miss, cost, need };
}

/* ---------- torneos en los que jugué y estadísticas ---------- */
const TK = { liga: 'Liga', chal: 'League Challenge', cup: 'League Cup', pre: 'Prerelease', reg: 'Regional', esp: 'Evento especial', int: 'Internacional', mun: 'Mundial', net: 'En línea', otro: 'Otro' };
const gv = { sub: 'log', id: '', f: { on: 'all', t: 'all', deck: '' } };
const deckOf = x => recs.get(x.deck)?.name || (x.tour && recs.get(x.tour)?.dname) || x.dname || 'Mazo sin anotar', wlt = r => `${r.w}-${r.l}-${r.t}`, isBye = x => x.opp === 'Bye';
function oppList(games) {
  const seen = new Map(); for (const x of games) if (!isBye(x)) seen.set(x.opp, (seen.get(x.opp) || 0) + 1);
  const opps = [...seen].filter(x => x[0]).sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]);
  for (const d of metaAll()) if (opps.length < 12 && !opps.some(o => norm(o) === norm(d.name))) opps.push(d.name); // rivales más comunes hoy
  return opps;
}
function logPanel(games) { // rival, turno y resultado: lo usan las partidas sueltas y las rondas de un torneo
  const opps = oppList(games);
  return `<button class="pri" data-a="duel">${du?.on ? 'Seguir la partida en juego' : 'Modo partida: reloj, premios y daño'}</button><label>Mazo rival<input id="opp" value="${esc(g.opp)}" placeholder="Escribe o toca uno" autocomplete="off"></label>
    ${opps.length ? `<div class="chips">${opps.map(o => `<button data-a="opp" data-v="${esc(o)}" class="${o === g.opp ? 'on' : ''}">${esc(o)}</button>`).join('')}</div>` : ''}
    <div class="seg"><button data-a="first" data-v="1" class="${g.first === true ? 'on' : ''}">Partí primero</button><button data-a="first" data-v="0" class="${g.first === false ? 'on' : ''}">Partí segundo</button></div>
    <div class="res"><button class="w" data-a="game" data-v="W">Gané</button><button class="l" data-a="game" data-v="L">Perdí</button><button class="d" data-a="game" data-v="T">Empate</button></div>`;
}
const gameRow = (x, sub) => `<div class="row"><span class="tag ${x.res === 'W' ? 'win' : x.res === 'L' ? 'loss' : ''}">${{ W: 'Ganada', L: 'Perdida', T: 'Empate' }[x.res]}</span><button class="t" data-a="gedit" data-id="${esc(x.id)}">${esc(x.opp || 'Rival sin anotar')}<small>${esc(sub.filter(Boolean).join(' · '))}</small></button></div>`;
const roundsOf = id => all('game').filter(x => x.tour === id).sort((a, b) => (a.rd || 0) - (b.rd || 0) || a.id.localeCompare(b.id));
const fake = r => ['W', 'L', 'T'].flatMap(k => Array(Math.min(99, r[{ W: 'w', L: 'l', T: 't_' }[k]] || 0)).fill({ res: k, deck: r.deck, dname: r.dname, opp: '', first: null, date: r.date, tour: r.id })); // resultado total anotado sin detallar rondas
function tourTally(r) { const l = roundsOf(r.id); return tally(l.length ? l : fake(r)); }
const done = r => !r.plan || !!(r.pos || r.w || r.l || r.t_) || roundsOf(r.id).length > 0; // lo agendado cuenta como jugado recién cuando tiene algún resultado
const tours = () => all('tour').filter(done).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
const posTxt = r => r.pos ? `${r.pos}.º${r.n ? ` de ${r.n.toLocaleString('es-CL')}` : ''}` : r.n ? `${r.n.toLocaleString('es-CL')} jugadores` : '', net = r => convert((r.prize || 0) - (r.fee || 0), r.cur || 'CLP') || 0;
function tourList() {
  const l = tours(); return `<div class="tools"><button class="pri" data-a="touredit" data-id="">Anotar torneo</button></div>${pending()}${l.length ? `<div class="decks">${l.slice(0, limit).map(r => { const t = tourTally(r); return `<button class="deck" data-a="tour" data-id="${esc(r.id)}"><strong>${esc(r.name)}</strong><span>${esc([fecha(r.date), r.place].filter(Boolean).join(' · '))}</span><span>${esc(deckOf(r))}</span><span class="num">${[posTxt(r) && `<b>${posTxt(r)}</b>`, t.n ? wlt(t) : 'Sin rondas'].filter(Boolean).join(' · ')}</span>${t.n ? meter(t) : ''}</button>`; }).join('')}</div>${l.length > limit ? '<div class="tools"><button data-a="more">Mostrar más</button></div>' : ''}` : empty('Anota cada torneo con su fecha, lugar y mazo. Puedes marcar las rondas mientras juegas, o poner solo el resultado de uno que ya pasó.')}`;
}
function tourPage() {
  const r = recs.get(gv.id); if (!r || r.del) { gv.id = ''; return VIEWS.games(); } const l = roundsOf(r.id), t = tourTally(r), left = daysTo(r.date), open = !done(r), ev = evs.ev.find(x => 'ev:' + x.id === r.id), info = [[fecha(r.date), 'Fecha'], [r.hour, 'Hora'], [r.place, 'Lugar'], [TK[r.kind], 'Tipo'], [deckOf(r), 'Mazo'], [posTxt(r), r.pos ? 'Puesto' : 'Asistencia'], [r.pts, 'Puntos'], [r.fee && money(r.fee, r.cur), 'Inscripción'], [r.prize && money(r.prize, r.cur), 'Premios'], [r.note, 'Nota']].filter(x => x[0]);
  return `<div class="bkh"><button data-a="tourback" aria-label="Volver a mis torneos">‹</button><div><h1>${esc(r.name)}</h1><p class="dim num">${t.n ? `${wlt(t)} · ${t.pct}% ganadas` : left > 0 ? inDays(r.date) : 'Marca tu primera ronda'}</p></div><button data-a="touredit" data-id="${esc(r.id)}">Editar</button></div>
  ${open && left >= 0 && ev && ev.d !== r.date ? `<div class="note"><span>La fecha oficial ahora es ${esc(fecha(ev.d))}.</span><button data-a="evdate" data-id="${esc(r.id)}">Cambiar</button></div>` : ''}
  <div class="cols"><section>${left > 0 ? `<div class="log"><h2 style="margin:0">${inDays(r.date)}</h2><p>Ese día, entra aquí para marcar tus rondas.</p><button class="pri" data-a="ics" data-id="${esc(r.id)}">Poner en el calendario del teléfono</button>${r.deck || r.dname ? '' : `<button data-a="touredit" data-id="${esc(r.id)}">Elegir mazo</button>`}<button data-a="notour" data-id="${esc(r.id)}">Ya no voy</button></div>` : `<div class="log"><h2 style="margin:0">Ronda ${l.length + 1}</h2>${logPanel(all('game'))}<button data-a="bye">Bye (pasé sin jugar)</button>${open ? `<button data-a="notour" data-id="${esc(r.id)}">Al final no fui</button>` : ''}</div>`}${!r.pos && left <= 0 ? `<div class="note" style="margin-top:16px"><span>¿Terminó? Anota en qué puesto quedaste.</span><button data-a="touredit" data-id="${esc(r.id)}">Anotar puesto</button></div>` : ''}</section>
  <section><h2>${left > 0 ? 'Datos' : 'Rondas'}</h2>${left > 0 ? '' : l.map((x, i) => gameRow(x, [`Ronda ${i + 1}`, x.first === true ? 'partí primero' : x.first === false ? 'partí segundo' : '', x.note])).join('') || `<p class="dim">${t.n ? 'Anotaste solo el resultado total. Si marcas rondas, se usarán esas.' : 'Nada por ahora.'}</p>`}<dl>${info.map(([v, k]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${/^https:/.test(r.url || '') ? `<p style="margin-top:12px"><a href="${esc(r.url)}" target="_blank" rel="noopener">Página oficial del torneo</a></p>` : ''}</section></div>`;
}
function drawTour() {
  const r = cur.r, D = all('deck').sort((a, b) => a.name.localeCompare(b.name)), has = roundsOf(r.id).length, num = (id, v, t, x = '') => `<label>${t}<input id="${id}" type="number" inputmode="numeric" min="0" value="${v || ''}" ${x}></label>`, tbd = !r.deck && !r.dname, other = !r.deck && !!r.dname, soonF = r.date > today();
  if (r.deck && !D.some(d => d.id === r.deck) && recs.get(r.deck)) D.push(recs.get(r.deck));
  sheet(`${head(cur.isNew ? soonF ? 'Agendar torneo' : 'Anotar torneo' : 'Editar torneo')}<div class="two"><label>Tipo<select id="tkind">${opts(TK, r.kind)}</select></label><label>Fecha<input id="tdate" type="date" value="${esc(r.date)}"></label></div>
  <div class="two"><label>Hora (opcional)<input id="thour" type="time" value="${esc(r.hour)}"></label>${num('tfee', r.fee, `Inscripción (${esc(r.cur)})`)}</div>${cur.isNew ? `<label>Repetir<select id="trep">${opts({ 1: 'No, solo ese día', 4: 'Cada semana, 4 veces', 8: 'Cada semana, 8 veces', 12: 'Cada semana, 12 veces' }, '1')}</select></label>` : ''}
  <label>Dónde<input id="tplace" list="places" value="${esc(r.place)}" placeholder="Tienda o ciudad" autocomplete="off"></label><datalist id="places">${[...new Set(all('tour').map(x => x.place).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join('')}</datalist>
  <label>Mazo<select id="tdeck">${D.map(d => `<option value="${esc(d.id)}"${d.id === r.deck ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}<option value=""${other ? ' selected' : ''}>Otro mazo</option><option value="?"${tbd ? ' selected' : ''}>Todavía no sé</option></select></label>
  <label id="tdnl"${other ? '' : ' hidden'}>Nombre del mazo<input id="tdn" list="dnames" value="${esc(r.dname)}" autocomplete="off"></label><datalist id="dnames">${[...new Set(metaAll().map(d => d.name))].map(x => `<option value="${esc(x)}">`).join('')}</datalist>
  <label>Nombre (opcional)<input id="tname" value="${esc(cur.isNew || r.name === TK[r.kind] ? '' : r.name)}" placeholder="Ej.: Copa de diciembre" autocomplete="off"></label>
  <div id="tres"${soonF ? ' hidden' : ''}><div class="two tri">${num('tpos', r.pos, 'Puesto')}${num('tn', r.n, 'Jugadores')}${num('tpts', r.pts, 'Puntos')}</div>
  ${has ? '' : `<p class="dim">Si no vas a marcar las rondas una por una, pon el resultado total:</p><div class="two tri">${num('tw', r.w, 'Ganadas', 'max="99"')}${num('tl', r.l, 'Perdidas', 'max="99"')}${num('tt', r.t_, 'Empates', 'max="99"')}</div>`}
  ${num('tprize', r.prize, `Valor de los premios (${esc(r.cur)})`)}</div><label>Nota<input id="tnote" value="${esc(r.note)}"></label>
  <button class="pri" data-a="savetour">Guardar torneo</button>${cur.isNew ? '' : `<button class="loss" data-a="deltour">Eliminar torneo${has ? ' y sus rondas' : ''}</button>`}`);
}
const TOUR = {
  gsub: e => { gv.sub = e.v; gv.id = ''; limit = 120; render(); scrollTo(0, 0); }, tour: e => { if (!gv.id) gv.back = gv.sub; gv.sub = 'tour'; gv.id = e.id; g.opp = ''; g.first = null; render(); scrollTo(0, 0); }, tourback: () => { gv.id = ''; gv.sub = gv.back || 'tour'; render(); },
  touredit: e => { const x = recs.get(e.id), last = all('tour').sort((a, b) => b.t - a.t).find(x => !x.id.startsWith('ev:')); cur = { k: 'tour', isNew: !x, r: x ? { ...x } : { id: uid(), type: 'tour', name: '', kind: last?.kind || 'liga', date: e.v || today(), hour: '', url: '', place: last?.place || '', deck: recs.get(g.deck) && !recs.get(g.deck).del ? g.deck : all('deck')[0]?.id || '', dname: '', pos: 0, n: 0, w: 0, l: 0, t_: 0, pts: 0, fee: 0, prize: 0, cur: conf().cur, note: '' } }; drawTour(); },
  savetour: () => {
    const v = id => $('#' + id)?.value.trim() || '', n = id => Math.max(0, parseInt(v(id)) || 0), o = cur.r, r = { ...o, kind: v('tkind'), date: v('tdate') || today(), place: v('tplace'), hour: v('thour'), deck: v('tdeck') === '?' ? '' : v('tdeck'), dname: v('tdeck') ? '' : v('tdn'), pos: n('tpos'), n: n('tn'), pts: n('tpts'), fee: n('tfee'), prize: n('tprize'), note: v('tnote') };
    r.name = v('tname') || TK[r.kind]; if ($('#tw')) Object.assign(r, { w: Math.min(99, n('tw')), l: Math.min(99, n('tl')), t_: Math.min(99, n('tt')) });
    if (r.pos && r.n && r.pos > r.n) return toast('El puesto no puede ser mayor que la cantidad de jugadores');
    const isNew = cur.isNew, now = today(), rep = +v('trep') || 1, clean = { pos: 0, n: 0, pts: 0, prize: 0, w: 0, l: 0, t_: 0 }; r.plan = r.date > now ? 1 : r.date === now ? o.plan || 0 : 0; if (isNew && r.plan) Object.assign(r, clean);
    const more = Array.from({ length: rep - 1 }, (_, i) => { const d = addDays(r.date, 7 * (i + 1)); return { ...r, ...clean, id: uid(), date: d, plan: d >= now ? 1 : 0 }; }).filter(x => x.plan);
    close(); if (isNew) { if (r.plan || more.length) { gv.sub = 'cal'; gv.id = ''; kal.m = r.date.slice(0, 7); kal.d = ''; } else { if (!gv.id) gv.back = gv.sub; gv.sub = 'tour'; gv.id = r.id; } }
    putAll([r, ...more, ...roundsOf(r.id).filter(x => x.deck !== r.deck || x.date !== r.date).map(x => ({ ...x, deck: r.deck, date: r.date }))], more.length ? `${more.length + 1} torneos agendados` : r.plan ? 'Torneo agendado' : 'Torneo guardado'); if (isNew) scrollTo(0, 0);
  },
  deltour: () => { const r = recs.get(cur.r.id); close(); gv.id = ''; gv.sub = gv.back || 'tour'; putAll([r, ...roundsOf(r.id)].map(x => ({ ...x, del: 1 })), 'Torneo eliminado'); },
  notour: e => { const r = recs.get(e.id); gv.id = ''; gv.sub = gv.back || 'tour'; putAll([{ ...r, del: 1 }], 'Torneo quitado'); },
  evgo: e => { const x = evs.ev.find(x => x.id === e.id); putAll([{ id: 'ev:' + x.id, type: 'tour', name: x.n, kind: x.k, date: x.d, hour: '', url: x.u, plan: 1, place: country(x.c), deck: '', dname: '', pos: 0, n: 0, w: 0, l: 0, t_: 0, pts: 0, fee: 0, prize: 0, cur: conf().cur, note: '' }], 'Agregado a tus torneos'); },
  evdate: e => { const r = recs.get(e.id), x = evs.ev.find(x => 'ev:' + x.id === e.id); putAll([{ ...r, date: x.d }], 'Fecha cambiada'); },
  calm: e => { const d = new Date(kal.m + '-15T12:00'); d.setMonth(d.getMonth() + +e.v); kal.m = d.toLocaleDateString('sv').slice(0, 7); kal.d = ''; render(); }, cald: e => { kal.d = kal.d === e.v ? '' : e.v; render(); }, caltoday: () => { kal.m = today().slice(0, 7); kal.d = ''; render(); },
  ics: e => { const l = e.id ? [recs.get(e.id)] : plans(); download(e.id ? 'torneo.ics' : 'mis-torneos.ics', 'text/calendar;charset=utf-8', icsOf(l)); },
  bye: () => { g.opp = 'Bye'; g.first = null; ACT.game({ v: 'W' }); },
};
/* ---------- modo partida: reloj, premios, daño y moneda ---------- */
// Se guarda en este equipo (localStorage) para seguir si se cierra la app. Lado 0: yo, lado 1: rival. s: juegos ganados (al mejor de 3).
let du = (() => { try { return JSON.parse(ls.get('duel')); } catch { return null; } })(), duT = 0, duLock = null, duPan = false, duSure = false, duRnd = '', duAc = null;
const board = () => ({ p: [6, 6], d: [Array(9).fill(0), Array(9).fill(0)], sel: [1, 0] }), newDu = () => ({ on: true, tour: gv.sub === 'tour' ? gv.id : '', deck: g.deck, opp: g.opp, first: g.first, min: +ls.get('dumin') || 50, end: 0, left: (+ls.get('dumin') || 50) * 6e4, rang: false, s: [0, 0], n: [5, 5], ...board() });
const saveDu = () => ls.set('duel', JSON.stringify(du)), left = () => du.end ? du.end - Date.now() : du.left, clock = ms => { const t = Math.abs(ms < 0 ? Math.floor(-ms / 1000) : Math.ceil(ms / 1000)); return `${ms <= -1000 ? '+' : ''}${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const awake = async () => { try { duLock = await navigator.wakeLock?.request('screen'); } catch {} }; // la pantalla no se apaga mientras juegas
function beep() { try { for (const i of [0, 1, 2]) { const o = duAc.createOscillator(), v = duAc.createGain(), t = duAc.currentTime + i * .45; o.frequency.value = 880; v.gain.setValueAtTime(.3, t); v.gain.exponentialRampToValueAtTime(.001, t + .35); o.connect(v).connect(duAc.destination); o.start(t); o.stop(t + .36); } } catch {} }
function tickDu() {
  const b = $('#dutime'); if (!b || !du) return; const ms = left(); b.querySelector('b').textContent = clock(ms); b.classList.toggle('low', ms <= 3e5 && ms > 0); b.classList.toggle('over', ms <= 0);
  if (ms <= 0 && du.end && !du.rang) { du.rang = true; saveDu(); beep(); navigator.vibrate?.([300, 150, 300, 150, 300]); }
}
function drawDu() {
  const T = du.tour && recs.get(du.tour), who = ['Yo', 'Rival'], slot = i => i ? `Banca ${i}` : 'Activo', [ss, si] = du.sel, out = du.p.findIndex(x => !x), b = $('#duel .dub'), y = b?.scrollTop || 0;
  const side = k => `<section class="dus" aria-label="${who[k]}"><div class="duh"><h2>${who[k]}</h2>${du.s[0] + du.s[1] ? `<span class="tag num">${du.s[k]} ${du.s[k] === 1 ? 'juego' : 'juegos'}</span>` : ''}<span class="dim">Premios <b class="num">${du.p[k]}</b></span><button data-a="dubench" data-v="${k}">Banca de ${du.n[k]}</button></div>
    <div class="dup">${Array.from({ length: 6 }, (_, i) => `<button data-a="duprize" data-s="${k}" data-i="${i}" class="${i < du.p[k] ? 'on' : ''}" aria-label="${i < du.p[k] ? `Dejar ${i} ${i === 1 ? 'premio' : 'premios'}` : `Volver a ${i + 1} ${i ? 'premios' : 'premio'}`}"></button>`).join('')}</div>
    <div class="dud">${Array.from({ length: du.n[k] + 1 }, (_, i) => `<button data-a="dusel" data-s="${k}" data-i="${i}" class="${ss === k && si === i ? 'on' : ''}${du.d[k][i] ? ' hit' : ''}" aria-pressed="${ss === k && si === i}" aria-label="${who[k]}, ${slot(i)}, ${du.d[k][i]} de daño"><b class="num">${du.d[k][i]}</b><span>${i || 'Activo'}</span></button>`).join('')}</div></section>`;
  const panel = () => `<div class="dub log"><h2>Este juego</h2><p class="dim">Si juegan al mejor de tres, marca quién ganó y sigue con el próximo. El reloj no se detiene.</p><div class="two"><button data-a="dugame" data-v="0">Gané este juego</button><button data-a="dugame" data-v="1">Perdí este juego</button></div>
    <h2>Terminó la partida${du.s[0] + du.s[1] ? ` (${du.s[0]}-${du.s[1]})` : ''}</h2><p class="dim">${esc(T && !T.del ? `Se anota en ${T.name}, ronda ${roundsOf(T.id).length + 1}.` : `Se anota con ${recs.get(du.deck)?.name || 'tu mazo'}.`)}</p>
    <label>Mazo rival<input id="dopp" value="${esc(du.opp)}" placeholder="Escribe o toca uno" autocomplete="off"></label><div class="chips">${oppList(all('game')).map(o => `<button data-a="duopp" data-v="${esc(o)}" class="${norm(o) === norm(du.opp) ? 'on' : ''}">${esc(o)}</button>`).join('')}</div>
    <div class="seg"><button data-a="dufirst" data-v="1" class="${du.first === true ? 'on' : ''}">Partí primero</button><button data-a="dufirst" data-v="0" class="${du.first === false ? 'on' : ''}">Partí segundo</button></div>
    <div class="res"><button class="w" data-a="duend" data-v="W">Gané</button><button class="l" data-a="duend" data-v="L">Perdí</button><button class="d" data-a="duend" data-v="T">Empate</button></div>
    <button class="loss" data-a="dureset">${duSure ? 'Toca otra vez para borrarla' : 'Borrar esta partida sin anotarla'}</button></div><div class="duf"><button data-a="dupanel">Volver al juego</button></div>`;
  const mins = [...new Set([25, 30, 40, 50, 60, 75, du.min])].sort((a, b) => a - b);
  $('#duel').innerHTML = `<div class="dut"><button data-a="duclose">Salir</button><button id="dutime" data-a="dutime" aria-label="${du.end ? 'Pausar' : 'Iniciar'} el reloj"><b class="num">${clock(left())}</b><span>${du.end ? 'Pausar' : du.left === du.min * 6e4 ? 'Iniciar' : 'Seguir'}</span></button><select id="dumin" aria-label="Duración">${mins.map(m => `<option value="${m}"${m === du.min ? ' selected' : ''}>${m} min</option>`).join('')}</select></div>
  ${duPan ? panel() : `<div class="dub"><div class="duw">${side(1)}${side(0)}</div>
    ${out >= 0 ? `<div class="note"><span>${out ? 'Tu rival sacó' : 'Sacaste'} todos los premios.</span><button data-a="dugame" data-v="${out}">Próximo juego</button></div>` : ''}
    <div class="duc"><p><b>${who[ss]}, ${slot(si).toLowerCase()}</b> <span class="num">${du.d[ss][si]} de daño</span></p><div class="dua">${[-10, 10, 50, 100].map(n => `<button data-a="dudmg" data-v="${n}">${n < 0 ? '−' : '+'}${Math.abs(n)}</button>`).join('')}</div><div class="two"><button data-a="duswap"${si ? '' : ' disabled'}>Pasar a activo</button><button data-a="duko">Debilitado</button></div></div></div>
  <div class="duf"><button data-a="durnd" data-v="coin">Moneda</button><button data-a="durnd" data-v="die">Dado</button><output aria-live="polite">${duRnd}</output><button class="pri" data-a="dupanel">Terminar</button></div>`}`;
  const n = $('#duel .dub'); if (n) n.scrollTop = y; tickDu();
}
const du2 = f => e => { f(e); saveDu(); drawDu(); };
const DUEL = {
  duel: () => { if (!du?.on) du = newDu(); saveDu(); duPan = duSure = false; duRnd = ''; drawDu(); $('#duel').showModal(); $('#dutime').focus(); awake(); clearInterval(duT); duT = setInterval(tickDu, 250); },
  duclose: () => $('#duel').close(), dupanel: () => { duPan = !duPan; duSure = false; drawDu(); $('#duel .dub').scrollTop = 0; },
  dutime: du2(() => { try { duAc ||= new AudioContext(); duAc.resume(); } catch {} if (du.end) { du.left = left(); du.end = 0; } else du.end = Date.now() + du.left; ls.set('dumin', du.min); }),
  duprize: du2(e => { const k = +e.s, i = +e.i; du.p[k] = i < du.p[k] ? i : i + 1; }), dusel: du2(e => { du.sel = [+e.s, +e.i]; }), dubench: du2(e => { const k = +e.v; du.n[k] = du.n[k] === 5 ? 8 : 5; if (du.n[k] === 5) { du.d[k].fill(0, 6); if (du.sel[0] === k && du.sel[1] > 5) du.sel[1] = 0; } }),
  dudmg: du2(e => { const [k, i] = du.sel; du.d[k][i] = Math.min(990, Math.max(0, du.d[k][i] + +e.v)); }), duko: du2(() => { const [k, i] = du.sel; du.d[k][i] = 0; }), duswap: du2(() => { const [k, i] = du.sel, d = du.d[k]; [d[0], d[i]] = [d[i], d[0]]; du.sel = [k, 0]; }),
  durnd: e => { const n = crypto.getRandomValues(new Uint32Array(1))[0]; duRnd = e.v === 'coin' ? n % 2 ? 'Cara' : 'Sello' : `Dado: ${n % 6 + 1}`; navigator.vibrate?.(12); const o = $('#duel output'); o.textContent = duRnd; if (!calm()) o.animate([{ transform: 'rotateX(720deg) scale(.7)', opacity: .3 }, { transform: 'none', opacity: 1 }], 380); },
  dugame: du2(e => { du.s[+e.v]++; Object.assign(du, board()); du.first = null; duPan = false; }), duopp: du2(e => { du.opp = du.opp === e.v ? '' : e.v; }), dufirst: du2(e => { const v = e.v === '1'; du.first = du.first === v ? null : v; }),
  dureset: () => { if (!duSure) { duSure = true; drawDu(); return; } du = null; ls.set('duel', 'null'); $('#duel').close(); toast('Partida borrada'); },
  duend: e => {
    const x = du, T = x.tour && recs.get(x.tour); du = null; ls.set('duel', 'null'); $('#duel').close();
    tab = 'games'; ls.set('tab', tab); gv.sub = T && !T.del ? 'tour' : 'log'; gv.id = gv.sub === 'tour' ? T.id : ''; if (!gv.id && recs.get(x.deck) && !recs.get(x.deck).del) g.deck = x.deck;
    g.opp = x.opp; g.first = x.first; ACT.game({ v: e.v, note: x.s[0] + x.s[1] ? `Juegos ${x.s[0]}-${x.s[1]}` : '' });
  },
};

/* ---------- calendario: mis torneos agendados y los oficiales (docs/calendario.json) ---------- */
let evs = { ev: [] };
const kal = { m: today().slice(0, 7), d: '', z: ls.get('calz') || 'lat' }, LAT = 'AR BO BR CL CO CR CU DO EC GT HN MX NI PA PE PR PY SV UY VE'.split(' ');
const addDays = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv'); }, daysTo = d => Math.round((new Date(d + 'T12:00') - new Date(today() + 'T12:00')) / 864e5);
const inDays = d => { const n = daysTo(d); return n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : n > 1 ? `En ${n} días` : n === -1 ? 'Ayer' : `Hace ${-n} días`; };
const country = c => { try { return new Intl.DisplayNames('es', { type: 'region' }).of(c); } catch { return c; } }, flag = c => /^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map(x => x.charCodeAt(0) + 127397)) : '';
const byDay = (a, b) => a.date.localeCompare(b.date) || (a.hour || '').localeCompare(b.hour || ''), plans = () => all('tour').filter(r => r.date >= today() && !done(r)).sort(byDay);
const official = () => evs.ev.filter(x => { const r = recs.get('ev:' + x.id); return (!r || r.del) && (kal.z === 'all' || (kal.z === 'cl' ? x.c === 'CL' : LAT.includes(x.c))); });
const myRow = r => { const t = tourTally(r); return `<div class="row"><i class="mk me"></i><button class="t" data-a="tour" data-id="${esc(r.id)}">${esc(r.name)}<small>${esc([fecha(r.date), r.hour, r.place, r.deck || r.dname ? deckOf(r) : done(r) ? '' : 'Falta elegir mazo'].filter(Boolean).join(' · '))}</small></button><span class="tag num">${done(r) ? posTxt(r) || (t.n ? wlt(t) : 'Jugado') : inDays(r.date)}</span></div>`; };
const evRow = x => `<div class="row"><i class="mk"></i><div class="t">${flag(x.c)} ${esc(x.n)}<small>${esc([fecha(x.d), country(x.c), x.d >= today() ? inDays(x.d).toLowerCase() : ''].filter(Boolean).join(' · '))}${/^https:/.test(x.u) ? ` · <a href="${esc(x.u)}" target="_blank" rel="noopener">Ver página</a>` : ''}</small></div>${x.d >= today() ? `<button data-a="evgo" data-id="${esc(x.id)}">Voy a ir</button>` : ''}</div>`;
function pending() { const l = all('tour').filter(r => r.date < today() && !done(r)).sort(byDay); return l.length ? `<h2>Falta anotar cómo te fue</h2>${l.map(myRow).join('')}<h2>Jugados</h2>` : ''; }
function soon() { const r = plans()[0]; return r && daysTo(r.date) <= 7 ? `<div class="note"><span><b>${inDays(r.date)}${r.hour ? ` a las ${esc(r.hour)}` : ''}:</b> ${esc(r.name)}${r.place ? `, ${esc(r.place)}` : ''}</span><button data-a="tour" data-id="${esc(r.id)}">${daysTo(r.date) ? 'Ver' : 'Marcar rondas'}</button></div>` : ''; }
function calHtml() {
  const now = today(), first = new Date(kal.m + '-01T12:00'), pad = (first.getDay() + 6) % 7, len = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), my = new Map(), of = new Map(), add = (m, k, x) => (m.get(k) || m.set(k, []).get(k)).push(x);
  for (const r of all('tour').sort(byDay)) add(my, r.date, r); const O = official(); for (const x of O) add(of, x.d, x);
  const P = plans(), next = O.filter(x => x.d >= now), title = first.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' }), long = d => new Date(d + 'T12:00').toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
  const cell = i => { const d = `${kal.m}-${String(i + 1).padStart(2, '0')}`, a = my.get(d)?.length || 0, b = of.get(d)?.length || 0; return `<button data-a="cald" data-v="${d}" class="${[d === now && 'now', d === kal.d && 'on'].filter(Boolean).join(' ')}" aria-pressed="${d === kal.d}" aria-label="${esc(long(d) + (a ? `, ${a} ${a === 1 ? 'torneo mío' : 'torneos míos'}` : '') + (b ? `, ${b} ${b === 1 ? 'oficial' : 'oficiales'}` : ''))}"><span class="num">${i + 1}</span><span class="mks">${a ? '<i class="mk me"></i>' : ''}${b ? '<i class="mk"></i>' : ''}</span></button>`; };
  const zone = `<select id="calz" aria-label="Torneos oficiales de">${opts({ cl: 'Chile', lat: 'Latinoamérica', all: 'Todo el mundo' }, kal.z)}</select>`;
  const day = kal.d && `<h2 class="cap">${esc(long(kal.d))}</h2>${(my.get(kal.d) || []).map(myRow).join('')}${(of.get(kal.d) || []).map(evRow).join('') || (my.has(kal.d) ? '' : '<p class="dim">No hay torneos ese día.</p>')}<div class="tools"><button class="pri" data-a="touredit" data-id="" data-v="${kal.d}">${kal.d > now ? 'Agendar' : 'Anotar'} torneo este día</button><button data-a="cald" data-v="${kal.d}">Ver todos</button></div>`;
  return `<div class="cols calw"><section><div class="calh"><button data-a="calm" data-v="-1" aria-label="Mes anterior">‹</button><h2 class="cap">${esc(title)}</h2><button data-a="calm" data-v="1" aria-label="Mes siguiente">›</button></div>
  <div class="cal"><b>lu</b><b>ma</b><b>mi</b><b>ju</b><b>vi</b><b>sá</b><b>do</b>${'<i></i>'.repeat(pad)}${Array.from({ length: len }, (_, i) => cell(i)).join('')}</div>
  <p class="dim leg"><span><i class="mk me"></i> Mis torneos</span><span><i class="mk"></i> Oficiales (día en que empiezan)</span>${kal.m !== now.slice(0, 7) ? '<button class="link" data-a="caltoday">Volver a hoy</button>' : ''}</p></section>
  <section>${day || `<div class="tools"><button class="pri" data-a="touredit" data-id="" data-v="${addDays(now, 1)}">Agendar torneo</button>${P.length > 1 ? '<button data-a="ics" data-id="">Pasar todos al calendario del teléfono</button>' : ''}</div>
  <h2>Mis próximos torneos</h2>${P.slice(0, limit).map(myRow).join('') || '<p class="dim">Agenda la liga de tu tienda, o toca “Voy a ir” en un torneo oficial.</p>'}
  <div class="ofh"><h2>Oficiales</h2>${zone}</div>${next.map(evRow).join('') || `<p class="dim">${evs.ev.length ? 'No hay fechas anunciadas por ahora.' : 'Todavía no se cargan las fechas. Revisa tu conexión.'}</p>`}
  <p class="dim" style="margin-top:12px">${evs.at ? `Fechas de <a href="https://limitlesstcg.com/tournaments/upcoming" target="_blank" rel="noopener">Limitless</a>, revisadas el ${esc(fecha(evs.at))}. ` : ''}Las ligas y copas de tiendas no vienen aquí: búscalas en el <a href="https://events.pokemon.com/EventLocator" target="_blank" rel="noopener">buscador oficial de Pokémon</a>.</p>`}</section></div>`;
}
function icsOf(l) { // archivo que abren el calendario del iPhone, el de Android y el del computador
  const x = s => String(s || '').replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), al = (t, r) => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + x(r.name), 'TRIGGER:' + t, 'END:VALARM'], stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mis cartas//ES', ...l.flatMap(r => { const d = r.date.replace(/-/g, ''); return ['BEGIN:VEVENT', `UID:${r.id}@mis-cartas`, 'DTSTAMP:' + stamp, ...r.hour ? [`DTSTART:${d}T${r.hour.replace(':', '').slice(0, 4)}00`, 'DURATION:PT4H'] : ['DTSTART;VALUE=DATE:' + d], 'SUMMARY:' + x(r.name), ...r.place ? ['LOCATION:' + x(r.place)] : [], ...r.deck || r.dname ? ['DESCRIPTION:' + x('Mazo: ' + deckOf(r))] : [], ...al(r.hour ? '-P1D' : '-PT12H', r), ...r.hour ? al('-PT2H', r) : [], 'END:VEVENT']; }), 'END:VCALENDAR', ''].join('\r\n');
}
function statsHtml() {
  const f = gv.f, from = f.t === 'y' ? today().slice(0, 4) + '-01-01' : f.t === 'all' ? '' : new Date(Date.now() - f.t * 864e5).toLocaleDateString('sv');
  const every = [...all('game').filter(x => !isBye(x)), ...tours().filter(r => !roundsOf(r.id).length).flatMap(fake)], names = [...new Set([...every, ...tours()].map(deckOf))].sort((a, b) => a.localeCompare(b));
  if (!every.length && !tours().length) return empty('Cuando marques partidas o torneos, aquí verás cuánto ganas, con qué mazo te va mejor y contra quién te cuesta más.');
  if (f.deck && !names.includes(f.deck)) f.deck = '';
  const ok = x => x.date >= from && (!f.deck || deckOf(x) === f.deck), L = every.filter(x => ok(x) && (f.on === 'all' || !!x.tour === (f.on === 'tour'))).sort((a, b) => b.date.localeCompare(a.date) || (b.rd || 0) - (a.rd || 0) || (b.id || '').localeCompare(a.id || '')), T = f.on === 'free' ? [] : tours().filter(ok), t = tally(L);
  const group = (l, key) => { const m = new Map(); for (const x of l) { const k = key(x); if (k) (m.get(k) || m.set(k, []).get(k)).push(x); } return [...m].map(([k, x]) => ({ k, x, r: tally(x) })).sort((a, b) => b.r.n - a.r.n); };
  const row = (k, r, small) => `<div class="row"><div class="t">${esc(k)}${small ? `<small>${esc(small)}</small>` : ''}${r.n ? meter(r) : ''}</div>${r.n ? `<span class="num">${wlt(r)}</span><b class="num">${r.pct}%</b>` : '<span class="dim">Sin rondas</span>'}</div>`;
  const best = l => { const p = l.filter(r => r.pos).sort((a, b) => a.pos - b.pos || b.n - a.n)[0]; return p && `mejor puesto ${posTxt(p)}`; }, cnt = n => `${n} ${n === 1 ? 'torneo' : 'torneos'}`;
  const tourRows = key => { const m = new Map(); for (const r of T) { const k = key(r); if (k) (m.get(k) || m.set(k, []).get(k)).push(r); } return [...m].sort((a, b) => b[1].length - a[1].length).map(([k, l]) => { const ids = new Set(l.map(r => r.id)); return row(k, tally(L.filter(x => ids.has(x.tour))), [cnt(l.length), best(l)].filter(Boolean).join(' · ')); }).join(''); };
  const decks = group(L, deckOf), extra = [...new Set(T.map(deckOf))].filter(k => !decks.some(d => d.k === k)), vs = group(L, x => x.opp), sure = vs.filter(v => v.r.n >= 3).sort((a, b) => b.r.pct - a.r.pct || b.r.n - a.r.n), hi = sure[0], lo = sure.at(-1);
  const top = T.filter(r => r.pos).sort((a, b) => a.pos - b.pos || b.n - a.n)[0], pts = T.reduce((s, r) => s + (r.pts || 0), 0), cash = T.some(r => r.fee || r.prize) ? T.reduce((s, r) => s + net(r), 0) : null;
  const tile = (v, k) => `<div class="stat"><b class="num">${v}</b><span>${k}</span></div>`, turn = v => tally(L.filter(x => x.first === v)), t1 = turn(true), t2 = turn(false);
  const ms = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 5 + i); const k = d.toLocaleDateString('sv').slice(0, 7); return { t: d.toLocaleDateString('es-CL', { month: 'short' }), r: tally(L.filter(x => x.date.startsWith(k))) }; });
  return `<div class="tools flt3"><select id="fon" aria-label="Qué partidas">${opts({ all: 'Todo', tour: 'Solo torneos', free: 'Solo práctica' }, f.on)}</select><select id="fti" aria-label="Período">${opts({ all: 'Desde siempre', y: 'Este año', 90: 'Últimos 3 meses', 30: 'Último mes' }, f.t)}</select><select id="fdk" aria-label="Mazo"><option value="">Todos los mazos</option>${names.map(n => `<option${n === f.deck ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
  ${!L.length && !T.length ? empty('No hay partidas con estos filtros.') : `${t.n ? `<div class="sum"><h1 class="num">${t.pct}%</h1><p>ganadas en ${t.n} ${t.n === 1 ? 'partida' : 'partidas'}<br><span class="dim num">${t.w} ganadas, ${t.l} perdidas, ${t.t} empates${L.some(x => !x.id) ? '' : streak(L)}</span></p></div>` : ''}
  ${T.length ? `<div class="stats">${tile(T.length, T.length === 1 ? 'torneo jugado' : 'torneos jugados')}${top ? tile(posTxt(top), `mejor puesto, ${esc(top.name)}`) : ''}${top ? tile(T.filter(r => r.pos && r.pos <= 8).length, 'veces en top 8') : ''}${pts ? tile(pts, 'puntos ganados') : ''}${cash != null ? tile(money(Math.abs(cash)), cash < 0 ? 'gastado, descontando premios' : 'ganado, descontando inscripciones') : ''}</div>` : ''}
  ${hi && hi !== lo ? `<div class="stats">${tile(esc(hi.k), `tu mejor cruce, ${hi.r.pct}% en ${hi.r.n}`)}${tile(esc(lo.k), `el que más te cuesta, ${lo.r.pct}% en ${lo.r.n}`)}</div>` : ''}
  ${ms.filter(m => m.r.n).length > 1 ? `<h2>Porcentaje ganado por mes</h2><div class="bars" role="img" aria-label="${esc(ms.filter(m => m.r.n).map(m => `${m.t} ${m.r.pct}% de ${m.r.n}`).join(', '))}">${ms.map(m => `<div title="${esc(m.t)}: ${m.r.n ? `${m.r.pct}%, ${wlt(m.r)}` : 'sin partidas'}"><i style="height:${m.r.n ? Math.max(3, m.r.pct) : 0}%"><b class="num">${m.r.n ? m.r.pct + '%' : ''}</b></i><span class="dim">${esc(m.t)}<br>${m.r.n || '–'}</span></div>`).join('')}</div><p class="dim">Abajo, cuántas partidas jugaste cada mes.</p>` : ''}
  <div class="cols"><section><h2>Por mazo</h2>${decks.map(d => { const l = T.filter(r => deckOf(r) === d.k); return row(d.k, d.r, l.length ? [cnt(l.length), best(l)].filter(Boolean).join(' · ') : ''); }).join('')}${extra.map(k => { const l = T.filter(r => deckOf(r) === k); return row(k, tally([]), [cnt(l.length), best(l)].filter(Boolean).join(' · ')); }).join('')}
  ${t1.n + t2.n ? `<h2>Según quién parte</h2>${t1.n ? row('Partiendo primero', t1) : ''}${t2.n ? row('Partiendo segundo', t2) : ''}` : ''}</section>
  <section>${vs.length ? `<h2>Contra cada mazo</h2>${vs.slice(0, 20).map(v => row(v.k, v.r)).join('')}` : ''}</section></div>
  ${T.length ? `<div class="cols"><section><h2>Por tipo de torneo</h2>${tourRows(r => TK[r.kind])}</section><section>${T.some(r => r.place) ? `<h2>Por lugar</h2>${tourRows(r => r.place)}` : ''}</section></div>` : ''}`}`;
}

/* ---------- mazos recomendados (torneos en línea de Limitless, docs/meta.json) ---------- */
let rec30 = { decks: [], p: {} }, dsub = 'mine', msort = 'n', msrc = ls.get('msrc') || 'live';
const metaAll = () => [...rec30.live?.decks || [], ...rec30.decks], metaBy = id => metaAll().find(x => x.id === id);
const metaLines = d => d.l.map(([c, q]) => ({ c, q })), saved = id => all('deck').find(r => r.from === id), pct1 = x => x.toLocaleString('es-CL', { maximumFractionDigits: 1 }) + '%';
function metaHtml() {
  if (!rec30.decks.length) return empty('Aún no se cargan los mazos recomendados. Revisa tu conexión y vuelve a entrar.');
  const live = msrc === 'live' && rec30.live, R = live || rec30, l = R.decks.map((d, i) => ({ d, i, s: deckStat({ lines: metaLines(d) }) })), by = { n: (a, b) => a.i - b.i, w: (a, b) => live ? a.d.src[1] / a.d.src[2] - b.d.src[1] / b.d.src[2] : b.d.w - a.d.w, miss: (a, b) => a.s.cost - b.s.cost, val: (a, b) => a.s.val - b.s.val };
  return `${rec30.live ? `<div class="seg subs two2">${[['live', 'Presenciales'], ['net', 'En línea']].map(([k, t]) => `<button data-a="msrc" data-v="${k}" class="${msrc === k ? 'on' : ''}" aria-pressed="${msrc === k}">${t}</button>`).join('')}</div>` : ''}${live ? `<p class="dim">Los ${R.decks.length} con más puntos en regionales, internacionales y eventos especiales, según <a href="https://limitlesstcg.com/decks" target="_blank" rel="noopener">Limitless</a>. Las listas son de torneos desde el ${esc(fecha(R.from))}. Formato Estándar.</p>` : `<p class="dim">Los 30 más jugados en ${rec30.t} torneos en línea de <a href="https://play.limitlesstcg.com/decks?format=STANDARD" target="_blank" rel="noopener">Limitless</a>, del ${esc(fecha(rec30.from))} al ${esc(fecha(rec30.at))}. Formato Estándar.</p>`}
  <div class="tools"><select id="msort" aria-label="Ordenar">${opts({ n: live ? 'Más puntos' : 'Más jugados', w: live ? 'Mejor puesto' : 'Más ganadores', miss: 'Más baratos de completar', val: 'Más baratos' }, msort)}</select></div>
  ${deckBox()}<div class="decks">${(dq.trim() ? (h => l.filter(x => h.has(x.d.id) || h.has(saved(x.d.id)?.id)))(new Set(deckHits(dq).map(d => d.id))) : l).sort(by[msort]).map(({ d, i, s }) => `<div class="deck meta"><button class="mt" data-a="metaopen" data-id="${esc(d.id)}">${pic(d.c)}<span><strong>${i + 1}. ${esc(d.name)}</strong><span class="num">${live ? `${pct1(d.s)} de los puntos</span><span class="num">${d.src[1]}.º de ${d.src[2].toLocaleString('es-CL')} · ${esc(d.src[4])}` : `${pct1(d.n / rec30.n * 100)} lo juega · gana ${pct1(d.w)}`}</span><span class="num">${money(s.val)}</span><span class="num">${s.miss ? `Te faltan ${s.miss} · ${money(s.cost)}` : 'Lo tienes completo'}</span></span></button>${saved(d.id) ? `<button data-a="deck" data-id="${esc(saved(d.id).id)}">Ver en mis mazos</button>` : `<button class="pri" data-a="metaadd" data-id="${esc(d.id)}">Agregar a mis mazos</button>`}</div>`).join('') || '<p class="dim">Ningún mazo coincide. Prueba con otra carta.</p>'}</div>`;
}
const metaName = d => all('deck').some(r => r.name === d.name) ? `${d.name} (${d.id.startsWith('live-') ? 'presencial' : 'en línea'})` : d.name; // el mismo mazo puede venir de los dos lados
const metaRec = d => ({ id: uid(), type: 'deck', name: metaName(d), lines: metaLines(d), from: d.id });
const META = {
  dsub: e => { dsub = e.v; render(); scrollTo(0, 0); },
  msrc: e => { msrc = e.v; ls.set('msrc', msrc); render(); },
  metaadd: e => { const d = metaBy(e.id), r = metaRec(d); if (!saved(d.id)) put(r, `${r.name} está en tus mazos`); },
  metaopen: e => { if (saved(e.id)) return openDeck(saved(e.id).id); const d = metaBy(e.id); cur = { k: 'deck', isNew: true, meta: d, r: metaRec(d), q: { in: '' } }; drawDeck(); },
};

/* ---------- hojas ---------- */
let cur = null; // qué muestra la hoja: {k:'card'|'mov'|'deck'...}
function sheet(html) { const d = $('#sheet'), y = d.scrollTop, was = d.open; $('#body').innerHTML = html; if (!was) d.showModal(); d.scrollTop = was ? y : 0; }
function close() { cur = null; $('#sheet').close(); }
const head = t => `<div class="head"><h1>${esc(t)}</h1><button data-a="close">Cerrar</button></div>`;
const stepper = (a, q, x = '') => `<div class="step"><button data-a="${a}" data-d="-1" ${x} aria-label="Quitar una">−</button><b class="num">${q}</b><button data-a="${a}" data-d="1" ${x} aria-label="Agregar una">+</button></div>`;

function links(c, id, g) {
  const p = prices.cards[id], q = encodeURIComponent(`${c.en} ${code(c)} pokemon ${{ es: 'spanish', en: '', pt: 'portuguese', ja: 'japanese' }[g]}`.trim()), a = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`;
  return [p?.cm && a(`https://www.cardmarket.com/en/Pokemon/Products?idProduct=${+p.cm}&language=${{ en: 1, es: 4, ja: 7, pt: 8 }[g]}`, 'Cardmarket'), (isOwn(id) || (p?.tp && (g === 'en' || g === 'ja'))) && a(`https://www.tcgplayer.com/product/${+(isOwn(id) ? liga[id][0] : p.tp)}`, 'TCGplayer'), a(`https://www.ebay.com/sch/i.html?_nkw=${q}&LH_Sold=1&LH_Complete=1`, 'eBay vendidas')].filter(Boolean).join('');
}
function compare(id, v) {
  const west = isJa(id) ? byId.get(id)?.tw : id, jas = isJa(id) ? [id, ...(jaOf.get(west) || []).filter(x => x !== id)] : jaOf.get(id) || [], rows = [];
  if (west) { const w = byId.get(west), vv = v in vOpts(w) ? v : ''; for (const g of ['es', 'en', 'pt']) { const m = mine(west, vv, g), a = market(west, vv, g === 'en' ? 'usd' : 'eur'), b = a ?? market(west, vv, g === 'en' ? 'eur' : 'usd'); rows.push({ id: west, g, x: m ?? b, t: m != null ? 'Tu precio' : b == null ? 'Sin precio' : (g === 'en') === (a != null) ? 'TCGplayer, EE. UU.' : 'Cardmarket, todos los idiomas', no: !(w.a & LBIT[g]) }); } }
  for (const j of jas.slice(0, 3)) { const jv = v in vOpts(byId.get(j)) ? v : '', m = mine(j, jv, 'ja'), e = market(j, jv, 'eur'); rows.push({ id: j, g: 'ja', x: m ?? e ?? market(j, jv, 'usd'), t: `${m != null ? 'Tu precio' : e != null ? 'Cardmarket, japonesas' : 'TCGplayer'} · ${setCode(byId.get(j))} ${code(byId.get(j))}` }); }
  for (const r of rows) { const t = isLiga(v) && isJa(r.id) ? null : tmOf(r.id, r.g, v); if (t && !(r.g === 'ja' && r.id !== jas[0])) { r.m = t; r.no = false; } }
  if (!jas.length && west && !isLiga(v) && tmOf(west, 'ja')) rows.push({ id: west, g: 'ja', x: null, t: '', m: tmOf(west, 'ja') });
  const cl = rows.filter(r => r.m).length > 1, val = r => cl ? r.m && tmVal(r.m) : r.x, ok = rows.filter(r => val(r) != null && !r.no), min = Math.min(...ok.map(val)), max = Math.max(...ok.map(val));
  const one = r => `<div class="cmp"><button class="t" data-a="card" data-c="${esc(r.id)}" data-g="${r.g}"><b>${LANG[r.g]}</b>${r.m ? `<small>TCGMatch, ${+r.m.n} ${r.m.n === 1 ? 'vendedor' : 'vendedores'}, desde ${money(convert(r.m.low, 'CLP'))}</small>` : ''}${r.no ? '<small>No figura en este idioma</small>' : r.x != null || !r.m ? `<small>${esc(r.t)}${r.m && r.x != null ? ' ' + money(r.x) : ''}</small>` : ''}</button><div><b class="num">${r.no ? '—' : money(r.m ? tmVal(r.m) : r.x)}</b>${!r.no && val(r) === min && max > min ? '<span class="tag win">Más barata</span>' : ''}</div><div class="lk">${r.m ? `<a href="${tmUrl(tmCard(r.id, v))}" target="_blank" rel="noopener">TCGMatch</a>` : ''}${r.no ? '' : links(byId.get(r.id), r.id, r.g)}</div>${val(r) != null && !r.no ? `<div class="bar2"><i style="width:${Math.max(3, val(r) / max * 100)}%"></i></div>` : ''}</div>`;
  return `<div class="side"><h3><span>Comparar por idioma</span></h3>${rows.map(one).join('')}${tmNote(id, v)}
  ${!west ? '<p class="dim">No encontré su versión occidental.</p>' : !jas.length ? '<p class="dim">No encontré su versión japonesa.</p>' : ''}<p class="dim">${cl ? 'La más barata se elige entre precios de TCGMatch. ' : ''}Cardmarket junta español, inglés y portugués en un solo precio.</p></div>`;
}
function tmNote(id, v) {
  if (isLiga(v) && isJa(id)) return ''; if (!isLiga(v)) v = '';
  const w = westOf(id), t = w && tm.cards[tmKey(w, v)]; if (!w) return '<p class="dim">TCGMatch no se puede consultar para esta carta.</p>';
  if (t && !t.none) return `<p class="dim">TCGMatch: revisado el ${new Date(t.at).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}. ${t.all?.n ? '' : 'No hay vendedores ahora. '}${v ? `Precio de la versión ${VAR[v]}.` : 'No separa normal, holo y reverse.'}</p>`;
  if (t) return '<p class="dim">No encontré esta carta en TCGMatch.</p>';
  if (!key) return '<p class="dim">Conecta la app en Ajustes para ver precios de TCGMatch.</p>';
  const used = [...recs.values()].some(r => !r.del && [...(r.lines || []), ...(r.out || []), ...(r.in || []), r.type === 'watch' || r.type === 'wish' ? r : {}].some(l => l.c && westOf(l.c) === w && (isLiga(l.v) ? l.v : '') === v));
  return used ? '<p class="note">Buscando en TCGMatch. Suele tardar entre 1 y 3 minutos.</p>' : `<button data-a="watch" data-c="${esc(w)}" data-v="${v}">Buscar precio en TCGMatch</button>`;
}
function wishBox(id) {
  const w = recs.get('wish:' + id), on = w && !w.del;
  return `<div class="wish"><button data-a="wish" data-c="${esc(id)}" aria-pressed="${!!on}" class="${on ? 'act' : ''}">${on ? '♥ La busco' : '♡ La busco'}</button>${on ? `<label>Pagaría hasta (${esc(conf().cur)})<input id="wmax" type="number" inputmode="decimal" min="0" step="any" value="${w.max ? Math.round(convert(w.max, w.cur) * 100) / 100 : ''}" placeholder="Te aviso a ese precio"></label>` : ''}</div>`;
}
function drawCard() {
  const id = cur.c, c = byId.get(id), p = prices.cards[id], o = stock().get(id)?.st || {}; if (!c) return sheet(head(id) + '<p>Esta carta ya no está en el catálogo.</p>');
  const vs = vOpts(c); if (!(cur.v in vs)) cur.v = '';
  const g = isJa(id) ? 'ja' : cur.g, s = sk({ c: id, v: cur.v, g, k: cur.kd }), ch = !isLiga(cur.v) && p?.tr && p?.a30 ? Math.round((p.tr / p.a30 - 1) * 100) : null, T = isOwn(id) || isLiga(cur.v) ? { mkt: ligaUsd(id, cur.v) } : p?.T?.[cur.v || (p.T.n ? 'n' : p.T.h ? 'h' : 'r')], main = !cur.v, tq = tmOf(id, g, cur.v);
  const fact = (k, x) => x ? `<dt>${k}</dt><dd>${esc(x)}</dd>` : '', langs = Object.keys(LANG).filter(k => k === 'ja' ? isJa(id) || jaOf.has(id) : !isJa(id) || c.tw);
  sheet(`${head(c.es)}
  <div class="seg">${langs.map(k => `<button data-a="clang" data-v="${k}" class="${k === g ? 'on' : ''}">${LANG[k]}</button>`).join('')}</div>
  <div class="big"${tint(id)}><button class="zb" data-a="zoom" aria-label="Ver en 3D">${pic(id, 1, g, cur.v)}<span class="b3">Ver en 3D</span></button><div><h1 class="num" style="font-size:34px;line-height:1.1">${money(price(id, cur.v, g))}</h1><p class="dim">${esc(vs[cur.v])} en ${LANG[g].toLowerCase()}${mine(id, cur.v, g) != null ? ', tu precio' : conf().src === 'auto' && (!cur.v || isLiga(cur.v)) && tq ? ', en TCGMatch' : ', precio internacional'}${ch !== null ? `<br>${ch > 0 ? 'Subió' : ch < 0 ? 'Bajó' : 'Igual,'} ${Math.abs(ch)}% frente a 30 días` : ''}</p>
  <dl>${fact('Número', code(c))}${fact('Expansión', c.set.es)}${fact('Código', setCode(c))}${fact('Rareza', rarOf(c))}${fact('Tipo', TYPE[types[c.ty]])}${fact('Versiones', Object.values(vs).join(', '))}${fact('PS', p?.hp)}${fact('Ilustrador', p?.il)}${fact('Salida', c.set.d && fecha(c.set.d))}${fact('Inglés', c.en !== c.es && c.en)}${fact('Japonés', c.ja || (jaOf.has(id) && byId.get(jaOf.get(id)[0]).ja))}</dl></div></div>
  <div class="side"><h3><span>Mi colección</span><span class="num">${stock().get(id)?.total || 0}</span></h3>
  <div class="two"><label>Versión<select id="cv">${opts(vs, cur.v)}</select></label><label>Estado<select id="ck">${opts(COND, cur.kd)}</select></label></div>
  <div class="row"><div class="t">${esc(stName(id, s))}</div>${stepper('tap', o[s] || 0, `data-c="${esc(id)}" data-st="${esc(s)}"`)}</div>
  ${Object.entries(o).filter(([k]) => k !== s).map(([k, n]) => `<div class="row"><div class="t">${esc(stName(id, k))}</div>${stepper('tap', n, `data-c="${esc(id)}" data-st="${esc(k)}"`)}</div>`).join('')}</div>
  <div class="two"><button class="pri" data-a="mov" data-v="sale" data-c="${esc(id)}">Vender</button><button data-a="mov" data-v="trade" data-c="${esc(id)}">Cambiar</button><button data-a="mov" data-v="buy" data-c="${esc(id)}">Comprar</button></div>
  ${o[s] > 0 ? `<button data-a="offer" data-c="${esc(id)}" data-st="${esc(s)}">${offers().some(x => x.r.id === offId(id, s)) ? 'Quitar de mis ventas' : 'Poner en venta'}</button>` : ''}
  ${gainBox(id, cur.v, g)}${whereBox(id, s)}${wishBox(id)}
  ${compare(id, cur.v)}
  <div class="side"><h3><span>Precios por tienda</span><span class="dim">${esc(vs[cur.v])}</span></h3><table><tr><th></th><th>Mínimo</th><th>Mercado</th><th>Promedio</th></tr>${tq ? `<tr><th>TCGMatch</th>${[tq.low, tq.mkt, tq.mid].map(x => `<td class="num">${money(convert(x || null, 'CLP'))}</td>`).join('')}</tr>` : ''}<tr><th>TCGplayer</th>${[T?.low, T?.mkt, T?.mid].map(x => `<td class="num">${money(convert(x, 'USD'))}</td>`).join('')}</tr><tr><th>Cardmarket</th>${(main ? [p?.low, p?.tr, p?.a30] : [null, p?.eur?.[cur.v], null]).map(x => `<td class="num">${money(convert(x, 'EUR'))}</td>`).join('')}</tr></table>${tq?.sn ? `<p class="dim" style="margin-bottom:10px">${+tq.sn} ${tq.sn === 1 ? 'venta' : 'ventas'} en TCGMatch en ${LANG[g].toLowerCase()}, precio típico <b class="num">${money(convert(tq.sm, 'CLP'))}</b></p>` : ''}
  <div class="two"><label>Mi precio (${esc(conf().cur)})<input id="mp" type="number" inputmode="decimal" min="0" step="any" value="${mine(id, cur.v, g) ?? ''}" placeholder="El que ves en Chile"></label><button data-a="savemp" style="align-self:end">Guardar mi precio</button></div></div>
  ${all('deck').length && !isJa(id) ? `<div class="chips">${all('deck').map(d => `<button data-a="todeck" data-id="${esc(d.id)}" data-c="${esc(id)}">+ ${esc(d.name)}</button>`).join('')}</div>` : ''}`);
}
async function openCard(id, st, g) {
  const s = st ? st.split('|') : modeFor(id).split('|'), was = cur?.k === 'card';
  cur = { k: 'card', c: id, v: s[0], g: g && g !== 'ja' ? g : (s[1] !== 'ja' && s[1]) || 'es', kd: s[2] || '', zoom: false };
  drawCard(); if (was) $('#sheet').scrollTop = 0;
  const me = cur, west = isJa(id) ? byId.get(id)?.tw : id, more = [id, west, ...(jaOf.get(west) || []).slice(0, 3)].filter(Boolean);
  await Promise.all([...new Set(more)].map(x => fetchPrice(x).catch(() => {})));
  if (cur === me && !/^(mp|wmax)$/.test(document.activeElement?.id)) drawCard();
}
function openMov(r) { cur = { k: 'mov', r: { cash: null, note: '', date: today(), cur: conf().cur, in: [], out: [], ...structuredClone(r) }, q: { in: '', out: '' } }; if (cur.r.cash != null) cur.auto = false; else cur.auto = true; drawMov(); }
function drawMov() {
  const { r } = cur, sale = r.kind === 'sale', side = (s, t) => `<div class="side"><h3><span>${t}</span><span class="num">${money(value(r[s]))}</span></h3>
    ${r[s].map((l, i) => `<div class="row">${pic(l.c)}<div class="t">${esc(nameOf(l.c))}<small class="num">${esc(stName(l.c, sk(l)))} · ${money(lp(l))}</small></div>${stepper('line', l.q, `data-s="${s}" data-i="${i}"`)}</div>${s === 'in' ? `<div class="ls">${isJa(l.c) ? '' : `<select data-ls="g" data-i="${i}" aria-label="Idioma">${opts({ ...(l.g ? {} : { '': 'Idioma' }), es: 'Español', en: 'Inglés', pt: 'Portugués' }, l.g || '')}</select>`}<select data-ls="v" data-i="${i}" aria-label="Versión">${opts(vOpts(byId.get(l.c)), l.v || '')}</select><select data-ls="k" data-i="${i}" aria-label="Estado">${opts(COND, l.k || '')}</select></div>` : ''}`).join('')}
    <input data-pick="${s}" value="${esc(cur.q[s])}" placeholder="${s === 'out' ? 'Buscar en mis cartas' : 'Buscar carta'}" aria-label="Buscar carta" autocomplete="off"><button data-a="scan" data-s="${s}" style="width:100%;margin-top:8px">Escanear con la cámara</button>${s === 'in' ? langSeg() : ''}<div id="pick-${s}">${picks(s)}</div></div>`;
  if (cur.auto && r.kind !== 'trade') r.cash = Math.round(value(sale ? r.out : r.in) * (r.cur === 'CLP' ? 1 : 100)) / (r.cur === 'CLP' ? 1 : 100) * (sale ? 1 : -1);
  if (cur.auto && r.kind === 'trade') r.cash = 0;
  const plus = cur.sign ?? ((r.cash || 0) >= 0 ? 1 : -1);
  sheet(`${head(r.kind === 'add' ? 'Ajuste de stock' : KIND[r.kind])}
  ${r.kind === 'add' ? '' : `<div class="seg">${['sale', 'trade', 'buy'].map(k => `<button data-a="kind" data-v="${k}" class="${k === r.kind ? 'on' : ''}">${KIND[k]}</button>`).join('')}</div>`}
  ${r.kind !== 'buy' ? side('out', sale ? 'Vendo' : 'Entrego') : ''}${r.kind !== 'sale' ? side('in', r.kind === 'buy' ? 'Compro' : 'Recibo') : ''}
  ${r.kind === 'trade' ? `<p>Diferencia a precio de mercado: <b class="num">${money(value(r.in) - value(r.out) + (convert(r.cash || 0, r.cur) || 0))}</b></p>` : ''}
  ${r.kind === 'add' ? '' : `<div class="two">${r.kind === 'trade' ? `<label>Dinero<select id="sign"><option value="1">Recibí</option><option value="-1"${plus < 0 ? ' selected' : ''}>Pagué</option></select></label>` : ''}<label>${sale ? 'Cobré' : r.kind === 'buy' ? 'Pagué' : 'Monto'} (${esc(r.cur)})<input id="cash" type="number" inputmode="decimal" min="0" step="any" value="${Math.abs(r.cash || 0)}"></label></div>`}
  <div class="two"><label>Fecha<input id="date" type="date" value="${esc(r.date)}"></label><label>Nota<input id="note" value="${esc(r.note)}" placeholder="Opcional"></label></div>
  <button class="pri" data-a="savemov">Guardar</button>${recs.has(r.id) ? '<button class="loss" data-a="del">Eliminar y devolver el stock</button>' : ''}`);
}
function resultRow(c, a, x = '', g = M.g) { const n = stock().get(c.id)?.total; return `<div class="row">${pic(c.id, 0, g)}<button class="t" data-a="${a}" data-c="${esc(c.id)}" ${x}>${esc(c.es)}<small>${esc(setLine(c.id))} · ${esc(setCode(c))}${rarOf(c) ? ' · ' + esc(rarOf(c)) : ''}${n ? ` · tienes ${n}` : ''}</small></button>`; }
function picks(s) {
  const q = cur.q[s]; if (!q) return '';
  if (s === 'out') {
    const st = stock(cur.r.id), rows = [];
    for (const c of find(q, { own: !recs.has(cur.r.id) }, 12)) for (const [k, n] of Object.entries(st.get(c.id)?.st || {})) if (n > 0) rows.push(resultRow(c, 'pick', `data-s="out" data-st="${esc(k)}"`, k.split('|')[1]) + `<span class="dim">${esc(stName(c.id, k))}<br>${n} disponibles${all('binder').length ? '<br>' + esc(whereTxt(c.id, k)) : ''}</span></div>`);
    return rows.join('') || '<p class="dim">No tienes cartas que coincidan.</p>';
  }
  return smart(q, { ja: cur.k === 'deck' ? false : M.g === 'ja' }).l.slice(0, 12).map(c => resultRow(c, 'pick', `data-s="in" data-st="${esc(modeFor(c.id))}"`) + `<b class="num">${prices.cards[c.id] ? money(price(c.id, '')) : ''}</b></div>`).join('') || '<p class="dim">Sin resultados.</p>';
}
function addLine(list, c, s, d, max = Infinity) { const l = list.find(x => x.c === c && sk(x) === s); if (l) l.q = Math.min(max, l.q + d); else if (d > 0 && max > 0) list.push({ c, ...unsk(s), q: 1 }); }
function addDeck(list, c) { const l = list.find(x => x.c === c); if (l) l.q++; else list.push({ c, q: 1 }); }

function openDeck(id) { cur = { k: 'deck', r: structuredClone(recs.get(id)) || { id: uid(), type: 'deck', name: '', lines: [] }, isNew: !recs.has(id), q: { in: '' } }; drawDeck(); }
/* ---------- mazos: búsqueda, avisos y sugerencias ---------- */
let dq = '', dview = ls.get('dview') || 'list', dsug = null;
const deckBox = () => `<input id="dq" type="search" value="${esc(dq)}" placeholder="Buscar mazo o carta que lleve" aria-label="Buscar mazos" autocomplete="off" style="margin-bottom:12px">`;
const kindOf = c => { const t = types[byId.get(c)?.ty]; return t === 'Trainer' || t === 'Energy' ? t : 'Pokemon'; }, basicE = c => /^(Basic )?(Grass|Fire|Water|Lightning|Psychic|Fighting|Darkness|Metal|Fairy) Energy$/.test(byId.get(c)?.en || '');
function fan(lines) { const seen = new Set(), l = (lines || []).filter(x => x.c && byId.has(x.c) && kindOf(x.c) === 'Pokemon' && !seen.has(x.c) && seen.add(x.c)).sort((a, b) => / ex$|VSTAR|VMAX/i.test(byId.get(b.c).en) - / ex$|VSTAR|VMAX/i.test(byId.get(a.c).en) || b.q - a.q).slice(0, 3); return l.length ? `<span class="fan" aria-hidden="true">${l.map(x => pic(x.c)).join('')}</span>` : ''; }
function deckLines(r, s) {
  const row = ({ l, i }) => { const left = s.need.get(l.c); return dview === 'pics' && l.c ? `<div class="dkp${left ? ' no' : ''}"><button class="dkc" data-a="deckcard" data-c="${esc(l.c)}" aria-label="Ver ${esc(nameOf(l.c))}">${pic(l.c)}<span class="q num">${l.q}</span></button>${stepper('line', l.q, `data-s="lines" data-i="${i}"`)}</div>` : `<div class="row">${l.c ? pic(l.c) : ''}<div class="t">${esc(l.c ? nameOf(l.c) : l.n)}<small class="${left ? 'loss' : ''}">${l.c ? (left ? `Faltan ${left} · ${money(price(l.c, ''))} c/u` : 'La tienes') : 'No está en el catálogo'}</small></div>${stepper('line', l.q, `data-s="lines" data-i="${i}"`)}</div>`; };
  if (!r.lines.length) return ''; const L = r.lines.map((l, i) => ({ l, i })), G = [['Pokemon', 'Pokémon'], ['Trainer', 'Entrenadores'], ['Energy', 'Energías'], ['', 'Sin reconocer']];
  return `<div class="seg" style="margin-top:10px">${[['list', 'Lista'], ['pics', 'Con fotos']].map(([k, t]) => `<button data-a="dview" data-v="${k}" class="${dview === k ? 'on' : ''}" aria-pressed="${dview === k}">${t}</button>`).join('')}</div>${G.map(([k, t]) => { const x = L.filter(({ l }) => (l.c && byId.has(l.c) ? kindOf(l.c) : '') === k); return x.length ? `<h4>${t} <span class="num">${x.reduce((n, { l }) => n + l.q, 0)}</span></h4><div class="${dview === 'pics' ? 'dkg' : ''}">${x.map(row).join('')}</div>` : ''; }).join('')}`;
}
function byName(lines) { const m = new Map(); for (const l of lines) if (l.c) { const k = same(l.c); m.set(k, (m.get(k) || 0) + l.q); } return m; }
function deckWarn(r, n) { // reglas básicas de armado
  const m = byName(r.lines), w = [], seen = new Set(); if (n > 60) w.push(`${n === 61 ? 'Sobra' : 'Sobran'} ${n - 60} ${n === 61 ? 'carta' : 'cartas'}: el máximo es 60.`);
  for (const l of r.lines) if (l.c && !seen.has(same(l.c))) { seen.add(same(l.c)); if (m.get(same(l.c)) > 4 && !basicE(l.c)) w.push(`Llevas ${m.get(same(l.c))} de ${nameOf(l.c)}: el máximo es 4.`); }
  const ace = r.lines.filter(l => l.c && rars[byId.get(l.c)?.ra] === 'ACE SPEC Rare').reduce((s, l) => s + l.q, 0); if (ace > 1) w.push(`Llevas ${ace} AS TÁCTICO: solo se permite 1.`);
  return w.length ? `<div class="note warn"><span>${w.map(esc).join('<br>')}</span></div>` : '';
}
function alike(r) { // mazos recomendados que comparten más cartas con este
  const m = byName(r.lines.filter(l => l.c && !basicE(l.c))), tot = [...m.values()].reduce((a, b) => a + b, 0); if (!tot) return [];
  return metaAll().map(d => { const o = byName(metaLines(d)); let k = 0, p = 0; for (const [n, q] of m) { const x = Math.min(q, o.get(n) || 0); k += x; } for (const l of r.lines) if (l.c && kindOf(l.c) === 'Pokemon' && o.has(same(l.c))) p += Math.min(l.q, o.get(same(l.c))); return { d, o, k: (k + p * 2) / (tot + 8), n: p }; }).filter(x => x.n > 0).sort((a, b) => b.k - a.k).slice(0, 6);
}
function deckHelp(r, s) {
  if (s.n >= 60 || !r.lines.length || cur.meta) return ''; const A = alike(r); if (!A.length) return ''; const have = byName(r.lines), sc = new Map(), own = owned();
  for (const { d, k } of A) for (const l of metaLines(d)) if (byId.has(l.c)) { const n = same(l.c), o = sc.get(n) || sc.set(n, { c: l.c, v: 0, q: 0, w: 0 }).get(n); o.v += k; o.q += k * l.q; o.w += k; }
  const l = [...sc].filter(([n, o]) => (have.get(n) || 0) < Math.round(o.q / o.w)).sort((a, b) => !!have.get(a[0]) - !!have.get(b[0]) || b[1].v * b[1].q / b[1].w - a[1].v * a[1].q / a[1].w).slice(0, 10);
  if (!l.length) return ''; const b = A[0].d; dsug = b.id;
  return `<div class="side"><h3><span>Te pueden servir</span></h3><p class="dim">Las que más usan los mazos de torneo parecidos al tuyo.</p><div class="sgs">${l.map(([n, o]) => `<button data-a="dadd" data-c="${esc(o.c)}" aria-label="Agregar ${esc(nameOf(o.c))}">${pic(o.c)}<span>${esc(nameOf(o.c))}</span><small>${own.get(n) ? `Tienes ${own.get(n)}` : 'No la tienes'}</small></button>`).join('')}</div><button data-a="dfill">Completar a 60 como ${esc(b.name)}</button></div>`;
}
const DECKS = {
  dview: e => { pull(); dview = e.v; ls.set('dview', dview); drawDeck(); }, dadd: e => { pull(); addDeck(cur.r.lines, e.c); drawDeck(); }, deckcard: e => { const l = cur.r.lines.filter(x => x.c), i = l.findIndex(x => x.c === e.c); open3(l.map(x => ({ c: x.c, v: '', g: M.g === 'ja' ? 'es' : M.g })), i); },
  dfill: () => { // agrega lo que falta, en el orden e importancia del mazo parecido
    pull(); const d = metaBy(dsug), me = cur, old = structuredClone(cur.r.lines), have = byName(cur.r.lines); let left = 60 - cur.r.lines.reduce((s, l) => s + l.q, 0), n0 = left; if (!d) return;
    for (const l of metaLines(d)) { const k = same(l.c), n = Math.min(left, Math.max(0, l.q - (have.get(k) || 0))); if (n <= 0) continue; const x = cur.r.lines.find(y => y.c && same(y.c) === k); if (x) x.q += n; else cur.r.lines.push({ c: l.c, q: n }); left -= n; }
    drawDeck(); toast(`${n0 - left} cartas agregadas`, () => { if (cur === me) { me.r.lines = old; drawDeck(); } });
  },
};
function drawDeck() {
  const { r, meta: md } = cur, s = deckStat(r);
  sheet(`${head(md ? md.name : cur.isNew ? 'Nuevo mazo' : r.name)}${md ? `<p class="dim">Lista que quedó en el lugar ${md.src[1]} de ${md.src[2]} ${md.src[4] ? `en ${esc(md.src[4])}, ` : ''}el ${esc(fecha(md.src[3]))}. <a href="${md.src[4] ? `https://limitlesstcg.com/tournaments/${encodeURIComponent(md.src[0])}` : `https://play.limitlesstcg.com/tournament/${encodeURIComponent(md.src[0])}/standings`}" target="_blank" rel="noopener">Ver torneo</a></p><button class="pri" data-a="savedeck">Agregar a mis mazos</button>` : ''}<label>Nombre<input id="dname" value="${esc(r.name)}" placeholder="Ej.: Charizard ex" autocomplete="off"></label>
  <details${cur.isNew && !md ? ' open' : ''}><summary>Pegar lista de Pokémon TCG Live</summary><textarea id="dlist" rows="6" aria-label="Lista" placeholder="4 Charmander OBF 26&#10;3 Charizard ex OBF 125"></textarea><button data-a="dimport">Usar esta lista</button></details>
  ${r.lines.length ? `<p><b>${s.n}/60 cartas</b> · ${money(s.val)}${s.miss ? ` · te faltan ${s.miss} (${money(s.cost)})` : ''}<br><span class="dim">Cuenta como tuya cualquier edición con el mismo nombre.</span></p><div class="bar2 dk60"><i style="width:${Math.min(100, s.n / 60 * 100)}%"></i></div>${deckWarn(r, s.n)}` : ''}
  <div class="side"><input data-pick="in" value="${esc(cur.q.in)}" placeholder="Agregar carta: nombre, tipo o número" aria-label="Agregar carta" autocomplete="off"><div id="pick-in">${picks('in')}</div>
${deckLines(r, s)}</div>${deckHelp(r, s)}
  ${s.n >= 7 ? `<div class="two"><button data-a="hand">Probar mano</button><button data-a="copydeck">Copiar lista</button><button data-a="show3" data-v="deck">Ver en 3D</button>${s.miss ? '<button data-a="wishdeck">Anotar lo que falta en Busco</button>' : ''}</div>` : ''}<button class="pri" data-a="savedeck">${md ? 'Agregar a mis mazos' : 'Guardar mazo'}</button>${cur.isNew ? '' : '<button class="loss" data-a="del">Eliminar mazo</button>'}`);
}
function drawHand() { // reparte como en una partida: 7 cartas, 6 de premio y el resto en el mazo
  const h = cur.h, N = h.all.length, odds = q => { let p = 1; for (let i = 0; i < 7; i++) p *= Math.max(0, N - q - i) / (N - i); return Math.round((1 - p) * 100); };
  sheet(`${head('Probar mano')}<p>${h.n > 7 ? `Mano de 7 y ${h.n - 7} ${h.n === 8 ? 'robada' : 'robadas'}.` : 'Tu mano inicial.'} <span class="dim">Quedan ${Math.max(0, N - 6 - h.n)} en el mazo y 6 de premio.</span></p>
  <div class="hand">${h.all.slice(0, h.n).map((l, i) => `<div style="--i:${h.anim ? i : 0}" class="${h.anim || i === h.n - 1 ? 'in' : ''}">${l.c ? pic(l.c) : `<div class="pic"><div class="ph">${esc(l.n)}</div></div>`}</div>`).join('')}</div>
  <div class="two"><button class="pri" data-a="deal">Otra mano</button><button data-a="draw"${h.n >= N - 6 ? ' disabled' : ''}>Robar una</button><button data-a="backdeck">Volver al mazo</button></div>
  <div class="side"><h3><span>Chance de verla en las 7 primeras</span></h3>${[...cur.r.lines].sort((a, b) => b.q - a.q).map(l => `<div class="odd"><span>${l.q} ${esc(l.c ? nameOf(l.c) : l.n)}</span><b class="num">${odds(l.q)}%</b><span class="bar2"><i style="width:${odds(l.q)}%"></i></span></div>`).join('')}</div>`);
}
function deal() { const a = cur.r.lines.flatMap(l => Array(l.q).fill(l)); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } cur.h = { all: a, n: 7, anim: true }; drawHand(); cur.h.anim = false; }
/* "4 Charizard ex OBF 125", "4 Charizard ex 125/197" o "4 Charizard ex" */
const ENERGY = { g: 'grass', r: 'fire', w: 'water', l: 'lightning', p: 'psychic', f: 'fighting', d: 'darkness', m: 'metal' };
function parseList(txt) {
  const ok = [], bad = [];
  for (let raw of txt.split('\n')) {
    raw = raw.replace(/^[*\s•-]+/, '').trim();
    const m = raw.match(/^(\d+)\s*x?\s+(.+)$/i); if (!m) continue;
    const q = Math.min(999, +m[1]); let rest = m[2].replace(/\s+PH$/i, '').replace(/\{(\w)\}/g, (_, x) => ENERGY[x.toLowerCase()] || x), c = null;
    if (!q) continue;
    const code = rest.match(/^(.*?)\s+([\w.-]+)\s+(\w+)$/);
    if (code) c = bySet.get(code[2].toLowerCase() + ' ' + norm(code[3]).replace(/^0+(?=.)/, ''));
    if (!c) c = exact(rest) || (code && exact(code[1])) || (/\d+\/\d+/.test(rest) ? (find(rest, { ja: false }, 1)[0] || find(rest, { ja: true }, 1)[0]) : null);
    if (c) { const o = ok.find(l => l.c === c.id); if (o) o.q += q; else ok.push({ c: c.id, q }); } else { ok.push({ n: rest, q }); bad.push(rest); }
  }
  return { ok, bad };
}
function exact(n) { const k = norm(n).replace(/^basic /, ''); let r = null; for (const c of cards) { if (c.set.ja) continue; const a = norm(c.en).replace(/^basic /, ''); if ((a === k || norm(c.es) === k) && (!r || c.s >= r.s)) r = c; } return r; }

async function openSettings() {
  cur = { k: 'set' }; const c = conf(), pend = [...recs.values()].filter(r => r.dirty).length;
  sheet(`${head('Ajustes')}<div id="pair"></div>
  <div class="two"><label>Moneda<select id="cur">${['CLP', 'USD', 'EUR'].map(x => `<option${x === c.cur ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
  <label class="full">Precio de referencia<select id="src">${opts({ auto: 'TCGMatch (recomendado)', usd: 'TCGplayer (EE. UU.)', eur: 'Cardmarket (Europa)' }, c.src)}</select></label></div>
  <p class="dim">TCGMatch son precios de Chile, por idioma, y se revisan una vez al día. Si no hay, se usa TCGplayer para inglés y Cardmarket para español, portugués y japonés, convertidos a tu moneda.</p>
  <div class="two"><button data-a="paste">Pegar lista de cartas</button><button data-a="csv">Exportar a Excel (CSV)</button><button data-a="json">Descargar respaldo</button></div>
  <p class="dim">${!key ? 'Este equipo no está conectado.' : problem ? esc(problem) : online === false ? 'Sin conexión.' : pend ? pend + ' cambios por enviar.' : 'Todo sincronizado.'}</p>${key ? '<button data-a="connect">Cambiar la clave</button><button class="loss" data-a="forget">Desconectar este equipo</button>' : ''}`);
  if (key) drawPair(); else $('#pair').innerHTML = '<button class="pri" style="width:100%" data-a="connect">Conectar tus equipos</button>';
}
function drawPair() { // el QR lleva la clave en el #, que nunca se envía al servidor
  const q = qrcode(0, 'M'); q.addData(location.origin + location.pathname + '#k=' + key); q.make();
  $('#pair').innerHTML = `<div style="display:grid;gap:10px"><h2 style="margin:0">Abrir en otro equipo</h2><p>Escanea este código con el celular. Después usa Compartir y Agregar a inicio. No lo compartas: da acceso a tu colección.</p><div id="qr">${q.createSvgTag({ scalable: true, margin: 0 })}</div></div>`;
}
function download(name, type, txt) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

/* ---------- escáner ---------- */
const scan = { into: ls.get('sinto') || '', old: ls.get('sold') === '1', on: false, auto: ls.get('scanauto') === '1', multi: ls.get('smulti') === '1' };
const scanLang = id => { // lleva el resultado al idioma elegido
  if (M.g === 'ja') return isJa(id) ? id : jaOf.get(id)?.[0] || id;
  return isJa(id) ? byId.get(id)?.tw || id : id;
};
async function openScan(to) {
  Object.assign(scan, { on: true, to, done: null, last: '', streak: 0, miss: 0, busy: false, ready: false, hold: '', list: [], ask: false, tilt: null, unk: false, vs: {}, added: null });
  const d = $('#scan'); if (!d.open) d.showModal();
  many.st = 'live'; many.l = []; many.n++; $('#shot').hidden = true; scanBar();
  $('#sout').innerHTML = ''; say('Preparando el escáner. La primera vez descarga unos 4 MB.');
  if (!scan.w) {
    scan.w = new Worker('escaner.js?v=24');
    scan.w.onmessage = e => { scan.busy = false; if (e.data.error) { if (many.st === 'work') { many.st = 'live'; drawMany(); } say('No se pudo cargar el reconocedor. Revisa tu conexión y vuelve a abrir el escáner.'); } else if (e.data.ready) { scan.ready = true; if (scan.multi) drawMany(); else if (!scan.photo) say('Pon la carta dentro del marco.'); } else if (e.data.many) onMany(e.data); else if (scan.on && !scan.multi) e.data.top ? onScan(e.data.top, e.data.seal, e.data.staff, e.data.pre, e.data.first) : onShine(e.data); };
    scan.named = false; scan.w.onerror = () => { scan.busy = false; scan.w = null; if (many.st === 'work') many.st = 'live'; say('No se pudo iniciar el reconocedor en este equipo.'); };
  }
  scan.w.postMessage(null);
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: scan.multi ? 1920 : 1280 }, height: { ideal: scan.multi ? 1080 : 720 } } });
    if (!scan.on) return st.getTracks().forEach(t => t.stop());
    scan.st = st; scan.photo = false; const v = $('#cam'); v.srcObject = st; await v.play().catch(() => {});
    const tr = st.getVideoTracks()[0]; $('#torch').hidden = !tr.getCapabilities?.().torch;
    tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
    clearInterval(scan.t); scan.t = setInterval(frame, 100); if (scan.multi && scan.ready) drawMany();
  } catch (e) {
    scan.photo = true; $('#sfoto').classList.add('pri');
    say(e.name === 'NotAllowedError' ? 'No diste permiso para la cámara. Actívalo en los ajustes del navegador o usa el botón Tomar foto.' : 'No encontré una cámara. Usa el botón Tomar foto.');
  }
}
/* ---------- varias cartas en una toma ---------- */
const many = { st: 'live', l: [], n: 0 }; // live: mirando; work: reconociendo; list: para confirmar
function shoot(src) { // congela la imagen y la manda al reconocedor
  const W0 = src.videoWidth || src.width, H0 = src.videoHeight || src.height; if (!W0) return say('La cámara todavía no está lista.'); if (!scan.w || !scan.ready) return say('Espera un momento, el reconocedor se está cargando.');
  const k = Math.min(1, 1600 / Math.max(W0, H0)), c = many.src = document.createElement('canvas'); c.width = Math.round(W0 * k); c.height = Math.round(H0 * k); const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
  many.st = 'work'; many.l = []; many.n++; const msg = { px: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height, n: many.n }; if (!scan.named) { msg.names = Object.fromEntries(cards.map(c => [c.id, enOf(c.id)])); scan.named = true; }
  scan.w.postMessage(msg, [msg.px.buffer]); navigator.vibrate?.(30); drawMany();
}
function onMany(d) {
  if (!scan.on || !scan.multi || d.n !== many.n || many.st !== 'work') return;
  if (!d.done) { many.l = d.many.map(x => ({ q: x.q, on: true })); paintMany(); return say(`Reconociendo: ${many.l.length} ${many.l.length === 1 ? 'carta' : 'cartas'} hasta ahora.`); }
  many.st = 'list'; many.l = d.many.map(m => {
    const l = ranked(m.top), a = l[0]; if (!a || (!m.sure && a.s < .5)) return { q: m.q, on: false, ids: [] }; let ids = m.sure ? [...l.filter(x => enOf(x.id) === enOf(a.id) && a.s - x.s < .12)].map(x => x.id).slice(0, 8) : l.slice(0, 8).map(x => x.id);
    const st = (staffs[m.staff] || []).filter(x => byId.has(x)); if (st.length) ids = [...new Set([...st, ...ids])]; const id = ids[0], o = { q: m.q, on: m.sure, ids, id, ask: !m.sure || l.some(x => x.id !== a.id && ids.includes(x.id) && isJa(x.id) === isJa(a.id) && a.s - x.s < .04) }, ver = verOf(id);
    o.v = m.pre === id && 'p' in vOpts(byId.get(id)) ? 'p' : m.first && 'f' in vOpts(byId.get(id)) ? 'f' : m.seal && m.seal in ver ? ver[m.seal] : modeFor(id).split('|')[0]; return o;
  });
  navigator.vibrate?.([30, 40, 30]); drawMany(); for (const x of many.l) if (x.id) fetchPrice(x.id).then(() => { if (many.st === 'list' && !$('#sout').contains(document.activeElement)) drawMany(); }).catch(() => {});
}
const manyS = x => [x.v, ...modeFor(x.id).split('|').slice(1)].join('|'), manyOn = () => many.l.filter(x => x.on && x.id);
function paintMany() { // recuadros con número sobre la foto congelada
  const e = $('#shot'), c = many.src; e.hidden = many.st === 'live'; if (e.hidden || !c) return; e.width = c.width; e.height = c.height; const x = e.getContext('2d'); x.drawImage(c, 0, 0); const u = Math.max(c.width, c.height) / 1000; x.lineJoin = 'round'; x.textAlign = 'center'; x.textBaseline = 'middle';
  many.l.forEach((m, i) => { const col = m.on ? '#ffcb05' : '#ffffffb0'; x.strokeStyle = '#141b33'; x.lineWidth = 9 * u; x.beginPath(); m.q.forEach(([a, b], j) => j ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.stroke(); x.strokeStyle = col; x.lineWidth = 5 * u; x.stroke(); if (many.st !== 'list') return;
    const X = m.q.reduce((s, p) => s + p[0], 0) / 4, Y = m.q.reduce((s, p) => s + p[1], 0) / 4; x.fillStyle = col; x.beginPath(); x.arc(X, Y, 24 * u, 0, 7); x.fill(); x.fillStyle = '#141b33'; x.font = `800 ${28 * u}px system-ui,sans-serif`; x.fillText(i + 1, X, Y + u); });
}
function drawMany() {
  $('#scan').classList.toggle('many', scan.multi); if (!scan.multi) { $('#shot').hidden = true; return; } paintMany(); const o = $('#sout'), y = $('.panel').scrollTop;
  if (many.st === 'live') { say(scan.photo ? 'Toma o elige una foto con todas las cartas a la vista.' : 'Pon las cartas sobre la mesa o abre tu carpeta. Que se vean completas y sin taparse.'); o.innerHTML = scan.photo ? '' : '<button class="pri mgo" data-a="mshot">Detectar cartas</button>'; return; }
  if (many.st === 'work') { say('Reconociendo las cartas. Puede tardar unos segundos.'); o.innerHTML = '<div class="mwait" aria-hidden="true"><i></i></div><button data-a="magain">Cancelar</button>'; return; }
  const l = manyOn(), t = l.reduce((s, m) => s + (price(m.id, m.v, manyS(m).split('|')[1]) || 0), 0), dud = many.l.filter(m => !m.on).length;
  if (!many.l.length) { say('No encontré cartas en esa toma. Acércate un poco, evita reflejos y que no se tapen entre ellas.'); o.innerHTML = '<button class="pri mgo" data-a="magain">Probar de nuevo</button>'; return; }
  say(`Encontré ${many.l.length} ${many.l.length === 1 ? 'carta' : 'cartas'}.${dud ? ` Revisa ${dud === 1 ? 'la que está' : 'las ' + dud + ' que están'} sin marcar.` : ''} Si alguna es holo o reverse, cámbialo en la lista.`);
  o.innerHTML = `<div class="mdo"><button class="pri" data-a="madd"${l.length ? '' : ' disabled'}>${scan.to ? 'Usar' : scan.into && scan.old ? 'Guardar' : 'Agregar'} ${l.length} ${l.length === 1 ? 'carta' : 'cartas'}${t ? ' · ' + money(t) : ''}</button><button data-a="magain">Otra toma</button></div>${many.l.map((m, i) => {
    if (!m.id) return `<div class="mrow off"><b class="mn num">${i + 1}</b><span class="pic"></span><div class="mt2"><strong>No la reconocí</strong><span class="dim">Escanéala sola, más de cerca.</span></div></div>`;
    const c = byId.get(m.id), vs = vOpts(c), [v, g] = manyS(m).split('|');
    return `<div class="mrow${m.on ? '' : ' off'}"><label class="mck"><input type="checkbox" data-many="on" data-i="${i}"${m.on ? ' checked' : ''} aria-label="Incluir ${esc(c.es)}"><b class="mn num">${i + 1}</b></label>${pic(m.id, 0, g, v)}<div class="mt2"><strong>${esc(c.es)}</strong><span>${esc(code(c))} · ${esc(c.set.es)}${prices.cards[m.id] ? ` · <b class="num">${money(price(m.id, v, g))}</b>` : ''}</span>${m.ask ? `<span class="loss">${m.on ? 'Revisa la expansión' : 'No estoy seguro, elige cuál es'}</span>` : ''}${m.ids.length > 1 || Object.keys(vs).length > 1 ? `<div class="msel">${m.ids.length > 1 ? `<select data-many="id" data-i="${i}" aria-label="Qué carta es">${opts(Object.fromEntries(m.ids.map(x => { const k = byId.get(x); return [x, `${k.es} · ${setCode(k)} ${code(k)}`]; })), m.id)}</select>` : ''}${Object.keys(vs).length > 1 ? `<select data-many="v" data-i="${i}" aria-label="Versión">${opts(vs, m.v)}</select>` : ''}</div>` : ''}</div></div>`; }).join('')}`; $('.panel').scrollTop = y;
}
function manySet(e) { // cambios en la lista
  const m = many.l[+e.dataset.i], k = e.dataset.many; if (!m) return; if (k === 'on') m.on = e.checked; else if (k === 'v') m.v = e.value; else { m.id = e.value; m.on = true; m.ask = false; m.v = modeFor(m.id).split('|')[0]; fetchPrice(m.id).then(() => { if (many.st === 'list') drawMany(); }).catch(() => {}); } drawMany();
  $(`#sout [data-many="${k}"][data-i="${e.dataset.i}"]`)?.focus({ preventScroll: true });
}
function addMany() {
  const l = manyOn(), n0 = l.length; if (!n0) return; let n = 0, miss = [];
  if (scan.to && cur?.k === 'mov') {
    for (const m of l) { let s = manyS(m); if (scan.to === 'out') { const [k, st] = scanOut(m.id, s), had = k && cur.r.out.find(x => x.c === m.id && sk(x) === k)?.q || 0; if (!k || had >= st[k]) { miss.push(nameOf(m.id)); continue; } addLine(cur.r.out, m.id, k, 1, st[k]); } else addLine(cur.r.in, m.id, s, 1); n++; }
    toast(`${n} ${n === 1 ? 'carta lista' : 'cartas listas'} en la operación${miss.length ? `. No tienes: ${miss.join(', ')}` : ''}`);
  } else if (scan.into && scan.old) {
    const slots = []; for (const m of l) { const s = manyS(m), L = loose().filter(x => x.c === m.id), x = L.find(x => x.s === s) || L.find(x => x.s.split('|')[0] === m.v) || L[0]; if (!x) { miss.push(nameOf(m.id)); continue; } const k = placeScan(m.id, x.s); if (k) { slots.push(k); n++; } }
    if (n || miss.length) toast(`${n} ${n === 1 ? 'guardada' : 'guardadas'} en la carpeta${miss.length ? `. No están en challa: ${miss.join(', ')}` : ''}`, n ? () => putAll(slots.map(k => ({ ...recs.get(k), del: 1 }))) : undefined);
  } else {
    const r = { id: uid(), type: 'mov', kind: 'add', date: today(), in: [], out: [] }, slots = []; for (const m of l) { addLine(r.in, m.id, manyS(m), 1); n++; } lastTap = null; put(r);
    if (scan.into) for (const m of l) { const k = placeScan(m.id, manyS(m)); if (!k) break; slots.push(k); }
    toast(`${n} ${n === 1 ? 'carta agregada' : 'cartas agregadas'}${slots.length ? ` y ${slots.length} en la carpeta` : ''}`, () => putAll([...slots.map(k => ({ ...recs.get(k), del: 1 })), { ...recs.get(r.id), del: 1 }]));
  }
  many.st = 'live'; many.l = []; drawMany(); say(`${n === n0 ? 'Listo' : `${n} de ${n0} listas`}. Pon las siguientes y detecta otra vez.`);
}
const MANY = {
  smulti: e => { scan.multi = !!e.v; ls.set('smulti', e.v); Object.assign(scan, { hold: '', last: '', list: [], tilt: null, done: null, streak: 0, miss: 0 }); many.st = 'live'; many.l = []; many.n++; $('#sout').innerHTML = ''; scanBar(); drawMany(); if (!scan.multi) say(scan.photo ? 'Usa el botón Tomar foto.' : 'Pon la carta dentro del marco.'); scan.st?.getVideoTracks()[0]?.applyConstraints({ width: { ideal: scan.multi ? 1920 : 1280 }, height: { ideal: scan.multi ? 1080 : 720 } }).catch(() => {}); },
  mshot: () => shoot($('#cam')), magain: () => { many.n++; many.st = 'live'; many.l = []; drawMany(); }, madd: addMany,
};
function scanBar() {
  const f = $('#sfile'); if (scan.multi) f.removeAttribute('capture'); else f.setAttribute('capture', 'environment'); $('#sfoto').firstChild.textContent = scan.multi ? 'Usar una foto' : 'Tomar foto'; $('#scan').classList.toggle('many', scan.multi);
  const B = scan.to ? [] : all('binder').sort((a, b) => a.name.localeCompare(b.name)); if (!B.some(b => b.id === scan.into)) scan.into = '';
  $('#sbar').innerHTML = `<select id="sg" aria-label="Idioma de las cartas">${opts(LANG, M.g)}</select><div class="seg smode" role="group" aria-label="Cuántas cartas">${[['', 'Una'], ['1', 'Varias']].map(([k, t]) => `<button data-a="smulti" data-v="${k}" class="${!!k === scan.multi ? 'on' : ''}" aria-pressed="${!!k === scan.multi}">${t}</button>`).join('')}</div><button data-a="scanclose">Listo</button>${B.length || !scan.multi ? `<div class="into">${B.length ? `<select id="sinto" aria-label="Guardar en">${opts({ '': 'Guardar en challa', ...Object.fromEntries(B.map(b => [b.id, 'Guardar en ' + b.name])) }, scan.into)}</select>${scan.into ? `<select id="sold" aria-label="Qué cartas son">${opts({ '': 'Son cartas nuevas', 1: 'Ya las tengo anotadas' }, scan.old ? '1' : '')}</select>` : ''}` : ''}${scan.multi ? '' : `<label class="chk"><input id="sauto" type="checkbox"${scan.auto ? ' checked' : ''}> Agregar sola</label>`}</div>` : ''}`;
}
function closeScan() {
  scan.on = false; clearInterval(scan.t); scan.st?.getTracks().forEach(t => t.stop()); scan.st = null; $('#cam').srcObject = null;
  if ($('#scan').open) $('#scan').close(); if (cur?.k === 'mov') drawMov(); render();
}
const say = t => { $('#smsg').textContent = t; };
const cv = document.createElement('canvas'); cv.width = 150; cv.height = 206; const cx = cv.getContext('2d', { willReadFrequently: true });
const cvh = document.createElement('canvas'); cvh.width = 300; cvh.height = 412; const cxh = cvh.getContext('2d', { willReadFrequently: true }); // con más detalle, para leer la palabra STAFF
function send(src, x, y, w, h) { cx.imageSmoothingQuality = 'high'; cx.fillStyle = '#777'; cx.fillRect(0, 0, 150, 206); cx.drawImage(src, x, y, w, h, 0, 0, 150, 206); scan.busy = true; scan.sent = Date.now(); const can = scan.tilt?.lost < 3 ? scan.tilt.can : ''; let hi; if (scan.once || /[spf]/.test(can)) { cxh.imageSmoothingQuality = 'high'; cxh.fillStyle = '#777'; cxh.fillRect(0, 0, 300, 412); cxh.drawImage(src, x, y, w, h, 0, 0, 300, 412); hi = cxh.getImageData(0, 0, 300, 412).data; }
  scan.w.postMessage({ px: cx.getImageData(0, 0, 150, 206).data, hi, ids: can && scan.list.map(x => x.id).filter(x => staffs[x]), pids: can.includes('p') ? scan.list.map(x => x.id).filter(x => Array.isArray(pre[x])) : [], can, once: scan.once }); }
function frame() { // recorta lo que se ve en el marco, con un margen alrededor
  const v = $('#cam'); if (scan.multi || !scan.ready || scan.busy || !scan.w || !v.videoWidth || document.hidden || (!(scan.tilt?.lost < 3) && Date.now() - scan.sent < 250)) return;
  const a = v.getBoundingClientRect(), b = $('#guide').getBoundingClientRect(), k = Math.max(a.width / v.videoWidth, a.height / v.videoHeight);
  const ox = (v.videoWidth - a.width / k) / 2, oy = (v.videoHeight - a.height / k) / 2, w = b.width / k * 1.25, h = b.height / k * 206 / 165;
  send(v, ox + (b.left + b.width / 2 - a.left) / k - w / 2, oy + (b.top + b.height / 2 - a.top) / k - h / 2, w, h);
}
async function photo(file) {
  if (scan.multi) { try { return shoot(await createImageBitmap(file)); } catch { return say('No pude leer esa foto.'); } } // plan B: una foto con la carta ocupando casi todo el cuadro
  try { const im = await createImageBitmap(file), r = 150 / 206; let w = im.width, h = w / r; if (h > im.height) { h = im.height; w = h * r; } scan.once = true; scan.tilt = null; send(im, (im.width - w) / 2, (im.height - h) / 2, w, h); say('Reconociendo'); } catch { say('No pude leer esa foto.'); }
}
const enOf = id => byId.get(id).en.replace(/^Basic (?=.* Energy$)/, ''); // 'Basic Fire Energy' y 'Fire Energy' son la misma
const SURE = .6, GAP = .08; // medidos con fotos simuladas: ver huellas.py
function ranked(top) {
  const seen = new Map(); for (const [raw, s] of top) { const x = scanLang(raw.split('|')[0]); if (liga[x]?.[5] === 2) continue; if (byId.has(x) && !seen.has(x)) seen.set(x, /V-UNION/i.test(byId.get(x).en) ? s - .1 : s); } // un cuarto de V-UNION se parece un poco a todo
  // a igual dibujo gana la edición del idioma elegido, y su gemela en el otro alfabeto no cuenta como otra carta
  const side = x => isJa(x.id) === (M.g === 'ja'), l = [...seen].map(([id, s]) => ({ id, s })).sort((a, b) => b.s + side(b) * .06 - a.s - side(a) * .06);
  return l;
}
function onScan(top, seal, staff, stamp, first) {
  const l = ranked(top), a = l[0] || { id: '', s: 0 };
  if (scan.tilt && Date.now() - scan.tilt.t0 > 7000) tiltEnd();
  const rival = l.find(x => isJa(x.id) === isJa(a.id) && enOf(x.id) !== enOf(a.id)), good = a.s >= SURE && a.s - (rival?.s ?? 0) >= GAP, once = scan.once; scan.once = false;
  if (!a.id && once) return say('No veo una carta en esa foto.');
  if (!good && !once) { scan.streak = 0; scan.miss += a.id ? 1 : 2; if (scan.miss > 3) { if (scan.tilt) tiltEnd(); scan.hold = ''; scan.last = ''; if (scan.miss === 14 || scan.miss === 15) say('No la reconozco. Acércala, evita reflejos y usa buena luz.'); } return; }
  const hp = new Set(); for (const [raw, s] of top) if (raw.endsWith('|p')) { const x = raw.slice(0, -2); if (s > (top.find(y => y[0] === x)?.[1] ?? 0)) hp.add(x); } if (stamp) hp.add(stamp); // se parece más a la del sello Prerelease
  const nm = enOf(a.id); scan.pf = scan.last === nm ? new Set([...scan.pf || [], ...hp]) : hp; scan.miss = 0; scan.streak = scan.last === nm ? scan.streak + 1 : 1; scan.last = nm;
  if (scan.hold === nm && !once) { if (scan.tilt) scan.tilt.lost = 0; return; } // la reencontró: sigue midiendo el brillo
  if (scan.streak < 2 && !once) return;
  if (scan.tilt) tiltEnd(); // pasó a otra carta sin aclarar la anterior
  scan.hold = nm; scan.done = null; scan.tilt = null; scan.unk = false; scan.nop = false; scan.vs = {}; scan.added = null; scan.list = l.filter((x, i) => once && !good ? i < 6 : enOf(x.id) === nm && a.s - x.s < .12).slice(0, 6); // mismas ilustraciones en otras expansiones
  for (const x of scan.list) if (scan.pf.has(x.id) && 'p' in vOpts(byId.get(x.id))) scan.vs[x.id] = 'p'; else if (first && 'f' in vOpts(byId.get(x.id))) scan.vs[x.id] = 'f';
  scan.ask = scan.list.some(x => x.id !== a.id && isJa(x.id) === isJa(a.id) && a.s - x.s < .04); navigator.vibrate?.(40);
  const can = [...new Set(scan.list.flatMap(x => Object.keys(verOf(x.id))))].join('');
  if (can.length > 1 && !once) scan.tilt = { can, lost: 0, t0: Date.now(), add: scan.auto && good && !scan.ask ? a.id : '' };
  if (once && staff) toStaff(staff, seal); else if (once && seal) { onlySealed(seal); for (const x of scan.list) if (seal in verOf(x.id)) scan.vs[x.id] = verOf(x.id)[seal]; } // en una foto se ve el sello, no el brillo
  if (once && staff) { scan.seen = nm; } else if (once && can.length > 1) { scan.unk = !(stamp || first || seal === 'g' || (seal && !can.includes('m'))); if (seal || stamp || first) scan.seen = nm; }
  if (scan.auto && good && !scan.ask && !scan.tilt) scanAdd(a.id); else drawScan();
  scan.list.forEach(x => fetchPrice(x.id).then(() => { if (scan.on && scan.hold === nm) drawScan(); }).catch(() => {}));
}
/* versiones que la cámara puede distinguir: letra (n, h, r) -> versión de esa carta */
function verOf(id) { const r = verOne(id); if (staffs[id]) r.s = 's'; return r; } // s: puede ser Staff, que es otra ficha
function verOne(id) { const o = vOpts(byId.get(id)), r = {}; if (isOwn(id) && liga[id][4]) return liga[id][4] === 3 ? { g: '' } : 'h' in o ? { l: '', m: 'h' } : { l: '' }; for (const v in o) if (v === 'p') r.p = v; else if (isLiga(v)) { if (v === 'g' || liga[id][4]) r[v] = v; } else if (v === 'f') r.f = v; else r[o[v] === 'Holo' ? 'h' : o[v] === 'Reverse' ? 'r' : 'n'] = v; return r; }
const scanMode = id => { const [v, g, k] = modeFor(id).split('|'); return [scan.vs[id] ?? v, g, k].join('|'); };
function toStaff(id, seal) { // se vio la marca STAFF: cambia la carta por su ficha Staff; el sello dice cuál, si hay varias
  const all = (staffs[id] || []).filter(x => byId.has(x)), l = seal === undefined ? all : all.filter(x => (seal === 'g') === (liga[x]?.[4] === 3)), k = l.length ? l : all; if (!k.length) return;
  scan.list = k.map(x => ({ id: x, s: 1 })); scan.vs = {}; scan.ask = k.length > 1; scan.unk = false; if (scan.tilt?.add) scan.tilt.add = scan.ask ? '' : k[0];
}
function scanStaff(id) { // botón: la cámara no vio la marca; si ya se agregó como normal, la cambia
  const a = scan.added, fix = a && a.id === id && scan.done === scan.hold, v = scanMode(id).split('|')[0];
  if (fix && scan.to === 'out') return toast('Esa carta sale de tu colección: elige la Staff desde tu lista');
  const back = fix && a.slot && recs.get(a.slot); if (back) putAll([{ ...back, del: 1 }]);
  if (fix && !a.old) {
    const r = scan.to ? cur.r : structuredClone(recs.get(a.rec)), x = r && !r.del && r.in.find(x => x.c === id && sk(x) === a.s); if (!x) return toast('Ese registro ya no está');
    x.q--; r.in = r.in.filter(x => x.q > 0); if (!scan.to) { lastTap = null; put(r.in.length ? r : { ...r, del: true }, 'Cambiada a Staff'); }
  }
  toStaff(id, v === 'g' ? 'g' : undefined); scan.tilt = null; scan.added = null; scan.done = null; scan.seen = scan.hold;
  if ((fix || scan.auto) && scan.list.length === 1) scanAdd(scan.list[0].id); else drawScan();
}
function onShine({ shine, v, sealed, staff, pair }) {
  const t = scan.tilt; if (!t) return;
  if (v === 's') { toStaff(staff, sealed); scan.seen = scan.hold; return tiltEnd(v); }
  if (v === 'f' || v === 'p') onlySealed(v); else if (sealed || (v && !isLiga(v))) onlySealed(sealed);
  if (sealed && !v) for (const { id } of scan.list) if (scan.vs[id] !== 'p' && sealed in verOf(id) && scan.vs[id] !== verOf(id)[sealed]) { scan.vs[id] = verOf(id)[sealed]; drawScan(); }
  if (v) for (const { id } of scan.list) { const o = verOf(id); if (v in o && (pair || scan.vs[id] !== 'p')) scan.vs[id] = o[v]; }
  if (v) { scan.seen = scan.hold; scan.nop = pair && v !== 'p'; return tiltEnd(v); }
  t.lost = shine ? 0 : t.lost + 1; if (Date.now() - t.t0 > 7000) tiltEnd();
}
function onlySealed(k) { // k: letra del sello visto. Con sello, deja solo las ediciones que lo tienen; sin sello, quita las que siempre lo llevan
  const l = scan.list.filter(x => k ? k in verOf(x.id) : !(isOwn(x.id) && liga[x.id][4])); if (!l.length || l.length === scan.list.length) return;
  scan.list = l; if (l.length === 1) { scan.ask = false; if (scan.auto && scan.tilt) scan.tilt.add = l[0].id; } drawScan();
}
function tiltEnd(v) { // sin v: salió del marco o no brilló lo suficiente
  const t = scan.tilt; scan.tilt = null; scan.unk = !v; navigator.vibrate?.(v ? [30, 40, 30] : 40);
  if (t.add) scanAdd(t.add); else drawScan();
}
function drawScan() {
  const one = scan.list.find(x => Object.keys(vOpts(byId.get(x.id))).length > 1), vn = one && vName(one.id, scanMode(one.id).split('|')[0]), ok = scan.done === scan.hold;
  say(scan.tilt ? (/^[nhr]?[lgspf]+$/.test([...scan.tilt.can].sort((a, b) => 'nhr'.includes(b) - 'nhr'.includes(a)).join('')) ? 'Mirando si tiene sello.' : 'Inclina la carta de lado a lado para ver dónde brilla.') : ok ? (scan.unk && vn ? `Agregada como ${vn}, sin confirmar. Tócala abajo si es otra.` : scan.unk && scan.list.some(x => staffs[x.id]) ? 'Agregada, sin confirmar. Si dice STAFF, toca Es Staff.' : `Agregada${vn ? ' como ' + vn : ''}. Pon la siguiente carta.`) : scan.ask ? 'Hay ediciones muy parecidas. Compara el número y elige.' : scan.unk ? (vn ? 'No pude ver si brilla. Elige la versión y toca +.' : 'Si dice STAFF, toca Es Staff. Si no, toca +.') : vn && scan.seen === scan.hold ? `Parece ${vn}. Toca + para agregarla.` : 'Toca + para agregarla.');
  if (ok && scan.added?.slot) { const x = recs.get(scan.added.slot), b = x && !x.del && recs.get(x.b); if (b) $('#smsg').textContent += ` Ponla en ${b.name}, ${pkt(b, x.i)}.`; }
  if (!scan.tilt && !scan.nop && scan.list.some(x => 'p' in vOpts(byId.get(x.id)) && scan.vs[x.id] !== 'p')) $('#smsg').textContent += ' Si tiene sello Prerelease, tócalo abajo.';
  $('#sout').innerHTML = scan.list.map(({ id }, i) => {
    const c = byId.get(id), [v, g] = scanMode(id).split('|'), n = stock().get(id)?.total, o = Object.entries(vOpts(c));
    return `<div class="row${i ? '' : ' first'}">${pic(id, 0, g, v)}<div class="t">${esc(c.es)}<small><b>${esc(code(c))}</b> · ${esc(setCode(c))} · ${esc(c.set.es)}${n ? ` · tienes ${n}` : ''}</small></div><b class="num">${prices.cards[id] || isOwn(id) || isLiga(v) || tmOf(id, g, v) ? money(price(id, v, g)) : ''}</b><button class="plus pri" data-a="scanadd" data-c="${esc(id)}" aria-label="Agregar ${esc(c.es)} ${esc(code(c))}">+</button></div>${o.length > 1 ? `<div class="seg ver">${o.map(([k, t]) => `<button data-a="scanver" data-c="${esc(id)}" data-v="${k}" aria-pressed="${k === v}" class="${k === v ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>` : ''}${staffs[id] ? `<button class="wide staff" data-a="scanstaff" data-c="${esc(id)}">Es Staff</button>` : ''}`;
  }).join('');
}
function scanOut(id, want) { const st = stock(cur.r.id).get(id)?.st || {}, has = k => st[k] > 0, v = want.split('|')[0]; return [has(want) ? want : Object.keys(st).find(k => has(k) && k.split('|')[0] === v) || Object.keys(st).find(has), st]; }
function scanAdd(id) {
  let s = scanMode(id), slot = ''; scan.tilt = null;
  if (!scan.to && scan.into && scan.old) { // ya estaba en la colección: solo cambia de lugar
    const l = loose().filter(x => x.c === id), x = l.find(x => x.s === s) || l.find(x => x.s.split('|')[0] === s.split('|')[0]) || (scan.unk && l[0]); if (!x) { scan.done = scan.hold; scan.added = null; drawScan(); return say('No la tienes en challa. Si es nueva, cambia arriba a Son cartas nuevas y toca +.'); }
    s = x.s; scan.vs[id] = s.split('|')[0]; slot = placeScan(id, s);
  } else if (!scan.to) { tap(id, s, 1); const u = undo; if (scan.into && (slot = placeScan(id, s))) undo = () => { const x = recs.get(slot); if (x) putAll([{ ...x, del: 1 }]); u?.(); }; }
  else if (cur?.k === 'mov') {
    if (scan.to === 'out') { const [k, st] = scanOut(id, s); if (!k) { drawScan(); return toast('No tienes esa carta en tu colección'); } s = k; scan.vs[id] = k.split('|')[0]; addLine(cur.r.out, id, k, 1, st[k]); }
    else addLine(cur.r.in, id, s, 1);
    toast(`${nameOf(id)} (${stName(id, s)}) lista en la operación`);
  }
  scan.added = { id, s, slot, old: !scan.to && !!scan.into && scan.old, rec: scan.to ? '' : lastTap?.id }; scan.done = scan.hold; drawScan();
}
function scanVer(id, v) { // elige la versión; si la carta ya se agregó, la corrige
  const a = scan.added, fix = a && a.id === id && scan.done === scan.hold; let s = [v, ...a && fix ? a.s.split('|').slice(1) : scanMode(id).split('|').slice(1)].join('|');
  if (fix && a.old && s !== a.s) { const x = recs.get(a.slot); if (x) putAll([{ ...x, del: 1 }]); scan.vs[id] = v; scan.unk = false; return scanAdd(id); }
  if (fix && s !== a.s) {
    const move = (l, max) => { const x = l.find(x => x.c === id && sk(x) === a.s); if (!x) return false; x.q--; addLine(l, id, s, 1, max); return true; };
    if (scan.to) {
      const l = cur.r[scan.to === 'out' ? 'out' : 'in']; let max = Infinity;
      if (scan.to === 'out') { const [k, st] = scanOut(id, s); if (!k || k.split('|')[0] !== v || st[k] <= (l.find(x => x.c === id && sk(x) === k)?.q || 0)) return toast(`No te queda esa carta en ${vName(id, v)}`); s = k; max = st[k]; }
      if (move(l, max)) cur.r[scan.to === 'out' ? 'out' : 'in'] = l.filter(x => x.q > 0);
      toast(`Cambiada a ${vName(id, v)}`);
    } else {
      const r = structuredClone(recs.get(a.rec)); if (!r || r.del || !move(r.in)) return toast('Ese registro ya no está');
      r.in = r.in.filter(x => x.q > 0); lastTap = null; put(r, `${nameOf(id)} cambiada a ${vName(id, v)}`);
    }
    a.s = s; const x = a.slot && recs.get(a.slot); if (x && !x.del) putAll([{ ...x, ...unsk(s) }]);
  }
  const add = scan.tilt?.add === id; scan.vs[id] = v; scan.tilt = null; scan.unk = false; if (add) scanAdd(id); else drawScan();
}

/* ---------- eventos ---------- */
const search = () => { if (tab === 'find') showRes(); };
const redraw = () => { if (cur?.k === 'mov') drawMov(); else if (cur?.k === 'deck') drawDeck(); else if (cur?.k === 'card') drawCard(); };
const pull = () => { // conserva lo escrito antes de redibujar
  if (cur?.k === 'mov') { const r = cur.r; r.date = $('#date').value || today(); r.note = $('#note').value; if ($('#cash') && !cur.auto) r.cash = Math.abs(+$('#cash').value || 0) * (r.kind === 'sale' ? 1 : r.kind === 'buy' ? -1 : cur.sign ?? +$('#sign').value); }
  if (cur?.k === 'deck') cur.r.name = $('#dname').value;
};
const ACT = {
  go: e => { const [t, v] = e.v.split(':'); if (t === 'cards') { sub = v; bk.id = bk.box = ''; } else if (t === 'movs') msub = v; else if (t === 'decks') dsub = v; else if (t === 'games') { gv.sub = v; gv.id = ''; } if ($('#sheet').open) close(); if (tab === t) { limit = 120; render(); scrollTo(0, 0); } else ACT.tab({ v: t }); },
  tyf: e => { typeF = typeF === e.v ? '' : e.v; limit = 120; render(); }, ftyp: e => { F.type = F.type === e.v ? '' : e.v; limit = 120; render(); }, morec: () => { moreC = !moreC; render(); },
  tab: e => { const go = () => { if (tab === e.v && tab === 'games') { gv.id = ''; }
    if (tab === e.v && tab === 'cards') { sub = 'cards'; bk.id = bk.box = ''; } tab = e.v; ls.set('tab', tab); limit = 120; if (tab !== 'find') $('#q').value = ''; render(); scrollTo(0, 0); }; if (document.startViewTransition && !calm()) document.startViewTransition(go); else go(); },
  sub: e => { sub = e.v; bk.id = bk.box = ''; limit = 120; render(); }, ...BIND, ...META, ...TOUR, ...DUEL, ...GAIN, ...OFFER, ...SEARCH, ...SHOW, ...DECKS, ...MANY, album: e => { F.set = e.v; F.own = F.miss = false; F.type = F.rar = F.ver = ''; M.g = isJa(e.v) ? 'ja' : M.g === 'ja' ? 'es' : M.g; saveM(); ACT.tab({ v: 'find' }); },
  wish: e => { const id = 'wish:' + e.c, w = recs.get(id), on = w && !w.del; put(on ? { ...w, del: 1 } : { id, type: 'wish', c: e.c, max: w?.max || 0, cur: w?.cur || conf().cur }, on ? 'Quitada de Busco' : 'Anotada en Busco'); if (cur?.k === 'card') drawCard(); },
  share: () => { const l = shown(holdings()); shareText('Mis cartas', l.map(i => `${i.q} ${nameOf(i.c)} ${code(byId.get(i.c) || {})} (${stName(i.c, i.s)})${i.p != null ? ' ' + money(i.p) : ''}`).join('\n')); },
  sharewish: () => shareText('Busco', 'Busco:\n' + all('wish').map(r => `${nameOf(r.c)} · ${setLine(r.c)}`).join('\n')),
  hand: () => { pull(); deal(); }, deal: () => deal(), draw: () => { cur.h.n++; drawHand(); }, backdeck: () => { cur.h = null; drawDeck(); $('#sheet').scrollTop = 0; },
  copydeck: () => { pull(); shareText(cur.r.name || 'Mazo', cur.r.lines.map(l => { const c = byId.get(l.c); return c ? `${l.q} ${c.en} ${setCode(c)} ${c.l}` : `${l.q} ${l.n}`; }).join('\n')); },
  wishdeck: () => { pull(); const l = [...deckStat(cur.r).need].filter(([, q]) => q > 0).map(x => x[0]).filter(c => !(recs.has('wish:' + c) && !recs.get('wish:' + c).del)); for (const c of l) store({ id: 'wish:' + c, type: 'wish', c, max: 0, cur: conf().cur, t: Date.now(), dirty: 1 }); changed(); toast(l.length ? `${l.length} ${l.length === 1 ? 'carta anotada' : 'cartas anotadas'} en Busco` : 'Ya estaban anotadas en Busco'); },
  close, settings: openSettings,
  scan: e => { if (cur?.k === 'mov') pull(); openScan(e.s || ''); }, scanclose: closeScan, scanadd: e => scanAdd(e.c), scanver: e => scanVer(e.c, e.v), scanstaff: e => scanStaff(e.c),
  torch: () => { const t = scan.st?.getVideoTracks()[0]; scan.light = !scan.light; t?.applyConstraints({ advanced: [{ torch: scan.light }] }).catch(() => {}); }, more: () => { limit += 240; render(); },
  tap: (e, b) => { if (+e.d > 0) fly(b, e.c); tap(e.c, e.st, +e.d); if (+e.d > 0) pop(e.c); if (sug.on) showSug(true); if (cur?.k === 'card') drawCard(); },
  card: e => openCard(e.c, e.st, e.g),
  clang: e => { const id = cur.c; if (e.v === 'ja') { if (!isJa(id)) openCard(jaOf.get(id)[0]); } else if (isJa(id)) openCard(byId.get(id).tw, '', e.v); else { cur.g = e.v; drawCard(); } },
  watch: e => { put({ id: 'watch:' + tmKey(e.c, e.v), type: 'watch', c: e.c, v: e.v || '' }); tmAt = 0; toast('Buscando en TCGMatch'); drawCard(); },
  savemp: () => {
    const g = isJa(cur.c) ? 'ja' : cur.g, id = mpId(cur.c, cur.v, g), x = $('#mp').value, old = recs.get(id);
    if (x === '' || !(+x >= 0)) { if (old && !old.del) put({ ...old, del: 1 }, 'Vuelves al precio de mercado'); } else put({ id, type: 'mp', val: +x, cur: conf().cur }, 'Tu precio quedó guardado');
    document.activeElement?.blur(); drawCard();
  },
  lang: e => { M.g = e.v; saveM(); F.set = ''; if (cur) { pull(); redraw(); } render(); },
  fast: () => { F.fast = !F.fast; render(); toast(F.fast ? 'Toca cada carta para agregarla' : 'Tocar una carta abre su ficha'); }, allsets: () => { allSets = true; showRes(); }, qfocus: () => { $('#q').focus(); showSug(); },
  filters: () => { F.open = !F.open; render(); }, fown: e => { F.own = e.v === 'own'; F.miss = e.v === 'miss'; limit = 120; render(); },
  fclear: () => { Object.assign(F, { set: '', type: '', rar: '', ver: '', own: false, miss: false, sort: '' }); render(); },
  fset: e => { F.set = e.v; limit = 120; render(); scrollTo(0, 0); },
  refresh: async () => { toast('Actualizando precios'); const bad = await loadPrices(10 * 60e3); toast(bad ? `${bad} cartas no se pudieron actualizar` : 'Precios al día'); },
  connect: needKey,
  mov: e => {
    const now = cur, r = { id: uid(), type: 'mov', kind: e.v, in: [], out: [] };
    if (e.c && now?.k === 'card') {
      const s = sk({ c: e.c, v: now.v, g: now.g, k: now.kd });
      if (e.v === 'buy') r.in = [{ c: e.c, ...unsk(s), q: 1 }];
      else { const st = stock().get(e.c)?.st || {}, k = st[s] > 0 ? s : Object.keys(st).find(x => st[x] > 0); if (k !== undefined) r.out = [{ c: e.c, ...unsk(k), q: 1 }]; }
    }
    openMov(r);
  },
  movedit: e => openMov(recs.get(e.id)),
  kind: e => { pull(); cur.r.kind = e.v; cur.auto = true; cur.sign = undefined; if (e.v === 'sale') cur.r.in = []; if (e.v === 'buy') cur.r.out = []; drawMov(); },
  pick: e => {
    pull(); cur.q[e.s] = '';
    if (cur.k === 'deck') addDeck(cur.r.lines, e.c); else addLine(cur.r[e.s], e.c, e.st, 1, e.s === 'out' ? have(e.c, e.st, cur.r.id) : Infinity);
    redraw(); $(`[data-pick=${e.s}]`)?.focus();
    if (!prices.cards[e.c]) { const now = cur; fetchPrice(e.c).then(() => { if (cur === now && !cur.q[e.s]) { pull(); redraw(); $(`[data-pick=${e.s}]`)?.focus(); } }).catch(() => {}); }
  },
  line: e => { pull(); const l = cur.r[e.s], x = l[+e.i]; x.q += +e.d; if (e.s === 'out') x.q = Math.min(x.q, have(x.c, sk(x), cur.r.id)); if (x.q <= 0) l.splice(+e.i, 1); redraw(); },
  savemov: () => { pull(); const r = cur.r; if (!r.in.length && !r.out.length) return toast('Agrega al menos una carta'); for (const l of [...r.in, ...r.out]) if (!(l.u > 0)) { const p = lp(l); if (p > 0) l.u = Math.round(p * 100) / 100; } close(); const off = recs.has(r.id) || r.kind === 'add' ? [] : r.out.map(l => [recs.get(offId(l.c, sk(l))), l.q]).filter(([o]) => o && !o.del).map(([o, n]) => o.q > n ? { ...o, q: o.q - n } : { ...o, del: 1 }); putAll([r, ...off], `${r.kind === 'add' ? 'Ajuste' : KIND[r.kind]} guardado`.replace(/(Venta|Compra) guardado/, '$1 guardada')); },
  del: () => { const r = recs.get(cur.r.id); close(); put({ ...r, del: 1 }, 'Eliminado'); },
  deck: e => openDeck(e.id),
  dimport: () => { pull(); const { ok, bad } = parseList($('#dlist').value); if (!ok.length) return toast('No encontré cartas en esa lista'); cur.r.lines = ok; drawDeck(); if (bad.length) toast(`${bad.length} sin reconocer: ${bad[0]}`); },
  savedeck: () => { pull(); const r = cur.r; if (!r.name.trim()) { toast('Ponle un nombre'); return $('#dname').focus(); } r.name = r.name.trim(); if (cur.isNew) { g.deck = r.id; ls.set('gdeck', r.id); } close(); put(r, 'Mazo guardado'); },
  todeck: e => { const d = structuredClone(recs.get(e.id)); addDeck(d.lines, e.c); put(d, `Agregada a ${d.name}`); },
  gdeck: e => { g.deck = e.id; ls.set('gdeck', e.id); render(); },
  opp: e => { g.opp = g.opp === e.v ? '' : e.v; render(); },
  first: e => { const v = e.v === '1'; g.first = g.first === v ? null : v; render(); },
  game: e => {
    const typed = g.opp.trim(), known = all('game').find(x => norm(x.opp) === norm(typed)), T = tab === 'games' && gv.sub === 'tour' && recs.get(gv.id);
    const r = { id: uid(), type: 'game', deck: T ? T.deck : g.deck, opp: known?.opp || typed, res: e.v, first: g.first, date: T ? T.date : today(), note: e.note || '', ...T ? { tour: T.id, rd: Math.max(0, ...roundsOf(T.id).map(x => x.rd || 0)) + 1 } : {} };
    g.first = null; g.opp = ''; document.activeElement?.blur(); put(r, `${{ W: 'Ganada', L: 'Perdida', T: 'Empate' }[e.v]}${r.opp ? ' contra ' + r.opp : ''}`);
  },
  gedit: e => {
    const x = recs.get(e.id); cur = { k: 'game', r: x };
    sheet(`${head('Editar partida')}<label>Mazo rival<input id="eopp" value="${esc(x.opp)}"></label><div class="two"><label>Resultado<select id="eres">${[['W', 'Ganada'], ['L', 'Perdida'], ['T', 'Empate']].map(([k, t]) => `<option value="${k}"${k === x.res ? ' selected' : ''}>${t}</option>`).join('')}</select></label><label>Turno<select id="efirst"><option value="">Sin anotar</option><option value="1"${x.first === true ? ' selected' : ''}>Primero</option><option value="0"${x.first === false ? ' selected' : ''}>Segundo</option></select></label><label>Fecha<input id="edate" type="date" value="${esc(x.date)}"></label></div><label>Nota<input id="enote" value="${esc(x.note)}"></label><button class="pri" data-a="savegame">Guardar</button><button class="loss" data-a="del">Eliminar partida</button>`);
  },
  savegame: () => { const f = $('#efirst').value, r = { ...cur.r, opp: $('#eopp').value.trim(), res: $('#eres').value, first: f === '' ? null : f === '1', date: $('#edate').value || today(), note: $('#enote').value }; close(); put(r, 'Partida guardada'); },
  paste: () => { cur = { k: 'paste' }; sheet(`${head('Pegar lista de cartas')}<p>Una carta por línea, con la cantidad adelante. Sirve el código de la expansión o el número impreso. Las japonesas se reconocen por su código, como SV2a 006.</p><label>Idioma de estas cartas<select id="pg">${opts({ es: 'Español', en: 'Inglés', pt: 'Portugués' }, M.g === 'ja' ? 'es' : M.g)}</select></label><textarea id="plist" rows="10" aria-label="Lista" placeholder="2 Charizard ex OBF 125&#10;1 Pikachu 063/193"></textarea><button class="pri" data-a="dopaste">Agregar a mi colección</button>`); },
  dopaste: () => {
    const { ok, bad } = parseList($('#plist').value), good = ok.filter(l => l.c).map(l => ({ c: l.c, ...unsk(sk({ c: l.c, g: $('#pg').value, k: M.k })), q: l.q }));
    if (!good.length) return toast('No reconocí ninguna carta');
    const put1 = () => put({ id: uid(), type: 'mov', kind: 'add', date: today(), in: good, out: [], note: 'Lista pegada' }, `${good.reduce((s, l) => s + l.q, 0)} cartas agregadas${bad.length ? `, ${bad.length} líneas sin reconocer` : ''}`);
    if (bad.length) $('#plist').value = bad.map(b => '1 ' + b).join('\n'); else close();
    put1();
  },
  csv: () => { const q = x => { x = String(x ?? ''); if (/^[=+@-]/.test(x)) x = "'" + x; return `"${x.replace(/"/g, '""')}"`; }; const rows = [['Carta', 'Nombre inglés', 'Expansión', 'Código', 'Número', 'Rareza', 'Idioma', 'Versión', 'Estado', 'Cantidad', 'Precio ' + conf().cur]]; for (const [c, o] of stock()) for (const s in o.st) { const k = byId.get(c), [v, g, e] = s.split('|'); rows.push([nameOf(c), k?.en, k?.set.es, k && setCode(k), k?.l, k && rarOf(k), LANG[g] || '', vName(c, v), COND[e], o.st[s], price(c, v, g)?.toFixed(conf().cur === 'CLP' ? 0 : 2)]); } download(`cartas-${today()}.csv`, 'text/csv', '\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n')); },
  json: () => download(`respaldo-${today()}.json`, 'application/json', JSON.stringify([...recs.values()])),
  savekey: async () => {
    const k = $('#key').value.trim(); if (!k) return toast('Pega la clave');
    key = k; etag = sha = ''; wait = 0; problem = ''; ls.set('key', key); if (location.hash) history.replaceState(null, '', location.pathname);
    toast('Conectando'); await sync();
    if (online) { close(); toast('Conectado'); openSettings(); } else toast(problem || 'Sin conexión. Se reintentará solo.');
  },
  forget: () => { key = ''; problem = ''; online = null; ls.set('key', ''); if (location.hash) history.replaceState(null, '', location.pathname); close(); render(); toast('Equipo desconectado. Tus cartas siguen aquí.'); },
  undo: () => { const f = undo; undo = null; $('#toast').hidden = true; f?.(); if (cur?.k === 'card') drawCard(); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!e.target.closest('header')) hideSug();
  if (b) { if (b.closest('#sug') && !/^(sug|tap)/.test(b.dataset.a)) { hideSug(); $('#q').value = ''; } return ACT[b.dataset.a]?.(b.dataset, b); }
  if (e.target.id === 'sheet') close();
});
/* gráfico con el dedo o el mouse */
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
document.addEventListener('pointermove', e => { if (e.target.closest?.('#plot')) scrub(e); });
document.addEventListener('pointerdown', e => { if (e.target.closest?.('#plot')) scrub(e); });
document.addEventListener('pointerout', e => { if (e.target.closest?.('#plot') && !$('#plot')?.contains(e.relatedTarget)) { const f = $('.chart'); if (f) { const t = document.createElement('div'); t.innerHTML = chart(worth(holdings())); f.replaceWith(t.firstElementChild); } } });
function fly(b, c) { // la carta agregada vuela a tu colección
  navigator.vibrate?.(12); const im = b?.closest('.card')?.querySelector('img'), to = $('#nav [data-v=cards] svg'); if (!im || calm()) return;
  const a = im.getBoundingClientRect(), z = to.getBoundingClientRect(), k = im.cloneNode(); k.className = 'fly'; k.alt = ''; k.removeAttribute('loading'); Object.assign(k.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' }); document.body.append(k);
  k.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${z.left + z.width / 2 - a.left - a.width / 2}px,${z.top + z.height / 2 - a.top - a.height / 2}px) scale(.12) rotate(8deg)`, opacity: .7 }], { duration: 420, easing: 'cubic-bezier(.5,0,.7,.4)' }).onfinish = () => { k.remove(); to.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], 220); };
}
function pop(c) { if (!calm()) for (const q of document.querySelectorAll(`[data-c="${CSS.escape(c)}"] .q`)) q.animate([{ transform: 'scale(1.6)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' }); }
addEventListener('online', () => { wait = 0; sync(); });
$('#duel').addEventListener('close', () => { clearInterval(duT); duLock?.release?.().catch(() => {}); duLock = null; duPan = false; render(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('#duel').open) awake(); });
$('#scan').addEventListener('close', () => { if (scan.on) closeScan(); });
$('#sheet').addEventListener('close', () => { if (!$('#sheet').open) cur = null; }); // el evento llega tarde: puede haber otra hoja ya abierta
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { limit = 120; qForce = ''; showSug(); clearTimeout(resT); if (tab === 'find') resT = setTimeout(showRes, 180); }
  else if (t.id === 'dq') { dq = t.value; const p = t.selectionStart; render(); const i = $('#dq'); i.focus(); i.setSelectionRange(p, p); }
  else if (t.dataset.pick) { cur.q[t.dataset.pick] = t.value; $('#pick-' + t.dataset.pick).innerHTML = picks(t.dataset.pick); }
  else if (t.id === 'oq') { oq = t.value; $('#opk').innerHTML = pickOffer(); } else if (t.id === 'otit' || t.id === 'ocon') ls.set(t.id, t.value);
  else if (t.id === 'pkq') { bk.q = t.value; $('#pkl').innerHTML = pickList(); }
  else if (t.id === 'cash') cur.auto = false;
  else if (t.id === 'dopp') { du.opp = t.value; saveDu(); for (const b of document.querySelectorAll('[data-a=duopp]')) { b.classList.toggle('on', norm(b.dataset.v) === norm(t.value)); b.hidden = !norm(b.dataset.v).includes(norm(t.value)); } }
  else if (t.id === 'opp') { g.opp = t.value; for (const b of document.querySelectorAll('[data-a=opp]')) { b.classList.toggle('on', norm(b.dataset.v) === norm(t.value)); b.hidden = !norm(b.dataset.v).includes(norm(t.value)); } }
});
document.addEventListener('change', e => {
  const { id, value: v } = e.target;
  if (e.target.dataset.many) return manySet(e.target);
  if (id === 'sg') { M.g = v; saveM(); scan.hold = ''; scan.tilt = null; }
  if (id === 'sauto') { scan.auto = e.target.checked; ls.set('scanauto', scan.auto ? '1' : ''); }
  if (id === 'sfile' && e.target.files[0]) { scan.hold = ''; photo(e.target.files[0]); e.target.value = ''; }
  if (id === 'bpage') { const d = +v > bk.p ? 1 : -1; bk.p = +v; bk.dir = d; render(); bk.dir = 0; }
  if (/^b(size|pages|set)$/.test(id)) { pullBook(); if (id === 'bset' && v) { cur.r.pages = Math.ceil(setCards(v).length / per(cur.r)) || 1; if (!cur.r.name) cur.r.name = sets.find(s => s.id === v).es; } drawBook(); }
  if (/^f(by|st|min|one)$/.test(id)) { cur.f = { by: $('#fby').value, set: $('#fst').value, min: +$('#fmin').value || 0, one: $('#fone').checked }; drawFill(); }
  if (id === 'boxall' && v !== '-') { const from = bk.box === 'main' ? '' : bk.box, P = places(), l = from ? P.boxes.get(from) : P.rest; putAll([...from ? l.map(x => ({ ...recs.get(`loc:${from}:${x.c}#${x.s}`), del: 1 })) : [], ...l.flatMap(x => toBox(x.c, x.s, x.q, v))], `Todo pasó a ${boxName(v)}`); }
  if (e.target.dataset.to !== undefined && v !== '-') moveTo(cur.c, sk({ c: cur.c, v: cur.v, g: isJa(cur.c) ? 'ja' : cur.g, k: cur.kd }), e.target.dataset.to, e.target.dataset.i, v);
  if (id === 'sinto') { scan.into = v; ls.set('sinto', v); scanBar(); } if (id === 'sold') { scan.old = v === '1'; ls.set('sold', scan.old ? '1' : ''); }
  if (id === 'dumin') { const k = (+v - du.min) * 6e4; du.min = +v; if (du.end) du.end += k; else du.left += k; du.rang = left() <= 0; saveDu(); tickDu(); }
  if (id === 'odup' && v) dupOffers(+v); if (id === 'ofmt') { ofmt = v; ls.set('ofmt', v); }
  if (id === 'oadj' && v) putAll(offers().map(({ r }) => ({ ...r, val: nice(stPrice(r.c, r.st) == null ? null : stPrice(r.c, r.st) * v), cur: cur1() })), 'Precios cambiados');
  if (e.target.dataset.offer) saveOffer(e.target); if (e.target.dataset.cost) saveCost(e.target); if (id === 'gsort') { gsort = v; render(); }
  if (id === 'span') { span = +v; render(); }
  if (id === 'wmax') { const w = recs.get('wish:' + cur.c); if (w) put({ ...w, max: Math.max(0, +v || 0), cur: conf().cur }, +v > 0 ? 'Te aviso cuando llegue a ese precio' : 'Sin precio máximo'); }
  if (id === 'tdeck') { $('#tdnl').hidden = !!v; if (!v) $('#tdn').focus(); }
  if (id === 'tdate' && $('#tres')) $('#tres').hidden = v > today();
  if (id === 'calz') { kal.z = v; ls.set('calz', v); render(); }
  if (/^f(on|ti|dk)$/.test(id)) { gv.f[{ fon: 'on', fti: 't', fdk: 'deck' }[id]] = v; render(); }
  if (id === 'sort') { sort = v; render(); } if (id === 'msort') { msort = v; render(); }
  if (id === 'fown') { F.own = v === 'own'; F.miss = v === 'miss'; limit = 120; render(); }
  if (id === 'flang') { ACT.lang({ v }); }
  if (id === 'setf') { setF = v; render(); }
  if (id === 'langf') { langF = v; render(); }
  if (/^f(set|type|rar|ver|sort)$/.test(id)) { F[id.slice(1)] = v; limit = 120; render(); }
  if (id === 'mv' || id === 'mk') { M[id[1]] = v; saveM(); showRes(); }
  if (id === 'cv') { cur.v = v; drawCard(); } if (id === 'ck') { cur.kd = v; drawCard(); }
  if (e.target.dataset.ls) { pull(); const l = cur.r.in[+e.target.dataset.i]; l[e.target.dataset.ls] = v; delete l.u; const same = cur.r.in.find(x => x !== l && x.c === l.c && sk(x) === sk(l)); if (same) { same.q += l.q; cur.r.in = cur.r.in.filter(x => x !== l); } drawMov(); }
  if (id === 'sign') { cur.sign = +v; cur.auto = false; pull(); drawMov(); }
  if (id === 'cash') { pull(); if (cur.r.kind === 'trade') drawMov(); }
  if (id === 'cur' || id === 'src') put({ ...conf(), [id]: v });
});
document.addEventListener('keydown', e => {
  const q = $('#q');
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); q.select(); }
  if (e.target === q) {
    sugKey(e);
  } else if (e.key === 'Enter' && (e.target.dataset?.cost || e.target.dataset?.offer)) { const l = [...document.querySelectorAll('.gc')], n = l[l.indexOf(e.target) + 1]; if (n) n.focus(); else e.target.blur(); }
  else if (e.key === 'Enter' && e.target.dataset?.pick) $('#pick-' + e.target.dataset.pick + ' [data-a=pick]')?.click();
});
document.addEventListener('error', e => { // sin imagen: muestra el nombre
  if (e.target.tagName === 'IMG') { const b = e.target.closest('[data-c]'); const d = document.createElement('div'); d.className = 'ph'; d.textContent = b ? nameOf(b.dataset.c) : ''; e.target.replaceWith(d); }
}, true);
let undo = null, toastT, resT;
function toast(msg, fn) {
  const t = $('#toast'), host = $('#v3').open ? $('#v3') : $('#duel').open ? $('#duel') : $('#scan').open ? $('#scan') : $('#sheet').open ? $('#sheet') : document.body; host.append(t); // dentro del diálogo para quedar encima
  undo = fn || null; t.innerHTML = `<span>${esc(msg)}</span>${fn ? '<button data-a="undo">Deshacer</button>' : '<span></span>'}`; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 5000);
}

/* ---------- arranque ---------- */
async function boot2() { loadCatalog(); await sync(); loadPrices(); }
(async () => {
  idb = await openDb();
  for (const r of await readAll('recs')) recs.set(r.id, r);
  Object.assign(meta, await kvGet('meta')); rec30 = await kvGet('rec30') || rec30; evs = await kvGet('evs') || evs; prices = await kvGet('prices2') || prices; prices.busy = false; tm = await kvGet('tm') || tm; extra = await kvGet('extra') || extra; liga = await kvGet('liga') || liga; staffs = await kvGet('staffs') || staffs; pre = await kvGet('pre') || pre;
  const c = await kvGet('catalog'); if (c) useCatalog(c);
  start3(); const vv = window.visualViewport, fit = () => document.documentElement.style.setProperty('--vv', Math.min(vv.height, innerHeight - (vv.height < innerHeight - 120 ? 0 : 84)) + 'px'); if (vv) { vv.addEventListener('resize', fit); fit(); } $('#q').addEventListener('focus', () => showSug()); render(); boot2();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
  setInterval(() => { if (!document.hidden && !wait) sync(); }, 15000);
  setInterval(() => { if (!document.hidden) loadPrices(); }, 10 * 60e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { sync(); loadPrices(); } });
})();
