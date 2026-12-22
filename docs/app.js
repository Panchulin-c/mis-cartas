'use strict';
/* Mis cartas. Todo se guarda primero en el equipo (IndexedDB) y luego se sincroniza con
   db.json en un repositorio privado de GitHub. Catálogo y precios vienen de TCGdex.
   Registros: mov  {kind: add|sale|trade|buy, out:[{c,v,q}], in:[...], cash, cur, date, note}
              deck {name, lines:[{c,q}|{n,q}]}   game {deck, opp, res: W|L|T, first, date, note}
              set  {cur, src}
   El stock no se guarda: es la suma de los movimientos, así dos equipos nunca se pisan. */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const today = () => new Date().toLocaleDateString('sv');
const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const VAR = { '': 'Estándar', h: 'Holo', r: 'Reverse' };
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
  try { await pull0(); await push(); wait = 0; problem = ''; setOnline(true); }
  catch (e) { problem = e.known ? e.message : ''; wait = Math.min(60000, (wait || 1500) * 2); setOnline(false, true); syncT = setTimeout(sync, wait); }
  syncing = false;
  if (again) syncT = setTimeout(sync, 1000);
}
let again = false;
function setOnline(v, force) { if (online !== v || force) { online = v; softRender(); } }

/* ---------- precios (directo desde TCGdex) ---------- */
const API = 'https://api.tcgdex.net/v2', HOUR = 3600e3;
let prices = { cards: {}, fx: null, fxAt: 0 };
async function getJson(url) { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (r.status === 404) return null; if (!r.ok) throw new Error(r.status); return r.json(); }
const pos = x => (typeof x === 'number' && x > 0 ? x : null);
function readPrice(c) {
  const t = c.pricing?.tcgplayer || {}, m = c.pricing?.cardmarket || {};
  const tp = (...ks) => { for (const k of ks) { const v = pos(t[k]?.marketPrice) ?? pos(t[k]?.midPrice); if (v) return v; } return null; };
  const v = c.variants || {};
  return {
    at: Date.now(),
    src: m.updated || t.updated || null,
    vr: [v.normal && 'n', v.holo && 'h', v.reverse && 'r'].filter(Boolean).join(''),
    usd: { n: tp('normal', 'unlimited', '1st-edition'), h: tp('holofoil', 'unlimited-holofoil', '1st-edition-holofoil'), r: tp('reverse-holofoil') },
    eur: v.normal
      ? { n: pos(m.trend) ?? pos(m.avg), h: v.holo && !v.reverse ? pos(m['trend-holo']) : null, r: v.reverse ? pos(m['trend-holo']) : null }
      : { n: null, h: pos(m.trend) ?? pos(m.avg), r: v.reverse ? pos(m['trend-holo']) : null },
    a30: pos(m.avg30), tr: pos(m.trend),
  };
}
async function fetchPrice(id, maxAge = 6 * HOUR) {
  const old = prices.cards[id]; if (old && Date.now() - old.at < maxAge) return old;
  const u = encodeURIComponent(id), c = await getJson(`${API}/en/cards/${u}`) || await getJson(`${API}/es/cards/${u}`);
  if (c) { prices.cards[id] = readPrice(c); clearTimeout(saveT); saveT = setTimeout(() => kvSet('prices', { ...prices, busy: false }), 500); }
  return prices.cards[id] || null;
}
let saveT, more = false;
async function loadPrices(maxAge = 6 * HOUR) {
  if (prices.busy) { more = true; return; }
  const ids = new Set();
  for (const r of recs.values()) if (!r.del) for (const l of [...(r.lines || []), ...(r.out || []), ...(r.in || [])]) if (l.c) ids.add(l.c);
  const due = [...ids].filter(id => Date.now() - (prices.cards[id]?.at || 0) > maxAge);
  const fx = !prices.fx || Date.now() - prices.fxAt > maxAge;
  if (!due.length && !fx) return;
  prices.busy = true; let bad = 0;
  if (fx) try { const r = (await getJson('https://open.er-api.com/v6/latest/USD')).rates; prices.fx = { USD: 1, EUR: r.EUR, CLP: r.CLP }; prices.fxAt = Date.now(); } catch {}
  softRender();
  await Promise.all(Array.from({ length: 6 }, async () => { while (due.length) await fetchPrice(due.shift(), maxAge).catch(() => { bad++; }); }));
  prices.busy = false; kvSet('prices', prices); softRender();
  if (more) { more = false; loadPrices(); }
  return bad;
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
let sets = [], cards = [], byId = new Map(), bySet = new Map(), catAt = 0;
function useCatalog(c) {
  catAt = c.at;
  sets = c.sets.map(([id, en, es, n, ab, p]) => ({ id, en, es, n, ab, p }));
  byId = new Map(); bySet = new Map();
  cards = c.cards.map(([s, l, en, es, f]) => {
    const set = sets[s], num = norm(l).replace(/^0+(?=.)/, '');
    const o = { id: set.id + '-' + l, s, set, l, num, en, es: es || en, f, hay: ' ' + norm(`${en} ${es || ''} ${set.ab} ${set.id} ${set.es} ${set.en}`), nm: norm(en) + '|' + norm(es || en) };
    byId.set(o.id, o); if (set.ab) bySet.set(set.ab.toLowerCase() + ' ' + num, o); bySet.set(set.id.toLowerCase() + ' ' + num, o);
    return o;
  });
}
async function loadCatalog() {
  try { const c = await getJson('catalog.json'); if (c && c.at !== catAt) { useCatalog(c); kvSet('catalog', c); stockMemo = null; softRender(); search(); } } catch {}
}
function find(q, owned, max = 40) {
  const toks = norm(q).split(/\s+/).filter(Boolean);
  if (!toks.length) return [];
  let num = null, total = null; const words = [];
  for (const t of toks) {
    const m = t.match(/^([a-z]*\d+[a-z]?)\/([a-z]*\d+)$/);
    if (m) { num = m[1].replace(/^0+(?=.)/, ''); total = +m[2].replace(/\D/g, ''); } else words.push(t);
  }
  const st = stock(), out = [];
  for (const c of cards) {
    if (owned && !st.has(c.id)) continue;
    if (num !== null && (c.num !== num || (total && c.set.n !== total))) continue;
    let score = c.s / 1000 + (st.has(c.id) ? 3 : 0), ok = true;
    for (const w of words) {
      if (c.num === w.replace(/^0+(?=.)/, '')) score += 6;
      else if (c.nm.startsWith(w) || c.nm.includes('|' + w)) score += 4;
      else if (c.hay.includes(' ' + w)) score += 1;
      else if (w.length > 2 && c.nm.includes(w)) score += .5;
      else { ok = false; break; }
    }
    if (ok) out.push([score, c]);
  }
  return out.sort((a, b) => b[0] - a[0]).slice(0, max).map(x => x[1]);
}
const nameOf = c => byId.get(c)?.es || c;
const setLine = id => { const c = byId.get(id); return c ? `${c.set.es} · ${c.l}${c.set.n ? '/' + c.set.n : ''}` : ''; };
function pic(id, hi) {
  const c = byId.get(id);
  if (!c || !c.f || !c.set.p) return `<div class="pic"><div class="ph">${esc(nameOf(id))}</div></div>`;
  const u = `https://assets.tcgdex.net/${c.f & 2 ? 'es' : 'en'}/${c.set.p}/${c.l}/${hi ? 'high' : 'low'}.webp`;
  return `<div class="pic"><img loading="lazy" src="${esc(u)}" alt=""></div>`;
}

/* ---------- stock y precios ---------- */
let stockMemo = null;
const vk = l => l.v || '';
function stock(skip) { // Map cartaId -> {total, '':n, h:n, r:n}
  if (!skip && stockMemo) return stockMemo;
  const m = new Map();
  const add = (l, sg) => { let o = m.get(l.c); if (!o) m.set(l.c, o = { total: 0 }); o[vk(l)] = (o[vk(l)] || 0) + sg * l.q; o.total += sg * l.q; };
  for (const r of all('mov')) { if (r.id === skip) continue; (r.in || []).forEach(l => add(l, 1)); (r.out || []).forEach(l => add(l, -1)); }
  for (const [k, o] of m) if (!o.total && !o[''] && !o.h && !o.r) m.delete(k);
  if (!skip) stockMemo = m;
  return m;
}
const have = (c, v, skip) => stock(skip).get(c)?.[v || ''] || 0;
const conf = () => recs.get('settings') || { id: 'settings', type: 'set', cur: 'CLP', src: 'usd' };
function convert(x, from, to = conf().cur) {
  if (x == null || from === to) return x ?? null;
  const f = prices.fx; return f?.[from] && f?.[to] ? x / f[from] * f[to] : null;
}
function price(c, v) {
  const p = prices.cards[c]; if (!p) return null;
  const pick = o => (v === 'h' ? o.h : v === 'r' ? o.r : o.n ?? o.h ?? o.r);
  const a = conf().src === 'eur' ? ['eur', 'usd'] : ['usd', 'eur'];
  for (const s of a) { const x = pick(p[s]); if (x != null) return convert(x, s.toUpperCase()); }
  return null;
}
const money = (x, cur = conf().cur) => x == null ? '—' : new Intl.NumberFormat('es-CL', { style: 'currency', currency: cur, maximumFractionDigits: cur === 'CLP' ? 0 : 2 }).format(x || 0);
const value = lines => (lines || []).reduce((s, l) => s + (price(l.c, l.v) || 0) * l.q, 0);
const signed = r => convert(r.cash || 0, r.cur || 'CLP') || 0;

/* agrega o quita unidades; junta toques seguidos en un solo registro */
let lastTap = null;
function tap(c, v, d) {
  if (d < 0 && have(c, v) <= 0) return;
  const old = lastTap && recs.get(lastTap.id);
  const side = d > 0 ? 'in' : 'out';
  const r = old && !old.del && lastTap.k === c + v + side && Date.now() - lastTap.at < 60000
    ? { ...old, [side]: [{ c, v, q: old[side][0].q + 1 }] }
    : { id: uid(), type: 'mov', kind: 'add', date: today(), in: [], out: [], [side]: [{ c, v, q: 1 }] };
  lastTap = { id: r.id, k: c + v + side, at: Date.now() };
  put(r, `${d > 0 ? '+' : '−'}${r[side][0].q} ${nameOf(c)}`);
}

/* ---------- vistas ---------- */
let tab = ls.get('tab') || 'cards', sort = 'value', setF = '', limit = 120;
const g = { deck: ls.get('gdeck') || '', opp: '', first: null };
function softRender() { const a = document.activeElement; if (a && $('#main').contains(a) && /INPUT|SELECT/.test(a.tagName)) return; render(); }
function render() {
  for (const b of document.querySelectorAll('#nav button')) b.classList.toggle('on', b.dataset.v === tab);
  $('#main').innerHTML = (!key ? '<div class="note"><span>Por ahora se guarda solo en este equipo.</span><button class="pri" data-a="connect">Conectar</button></div>' : problem ? `<div class="note"><span>${esc(problem)}</span><button data-a="connect">Revisar</button></div>` : online === false ? '<p class="dim">Sin conexión. Lo que marques se guarda aquí y se envía al volver.</p>' : '') + VIEWS[tab]();
}
const empty = (t, btn) => `<div class="empty"><p>${t}</p>${btn || ''}</div>`;
const VIEWS = {
  cards() {
    const items = [];
    for (const [c, o] of stock()) for (const v of ['', 'h', 'r']) if (o[v]) items.push({ c, v, q: o[v], p: price(c, v) });
    const total = items.reduce((s, i) => s + (i.p || 0) * i.q, 0), n = items.reduce((s, i) => s + i.q, 0), miss = items.filter(i => i.p == null).length;
    if (!n && !items.length) return empty(cards.length ? 'Busca tu primera carta arriba. El número impreso es lo más rápido, por ejemplo 125/197. Toca + por cada copia.' : 'Cargando el catálogo de cartas. La primera vez tarda cerca de un minuto.', '<button data-a="paste">Pegar una lista</button>');
    const mine = [...new Set(items.map(i => byId.get(i.c)?.s).filter(x => x != null))].sort((a, b) => b - a);
    let list = setF === '' ? items : items.filter(i => byId.get(i.c)?.s === +setF);
    const by = { value: (a, b) => (b.p || 0) - (a.p || 0), name: (a, b) => nameOf(a.c).localeCompare(nameOf(b.c)), set: (a, b) => (byId.get(b.c)?.s - byId.get(a.c)?.s) || (parseInt(byId.get(a.c)?.num) - parseInt(byId.get(b.c)?.num)), qty: (a, b) => b.q - a.q };
    list.sort(by[sort]);
    const last = Math.max(0, ...items.map(i => prices.cards[i.c]?.at || 0));
    return `<div class="sum"><h1 class="num">${money(total)}</h1><p>${n} cartas, ${items.length} distintas<br><span class="dim">${last ? 'Precios del ' + new Date(last).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Buscando precios'}${miss ? ` · ${miss} sin precio` : ''}</span></p></div>
    <div class="tools"><select id="sort" aria-label="Ordenar">${[['value', 'Más caras'], ['name', 'Nombre'], ['set', 'Expansión'], ['qty', 'Cantidad']].map(([k, t]) => `<option value="${k}"${k === sort ? ' selected' : ''}>${t}</option>`).join('')}</select>
    <select id="setf" aria-label="Expansión"><option value="">Todas las expansiones</option>${mine.map(s => `<option value="${s}"${String(s) === setF ? ' selected' : ''}>${esc(sets[s].es)}</option>`).join('')}</select>
    <button data-a="refresh">${prices.busy ? 'Actualizando' : 'Actualizar precios'}</button><button data-a="paste">Pegar lista</button></div>
    <div class="grid">${list.slice(0, limit).map(i => `<button class="card" data-a="card" data-c="${esc(i.c)}">${pic(i.c)}<span class="q num">${i.q}</span><strong>${esc(nameOf(i.c))}</strong><span class="dim num">${money(i.p)}${i.v ? ' · ' + VAR[i.v] : ''}</span></button>`).join('')}</div>
    ${list.length > limit ? `<div class="tools"><button data-a="more">Mostrar más</button></div>` : ''}`;
  },
  movs() {
    const l = all('mov').sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    const mon = today().slice(0, 7), sum = f => l.filter(f).reduce((s, r) => s + signed(r), 0);
    const head = `<div class="two"><button class="pri" data-a="mov" data-v="sale">Vender</button><button class="pri" data-a="mov" data-v="trade">Cambiar</button><button class="pri" data-a="mov" data-v="buy">Comprar</button></div>`;
    if (!l.length) return head + '<br>' + empty('Aquí quedan tus ventas, cambios y compras. El stock se ajusta solo.');
    return `<div class="sum"><h1 class="num">${money(sum(r => r.kind === 'sale' && r.date.startsWith(mon)))}</h1><p>vendido este mes<br><span class="dim num">Ventas ${money(sum(r => r.kind === 'sale'))} · Compras ${money(-sum(r => r.kind === 'buy'))} en total</span></p></div>${head}
    <h2>Historial</h2>${l.slice(0, limit).map(r => {
      const d = (ls, s) => (ls || []).map(x => `${s}${x.q} ${nameOf(x.c)}`).join(', ');
      return `<div class="row"><span class="tag">${KIND[r.kind]}</span><button class="t" data-a="movedit" data-id="${esc(r.id)}">${esc([d(r.out, '−'), d(r.in, '+')].filter(Boolean).join(' / ') || 'Sin cartas')}<small>${esc(fecha(r.date))}${r.note ? ' · ' + esc(r.note) : ''}</small></button><b class="num ${r.cash > 0 ? 'win' : ''}">${r.cash ? money(r.cash, r.cur) : ''}</b></div>`;
    }).join('')}${l.length > limit ? '<div class="tools"><button data-a="more">Mostrar más</button></div>' : ''}`;
  },
  decks() {
    const l = all('deck').sort((a, b) => a.name.localeCompare(b.name));
    return `<div class="tools"><button class="pri" data-a="deck" data-id="">Nuevo mazo</button></div>${l.length ? `<div class="decks">${l.map(d => {
      const s = deckStat(d), r = tally(all('game').filter(x => x.deck === d.id));
      return `<button class="deck" data-a="deck" data-id="${esc(d.id)}"><strong>${esc(d.name)}</strong><span>${s.n} cartas · ${money(s.val)}</span><span>${s.miss ? `Te faltan ${s.miss} · ${money(s.cost)}` : s.n ? 'Lo tienes completo' : 'Sin cartas todavía'}</span>${r.n ? `<span>${r.w}G ${r.l}P ${r.t}E · ${r.pct}% ganadas</span>${meter(r)}` : '<span class="dim">Sin partidas</span>'}</button>`;
    }).join('')}</div>` : empty('Crea un mazo pegando la lista de Pokémon TCG Live, o carta por carta. Verás qué te falta y cuánto cuesta.')}`;
  },
  games() {
    const decks = all('deck').sort((a, b) => a.name.localeCompare(b.name)), games = all('game').sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    if (!decks.length) return empty('Para marcar partidas, crea primero un mazo. Basta con el nombre.', '<button class="pri" data-a="deck" data-id="">Nuevo mazo</button>');
    if (!decks.some(d => d.id === g.deck)) g.deck = decks[0].id;
    const seen = new Map(); for (const x of games) seen.set(x.opp, (seen.get(x.opp) || 0) + 1);
    const opps = [...seen].filter(x => x[0]).sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]);
    const mine = games.filter(x => x.deck === g.deck), t = tally(mine), vs = new Map();
    for (const x of mine) { const k = x.opp || 'Sin anotar'; if (!vs.has(k)) vs.set(k, []); vs.get(k).push(x); }
    const turn = f => { const r = tally(mine.filter(x => x.first === f)); return r.n ? `${r.pct}% (${r.n})` : '—'; };
    return `<div class="log"><div class="chips" aria-label="Mi mazo">${decks.map(d => `<button data-a="gdeck" data-id="${esc(d.id)}" class="${d.id === g.deck ? 'on' : ''}">${esc(d.name)}</button>`).join('')}</div>
    <label>Mazo rival<input id="opp" value="${esc(g.opp)}" placeholder="Escribe o toca uno" autocomplete="off"></label>
    ${opps.length ? `<div class="chips">${opps.map(o => `<button data-a="opp" data-v="${esc(o)}" class="${o === g.opp ? 'on' : ''}">${esc(o)}</button>`).join('')}</div>` : ''}
    <div class="seg"><button data-a="first" data-v="1" class="${g.first === true ? 'on' : ''}">Partí primero</button><button data-a="first" data-v="0" class="${g.first === false ? 'on' : ''}">Partí segundo</button></div>
    <div class="res"><button class="w" data-a="game" data-v="W">Gané</button><button class="l" data-a="game" data-v="L">Perdí</button><button class="d" data-a="game" data-v="T">Empate</button></div></div>
    <div class="cols"><section><h2>${esc(recs.get(g.deck).name)}</h2>${t.n ? `<div class="sum"><h1 class="num">${t.pct}%</h1><p>${t.w} ganadas, ${t.l} perdidas, ${t.t} empates<br><span class="dim">Partiendo primero ${turn(true)} · segundo ${turn(false)}</span></p></div>${[...vs].sort((a, b) => b[1].length - a[1].length).map(([k, x]) => { const r = tally(x); return `<div class="row"><div class="t">${esc(k)}${meter(r)}</div><span class="num">${r.w}-${r.l}-${r.t}</span><b class="num">${r.pct}%</b></div>`; }).join('')}` : '<p class="dim">Todavía no hay partidas con este mazo.</p>'}</section>
    <section><h2>Últimas partidas</h2>${games.slice(0, 30).map(x => `<div class="row"><span class="tag ${x.res === 'W' ? 'win' : x.res === 'L' ? 'loss' : ''}">${{ W: 'Ganada', L: 'Perdida', T: 'Empate' }[x.res]}</span><button class="t" data-a="gedit" data-id="${esc(x.id)}">${esc(x.opp || 'Rival sin anotar')}<small>${esc(recs.get(x.deck)?.name || '')} · ${esc(fecha(x.date))}${x.note ? ' · ' + esc(x.note) : ''}</small></button></div>`).join('') || '<p class="dim">Nada por ahora.</p>'}</section></div>`;
  },
};
const fecha = d => new Date(d + 'T12:00').toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: d.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' });
function tally(l) { const w = l.filter(x => x.res === 'W').length, t = l.filter(x => x.res === 'T').length, n = l.length; return { w, t, n, l: n - w - t, pct: n ? Math.round(w / n * 100) : 0 }; }
const meter = r => `<div class="meter"><i style="width:${r.w / r.n * 100}%"></i><i style="width:${r.t / r.n * 100}%"></i></div>`;
function owned() { const m = new Map(); for (const [c, o] of stock()) { const k = byId.get(c)?.en || c; m.set(k, (m.get(k) || 0) + Math.max(0, o.total)); } return m; }
function deckStat(d) { // cuenta como tuya cualquier edición con el mismo nombre
  const own = owned(), need = new Map(); let n = 0, val = 0, miss = 0, cost = 0;
  for (const l of d.lines || []) {
    n += l.q; const p = l.c ? price(l.c, '') || 0 : 0; val += p * l.q;
    const k = l.c ? byId.get(l.c)?.en || l.c : null, left = k ? own.get(k) || 0 : 0, use = Math.min(left, l.q);
    if (k) own.set(k, left - use);
    l.c && need.set(l.c, l.q - use); if (l.c) { miss += l.q - use; cost += (l.q - use) * p; }
  }
  return { n, val, miss, cost, need };
}

/* ---------- hojas ---------- */
let cur = null; // qué muestra la hoja: {k:'card'|'mov'|'deck'...}
function sheet(html) { const d = $('#sheet'), y = d.scrollTop, was = d.open; $('#body').innerHTML = html; if (!was) d.showModal(); d.scrollTop = was ? y : 0; }
function close() { cur = null; $('#sheet').close(); }
const head = t => `<div class="head"><h1>${esc(t)}</h1><button data-a="close">Cerrar</button></div>`;
const stepper = (a, q, x = '') => `<div class="step"><button data-a="${a}" data-d="-1" ${x} aria-label="Quitar una">−</button><b class="num">${q}</b><button data-a="${a}" data-d="1" ${x} aria-label="Agregar una">+</button></div>`;

function drawCard() {
  const id = cur.c, c = byId.get(id), p = prices.cards[id], o = stock().get(id) || {};
  const vs = ['', 'h', 'r'].filter(v => v === '' || o[v] || !p || (v === 'h' ? p.vr.includes('n') && p.vr.includes('h') : p.vr.includes('r')));
  const ch = p?.tr && p?.a30 ? Math.round((p.tr / p.a30 - 1) * 100) : null;
  sheet(`${head(nameOf(id))}<div class="big">${pic(id, 1)}<div><p>${esc(setLine(id))}</p>${c && c.es !== c.en ? `<p class="dim">${esc(c.en)}</p>` : ''}<h1 class="num" style="font-size:32px;margin-top:8px">${money(price(id, ''))}</h1>
  <p class="dim num">TCGplayer ${p ? money(p.usd.n ?? p.usd.h ?? p.usd.r, 'USD') : '—'}<br>Cardmarket ${p ? money(p.eur.n ?? p.eur.h ?? p.eur.r, 'EUR') : '—'}${ch !== null ? `<br>${ch > 0 ? 'Subió' : ch < 0 ? 'Bajó' : 'Igual,'} ${Math.abs(ch)}% frente a 30 días` : ''}</p></div></div>
  <div>${vs.map(v => `<div class="row"><div class="t">${VAR[v]}<small class="num">${money(price(id, v))}</small></div>${stepper('tap', o[v] || 0, `data-c="${esc(id)}" data-v="${v}"`)}</div>`).join('')}</div>
  <div class="two"><button class="pri" data-a="mov" data-v="sale" data-c="${esc(id)}">Vender</button><button data-a="mov" data-v="trade" data-c="${esc(id)}">Cambiar</button></div>
  ${all('deck').length ? `<div class="chips">${all('deck').map(d => `<button data-a="todeck" data-id="${esc(d.id)}" data-c="${esc(id)}">+ ${esc(d.name)}</button>`).join('')}</div>` : ''}`);
}
async function openCard(id) {
  cur = { k: 'card', c: id }; drawCard();
  try { await fetchPrice(id); if (cur?.c === id) drawCard(); } catch {}
}
function openMov(r) { cur = { k: 'mov', r: { cash: null, note: '', date: today(), cur: conf().cur, in: [], out: [], ...structuredClone(r) }, q: { in: '', out: '' } }; if (cur.r.cash != null) cur.auto = false; else cur.auto = true; drawMov(); }
function drawMov() {
  const { r } = cur, sale = r.kind === 'sale', side = (s, t) => `<div class="side"><h3><span>${t}</span><span class="num">${money(value(r[s]))}</span></h3>
    ${r[s].map((l, i) => `<div class="row">${pic(l.c)}<div class="t">${esc(nameOf(l.c))}<small class="num">${VAR[vk(l)]} · ${money(price(l.c, l.v))}</small></div>${stepper('line', l.q, `data-s="${s}" data-i="${i}"`)}</div>`).join('')}
    <input data-pick="${s}" value="${esc(cur.q[s])}" placeholder="${s === 'out' ? 'Buscar en mis cartas' : 'Buscar carta'}" aria-label="Buscar carta" autocomplete="off"><div id="pick-${s}">${picks(s)}</div></div>`;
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
function resultRow(c, a, x = '') { const n = stock().get(c.id)?.total; return `<div class="row">${pic(c.id)}<button class="t" data-a="${a}" data-c="${esc(c.id)}" ${x}>${esc(c.es)}<small>${esc(setLine(c.id))}${n ? ` · tienes ${n}` : ''}</small></button>`; }
function picks(s) {
  const q = cur.q[s]; if (!q) return '';
  if (s === 'out') {
    const st = stock(cur.r.id), rows = [];
    for (const c of find(q, !recs.has(cur.r.id), 12)) for (const v of ['', 'h', 'r']) if ((st.get(c.id)?.[v] || 0) > 0) rows.push(resultRow(c, 'pick', `data-s="out" data-v="${v}"`) + `<span class="dim">${VAR[v]}</span></div>`);
    return rows.join('') || '<p class="dim">No tienes cartas que coincidan.</p>';
  }
  return find(q, false, 12).map(c => resultRow(c, 'pick', 'data-s="in" data-v=""') + `<button class="plus" data-a="pick" data-s="in" data-v="r" data-c="${esc(c.id)}" aria-label="Agregar reverse">R</button></div>`).join('') || '<p class="dim">Sin resultados.</p>';
}
function addLine(list, c, v, d, max = Infinity) { const l = list.find(x => x.c === c && vk(x) === v); if (l) l.q = Math.min(max, l.q + d); else if (d > 0 && max > 0) list.push({ c, v, q: 1 }); }

function openDeck(id) { cur = { k: 'deck', r: structuredClone(recs.get(id)) || { id: uid(), type: 'deck', name: '', lines: [] }, isNew: !recs.has(id), q: { in: '' } }; drawDeck(); }
function drawDeck() {
  const { r } = cur, s = deckStat(r);
  sheet(`${head(cur.isNew ? 'Nuevo mazo' : r.name)}<label>Nombre<input id="dname" value="${esc(r.name)}" placeholder="Ej.: Charizard ex" autocomplete="off"></label>
  <details${cur.isNew ? ' open' : ''}><summary>Pegar lista de Pokémon TCG Live</summary><textarea id="dlist" rows="6" aria-label="Lista" placeholder="4 Charmander OBF 26&#10;3 Charizard ex OBF 125"></textarea><button data-a="dimport">Usar esta lista</button></details>
  ${r.lines.length ? `<p><b>${s.n}/60 cartas</b> · ${money(s.val)}${s.miss ? ` · te faltan ${s.miss} (${money(s.cost)})` : ''}<br><span class="dim">Cuenta como tuya cualquier edición con el mismo nombre.</span></p>` : ''}
  <div class="side"><input data-pick="in" value="${esc(cur.q.in)}" placeholder="Agregar carta" aria-label="Agregar carta" autocomplete="off"><div id="pick-in">${picks('in')}</div>
  ${r.lines.map((l, i) => `<div class="row">${l.c ? pic(l.c) : ''}<div class="t">${esc(l.c ? nameOf(l.c) : l.n)}<small class="${s.need.get(l.c) ? 'loss' : ''}">${l.c ? (s.need.get(l.c) ? `Faltan ${s.need.get(l.c)} · ${money(price(l.c, ''))} c/u` : 'La tienes') : 'No está en el catálogo'}</small></div>${stepper('line', l.q, `data-s="lines" data-i="${i}"`)}</div>`).join('')}</div>
  <button class="pri" data-a="savedeck">Guardar mazo</button>${cur.isNew ? '' : '<button class="loss" data-a="del">Eliminar mazo</button>'}`);
}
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
    if (!c) c = exact(rest) || (code && exact(code[1])) || (/\d+\/\d+/.test(rest) ? find(rest, false, 1)[0] : null);
    if (c) { const o = ok.find(l => l.c === c.id); if (o) o.q += q; else ok.push({ c: c.id, q }); } else { ok.push({ n: rest, q }); bad.push(rest); }
  }
  return { ok, bad };
}
function exact(n) { const k = norm(n).replace(/^basic /, ''); let r = null; for (const c of cards) { const a = norm(c.en).replace(/^basic /, ''); if ((a === k || norm(c.es) === k) && (!r || c.s >= r.s)) r = c; } return r; }

async function openSettings() {
  cur = { k: 'set' }; const c = conf(), pend = [...recs.values()].filter(r => r.dirty).length;
  sheet(`${head('Ajustes')}<div id="pair"></div>
  <div class="two"><label>Moneda<select id="cur">${['CLP', 'USD', 'EUR'].map(x => `<option${x === c.cur ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
  <label>Precio de referencia<select id="src"><option value="usd">TCGplayer (EE. UU.)</option><option value="eur"${c.src === 'eur' ? ' selected' : ''}>Cardmarket (Europa)</option></select></label></div>
  <p class="dim">Si una fuente no tiene la carta, se usa la otra. Son precios de mercado de TCGdex, no de tiendas chilenas.</p>
  <div class="two"><button data-a="paste">Pegar lista de cartas</button><button data-a="csv">Exportar a Excel (CSV)</button><button data-a="json">Descargar respaldo</button></div>
  <p class="dim">${!key ? 'Este equipo no está conectado.' : problem ? esc(problem) : online === false ? 'Sin conexión.' : pend ? pend + ' cambios por enviar.' : 'Todo sincronizado.'}</p>${key ? '<button data-a="connect">Cambiar la clave</button><button class="loss" data-a="forget">Desconectar este equipo</button>' : ''}`);
  if (key) drawPair(); else $('#pair').innerHTML = '<button class="pri" style="width:100%" data-a="connect">Conectar tus equipos</button>';
}
function drawPair() { // el QR lleva la clave en el #, que nunca se envía al servidor
  const q = qrcode(0, 'M'); q.addData(location.origin + location.pathname + '#k=' + key); q.make();
  $('#pair').innerHTML = `<div style="display:grid;gap:10px"><h2 style="margin:0">Abrir en otro equipo</h2><p>Escanea este código con el celular. Después usa Compartir y Agregar a inicio. No lo compartas: da acceso a tu colección.</p><div id="qr">${q.createSvgTag({ scalable: true, margin: 0 })}</div></div>`;
}
function download(name, type, txt) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

/* ---------- eventos ---------- */
let sel = 0, found = [];
function search() {
  const q = $('#q').value.trim(), box = $('#results');
  box.hidden = !q; if (!q) return;
  found = find(q); sel = Math.min(sel, Math.max(0, found.length - 1));
  box.innerHTML = found.map((c, i) => resultRow(c, 'card').replace('class="row"', `class="row${i === sel ? ' sel' : ''}"`) + `<button class="plus" data-a="tap" data-d="1" data-v="r" data-c="${esc(c.id)}" aria-label="Agregar reverse">R</button><button class="plus pri" data-a="tap" data-d="1" data-v="" data-c="${esc(c.id)}" aria-label="Agregar una">+</button></div>`).join('') || `<p style="padding:12px">${cards.length ? 'No encontré esa carta. Prueba con el número impreso, como 125/197.' : 'Cargando el catálogo.'}</p>`;
}
const redraw = () => { if (cur?.k === 'mov') drawMov(); else if (cur?.k === 'deck') drawDeck(); else if (cur?.k === 'card') drawCard(); };
const pull = () => { // conserva lo escrito antes de redibujar
  if (cur?.k === 'mov') { const r = cur.r; r.date = $('#date').value || today(); r.note = $('#note').value; if ($('#cash') && !cur.auto) r.cash = Math.abs(+$('#cash').value || 0) * (r.kind === 'sale' ? 1 : r.kind === 'buy' ? -1 : cur.sign ?? +$('#sign').value); }
  if (cur?.k === 'deck') cur.r.name = $('#dname').value;
};
const ACT = {
  tab: e => { tab = e.v; ls.set('tab', tab); limit = 120; $('#q').value = ''; search(); render(); scrollTo(0, 0); },
  close, settings: openSettings, more: () => { limit += 240; render(); },
  tap: e => { tap(e.c, e.v, +e.d); if (cur?.k === 'card') drawCard(); search(); },
  card: e => openCard(e.c),
  refresh: async () => { toast('Actualizando precios'); const bad = await loadPrices(10 * 60e3); toast(bad ? `${bad} cartas no se pudieron actualizar` : 'Precios al día'); },
  connect: needKey,
  mov: e => { const l = e.c && ['', 'h', 'r'].find(v => have(e.c, v) > 0); openMov({ id: uid(), type: 'mov', kind: e.v, out: l !== undefined && e.c ? [{ c: e.c, v: l, q: 1 }] : [] }); },
  movedit: e => openMov(recs.get(e.id)),
  kind: e => { pull(); cur.r.kind = e.v; cur.auto = true; cur.sign = undefined; if (e.v === 'sale') cur.r.in = []; if (e.v === 'buy') cur.r.out = []; drawMov(); },
  pick: e => {
    pull(); cur.q[e.s] = '';
    if (cur.k === 'deck') addLine(cur.r.lines, e.c, '', 1); else addLine(cur.r[e.s], e.c, e.v, 1, e.s === 'out' ? have(e.c, e.v, cur.r.id) : Infinity);
    redraw(); $(`[data-pick=${e.s}]`)?.focus();
    if (!prices.cards[e.c]) { const now = cur; fetchPrice(e.c).then(() => { if (cur === now && !cur.q[e.s]) { pull(); redraw(); $(`[data-pick=${e.s}]`)?.focus(); } }).catch(() => {}); }
  },
  line: e => { pull(); const l = cur.r[e.s], x = l[+e.i]; x.q += +e.d; if (e.s === 'out') x.q = Math.min(x.q, have(x.c, x.v, cur.r.id)); if (x.q <= 0) l.splice(+e.i, 1); redraw(); },
  savemov: () => { pull(); const r = cur.r; if (!r.in.length && !r.out.length) return toast('Agrega al menos una carta'); close(); put(r, `${r.kind === 'add' ? 'Ajuste' : KIND[r.kind]} guardado`.replace(/(Venta|Compra) guardado/, '$1 guardada')); },
  del: () => { const r = recs.get(cur.r.id); close(); put({ ...r, del: 1 }, 'Eliminado'); },
  deck: e => openDeck(e.id),
  dimport: () => { pull(); const { ok, bad } = parseList($('#dlist').value); if (!ok.length) return toast('No encontré cartas en esa lista'); cur.r.lines = ok; drawDeck(); if (bad.length) toast(`${bad.length} sin reconocer: ${bad[0]}`); },
  savedeck: () => { pull(); const r = cur.r; if (!r.name.trim()) { toast('Ponle un nombre'); return $('#dname').focus(); } r.name = r.name.trim(); if (cur.isNew) { g.deck = r.id; ls.set('gdeck', r.id); } close(); put(r, 'Mazo guardado'); },
  todeck: e => { const d = structuredClone(recs.get(e.id)); addLine(d.lines, e.c, '', 1); put(d, `Agregada a ${d.name}`); },
  gdeck: e => { g.deck = e.id; ls.set('gdeck', e.id); render(); },
  opp: e => { g.opp = g.opp === e.v ? '' : e.v; render(); },
  first: e => { const v = e.v === '1'; g.first = g.first === v ? null : v; render(); },
  game: e => {
    const typed = g.opp.trim(), known = all('game').find(x => norm(x.opp) === norm(typed));
    const r = { id: uid(), type: 'game', deck: g.deck, opp: known?.opp || typed, res: e.v, first: g.first, date: today(), note: '' };
    g.first = null; g.opp = ''; document.activeElement?.blur(); put(r, `${{ W: 'Ganada', L: 'Perdida', T: 'Empate' }[e.v]}${r.opp ? ' contra ' + r.opp : ''}`);
  },
  gedit: e => {
    const x = recs.get(e.id); cur = { k: 'game', r: x };
    sheet(`${head('Editar partida')}<label>Mazo rival<input id="eopp" value="${esc(x.opp)}"></label><div class="two"><label>Resultado<select id="eres">${[['W', 'Ganada'], ['L', 'Perdida'], ['T', 'Empate']].map(([k, t]) => `<option value="${k}"${k === x.res ? ' selected' : ''}>${t}</option>`).join('')}</select></label><label>Turno<select id="efirst"><option value="">Sin anotar</option><option value="1"${x.first === true ? ' selected' : ''}>Primero</option><option value="0"${x.first === false ? ' selected' : ''}>Segundo</option></select></label><label>Fecha<input id="edate" type="date" value="${esc(x.date)}"></label></div><label>Nota<input id="enote" value="${esc(x.note)}"></label><button class="pri" data-a="savegame">Guardar</button><button class="loss" data-a="del">Eliminar partida</button>`);
  },
  savegame: () => { const f = $('#efirst').value, r = { ...cur.r, opp: $('#eopp').value.trim(), res: $('#eres').value, first: f === '' ? null : f === '1', date: $('#edate').value || today(), note: $('#enote').value }; close(); put(r, 'Partida guardada'); },
  paste: () => { cur = { k: 'paste' }; sheet(`${head('Pegar lista de cartas')}<p>Una carta por línea, con la cantidad adelante. Sirve el código del set o el número impreso.</p><textarea id="plist" rows="10" aria-label="Lista" placeholder="2 Charizard ex OBF 125&#10;1 Pikachu 063/193"></textarea><button class="pri" data-a="dopaste">Agregar a mi colección</button>`); },
  dopaste: () => {
    const { ok, bad } = parseList($('#plist').value), good = ok.filter(l => l.c).map(l => ({ c: l.c, v: '', q: l.q }));
    if (!good.length) return toast('No reconocí ninguna carta');
    const put1 = () => put({ id: uid(), type: 'mov', kind: 'add', date: today(), in: good, out: [], note: 'Lista pegada' }, `${good.reduce((s, l) => s + l.q, 0)} cartas agregadas${bad.length ? `, ${bad.length} líneas sin reconocer` : ''}`);
    if (bad.length) $('#plist').value = bad.map(b => '1 ' + b).join('\n'); else close();
    put1();
  },
  csv: () => { const q = x => { x = String(x ?? ''); if (/^[=+@-]/.test(x)) x = "'" + x; return `"${x.replace(/"/g, '""')}"`; }; const rows = [['Carta', 'Nombre inglés', 'Expansión', 'Número', 'Versión', 'Cantidad', 'Precio ' + conf().cur]]; for (const [c, o] of stock()) for (const v of ['', 'h', 'r']) if (o[v]) { const k = byId.get(c); rows.push([nameOf(c), k?.en, k?.set.es, k?.l, VAR[v], o[v], price(c, v)?.toFixed(conf().cur === 'CLP' ? 0 : 2)]); } download(`cartas-${today()}.csv`, 'text/csv', '\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n')); },
  json: () => download(`respaldo-${today()}.json`, 'application/json', JSON.stringify([...recs.values()])),
  savekey: async () => {
    const k = $('#key').value.trim(); if (!k) return toast('Pega la clave');
    key = k; etag = sha = ''; wait = 0; problem = ''; ls.set('key', key); if (location.hash) history.replaceState(null, '', location.pathname);
    toast('Conectando'); await sync();
    if (online) { close(); toast('Conectado'); openSettings(); } else toast(problem || 'Sin conexión. Se reintentará solo.');
  },
  forget: () => { key = ''; problem = ''; online = null; ls.set('key', ''); if (location.hash) history.replaceState(null, '', location.pathname); close(); render(); toast('Equipo desconectado. Tus cartas siguen aquí.'); },
  undo: () => { const f = undo; undo = null; $('#toast').hidden = true; f?.(); if (cur?.k === 'card') drawCard(); search(); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b) return ACT[b.dataset.a]?.(b.dataset);
  if (e.target.id === 'sheet') close();
  else if (!e.target.closest('header') && $('#q').value && !e.target.closest('dialog')) { $('#q').value = ''; search(); }
});
addEventListener('online', () => { wait = 0; sync(); });
$('#sheet').addEventListener('close', () => { if (!$('#sheet').open) cur = null; }); // el evento llega tarde: puede haber otra hoja ya abierta
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { sel = 0; search(); }
  else if (t.dataset.pick) { cur.q[t.dataset.pick] = t.value; $('#pick-' + t.dataset.pick).innerHTML = picks(t.dataset.pick); }
  else if (t.id === 'cash') cur.auto = false;
  else if (t.id === 'opp') { g.opp = t.value; for (const b of document.querySelectorAll('[data-a=opp]')) { b.classList.toggle('on', norm(b.dataset.v) === norm(t.value)); b.hidden = !norm(b.dataset.v).includes(norm(t.value)); } }
});
document.addEventListener('change', e => {
  const { id, value: v } = e.target;
  if (id === 'sort') { sort = v; render(); }
  if (id === 'setf') { setF = v; render(); }
  if (id === 'sign') { cur.sign = +v; cur.auto = false; pull(); drawMov(); }
  if (id === 'cash') { pull(); if (cur.r.kind === 'trade') drawMov(); }
  if (id === 'cur' || id === 'src') put({ ...conf(), [id]: v });
});
document.addEventListener('keydown', e => {
  const q = $('#q');
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); q.select(); }
  if (e.target === q) {
    if (e.key === 'Enter' && found[sel] && q.value.trim()) { e.preventDefault(); tap(found[sel].id, e.shiftKey ? 'r' : '', 1); search(); q.select(); }
    if (e.key === 'Escape') { q.value = ''; search(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, Math.min(found.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1))); search(); $('#results .sel')?.scrollIntoView({ block: 'nearest' }); }
  } else if (e.key === 'Enter' && e.target.dataset?.pick) $('#pick-' + e.target.dataset.pick + ' [data-a=pick]')?.click();
});
document.addEventListener('error', e => { // sin imagen: muestra el nombre
  if (e.target.tagName === 'IMG') { const b = e.target.closest('[data-c]'); const d = document.createElement('div'); d.className = 'ph'; d.textContent = b ? nameOf(b.dataset.c) : ''; e.target.replaceWith(d); }
}, true);
let undo = null, toastT;
function toast(msg, fn) {
  const t = $('#toast'), host = $('#sheet').open ? $('#sheet') : document.body; host.append(t); // dentro del diálogo para quedar encima
  undo = fn || null; t.innerHTML = `<span>${esc(msg)}</span>${fn ? '<button data-a="undo">Deshacer</button>' : '<span></span>'}`; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 5000);
}

/* ---------- arranque ---------- */
async function boot2() { loadCatalog(); await sync(); loadPrices(); }
(async () => {
  idb = await openDb();
  for (const r of await readAll('recs')) recs.set(r.id, r);
  Object.assign(meta, await kvGet('meta')); prices = await kvGet('prices') || prices; prices.busy = false;
  const c = await kvGet('catalog'); if (c) useCatalog(c);
  render(); boot2();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
  setInterval(() => { if (!document.hidden && !wait) sync(); }, 15000);
  setInterval(() => { if (!document.hidden) loadPrices(); }, 10 * 60e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { sync(); loadPrices(); } });
})();
