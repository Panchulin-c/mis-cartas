// Los 30 mazos más jugados en los torneos en línea de Limitless (API pública y documentada: docs.limitlesstcg.com/developer). Corre después de catalogo.mjs.
// - docs/meta.json: { at, from, t: torneos, n: jugadores, decks: [{ id, name, c: carta de portada, n, w: % de partidas ganadas, src: [idTorneo, puesto, jugadores, fecha], l: [[idCarta, cantidad]] }], p: { idCarta: USD } }
// - live: lo mismo para los torneos presenciales oficiales, desde la base pública limitlesstcg.com: { at, from, t, n, decks: [{ id, name, c, s: % de los puntos, src: [idTorneo, puesto, jugadores, fecha, nombre], l }] }
// No se guardan nombres de jugadores.
import fs from 'node:fs';
const prev = fs.existsSync('docs/meta.json') ? JSON.parse(fs.readFileSync('docs/meta.json', 'utf8')) : { p: {} };
const OUT = 'docs/meta.json', DAYS = 14, MAX = 40, MIN = 48, TOP = 30; // la API permite 50 consultas cada 5 minutos
const get = async u => { const r = await fetch(u, { headers: { 'user-agent': 'mis-cartas/1.0 (uso personal)' }, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(r.status + ' ' + u); return r.json(); };
const pool = async (l, k, f) => { const q = [...l]; await Promise.all(Array.from({ length: k }, async () => { while (q.length) await f(q.shift()); })); };
const api = 'https://play.limitlesstcg.com/api/tournaments', nz = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(), bare = s => nz(s).replace(/^basic /, '');
const cat = JSON.parse(fs.readFileSync('docs/catalog.json', 'utf8')), byCode = new Map(), byName = new Map(), nameOf = new Map();
for (const c of cat.cards) { const s = cat.sets[c[0]]; if (/^(ja:|liga)/.test(s[0])) continue; const id = s[0] + '-' + c[1]; nameOf.set(id, c[2]); const k = `${s[4]} ${c[1].replace(/^0+(?=.)/, '')}`.toLowerCase(); (byCode.get(k) || byCode.set(k, []).get(k)).push(id); byName.set(bare(c[2]), id); }
const idOf = x => { const n = bare(x.name); return byCode.get(`${x.set} ${String(x.number).replace(/^0+(?=.)/, '')}`.toLowerCase())?.find(id => bare(nameOf.get(id)) === n) || byName.get(n) || null; };

// - docs/listas.json: { at, c: [idCarta], l: [[puesto, jugadores, fecha, carta, cantidad, carta, cantidad...]] } las mejores listas de cada mazo, para comparar
function saveLists(D) {
  const c = new Map(), l = [], no = id => c.get(id) ?? c.set(id, c.size).get(id);
  for (const d of [...D.values()].sort((a, b) => b.n - a.n).slice(0, 60)) { const seen = new Set(); for (const x of d.all.sort((a, b) => b.score - a.score)) { const k = JSON.stringify([...x.l].sort()); if (seen.has(k)) continue; seen.add(k); l.push([...x.src, ...x.l.flatMap(([id, q]) => [no(id), q])]); if (seen.size >= 16) break; } }
  fs.writeFileSync('docs/listas.json', JSON.stringify({ at: TODAY, c: [...c.keys()], l })); console.log(`Listas para comparar: ${l.length}`);
}
async function online() {
const since = Date.now() - DAYS * 864e5;
const list = (await get(`${api}?game=PTCG&format=STANDARD&limit=300`)).filter(t => t.format === 'STANDARD' && t.players >= MIN && +new Date(t.date) > since && +new Date(t.date) < Date.now() - 6 * 36e5).sort((a, b) => b.players - a.players).slice(0, MAX);
const D = new Map(); let total = 0, used = 0, unknown = new Set();
await pool(list, 4, async t => {
  const s = await get(`${api}/${t.id}/standings`).catch(e => (console.log(e.message), [])); let k = 0;
  for (const p of s) {
    if (!p.deck?.id || p.deck.id === 'other' || !p.record) continue; k++;
    const d = D.get(p.deck.id) || D.set(p.deck.id, { id: p.deck.id, name: p.deck.name, ic: p.deck.icons?.[0] || '', n: 0, w: 0, g: 0, best: null, all: [] }).get(p.deck.id), r = p.record;
    d.n++; d.w += r.wins; d.g += r.wins + r.losses + r.ties;
    if (!p.decklist || !p.placing) continue; const l = new Map(); let q = 0, ok = true;
    for (const x of Object.values(p.decklist).flat()) { const id = idOf(x); q += x.count; if (id) l.set(id, (l.get(id) || 0) + x.count); else { ok = false; unknown.add(`${x.name} ${x.set} ${x.number}`); } }
    const score = Math.log2(t.players / p.placing) + (r.wins - r.losses) / 20; // mejor resultado, contando el tamaño del torneo
    if (ok && q === 60) d.all.push({ score, src: [p.placing, t.players, t.date.slice(0, 10)], l: [...l] });
    if (ok && q === 60 && (!d.best || score > d.best.score)) d.best = { score, src: [t.id, p.placing, t.players, t.date.slice(0, 10)], l: [...l] };
  }
  if (k) { total += k; used++; }
});
const top = [...D.values()].filter(d => d.best).sort((a, b) => b.n - a.n).slice(0, TOP);
if (used < 8 || top.length < TOP) throw new Error(`pocos datos (${used} torneos, ${top.length} mazos)`);
saveLists(D);
const dates = list.map(t => t.date.slice(0, 10)).sort();
console.log(`En línea: ${used} torneos, ${total} jugadores, ${D.size} mazos distintos`, [...unknown].slice(0, 10));
return { at: TODAY, from: dates[0], t: used, n: total, decks: top.map(d => ({ id: d.id, name: d.name, c: cover(d), n: d.n, w: Math.round(d.w / d.g * 1000) / 10, src: d.best.src, l: d.best.l })) };
}

const WEB = 'https://limitlesstcg.com', wait = ms => new Promise(r => setTimeout(r, ms));
const page = async u => { await wait(250); const r = await fetch(WEB + u, { headers: { 'user-agent': 'mis-cartas/1.0 (uso personal)' }, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(r.status + ' ' + u); return r.text(); };
const plain = s => s.replace(/<[^>]*>/g, '').replace(/&#0?39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
async function live() { // la página de mazos ya viene filtrada al formato Estándar vigente
  const T = new Map(); for (const m of (await page('/tournaments')).matchAll(/<tr data-date="([\d-]+)"[^>]*?data-name="([^"]*)" data-format="([^"]*)"\s+data-players="(\d*)"[\s\S]*?href="\/tournaments\/(\w+)"/g)) T.set(m[5], { date: m[1], name: plain(m[2]), std: m[3] === 'standard', n: +m[4] });
  const rows = [...(await page('/decks?show=50')).matchAll(/<tr>((?:(?!<\/tr>)[\s\S])*?href="\/decks\/(\d+)"[\s\S]*?)<\/tr>/g)].map(m => { const a = m[1].match(/<a href="\/decks\/\d+">([\s\S]*?)<\/a>/)[1], x = a.match(/([\s\S]*?)<span class="annotation">([\s\S]*?)<\/span>/), s = m[1].match(/([\d.]+)%/); return { no: m[2], base: plain(x ? x[1] : a), ann: x ? plain(x[2]) : '', ic: m[1].match(/alt="([^"]*)"/)?.[1] || '', s: +s?.[1] }; });
  const top = [], seen = new Set(), unknown = new Set();
  await pool(rows, 2, async d => {
    const h = await page('/decks/' + d.no), c = []; let t = null;
    for (const m of h.matchAll(/href="\/tournaments\/([\w/]+)">|<td>(\d+)(?:st|nd|rd|th)<\/td>[\s\S]*?<\/tr>/g)) { if (m[1]) { /* 587/SR y 587/JR son las categorías Senior y Junior: no están en T */ t = T.has(m[1]) ? { id: m[1], ...T.get(m[1]) } : null; continue; } const l = m[0].match(/\/decks\/list\/(\d+)/); if (t?.std && t.n && Date.now() - new Date(t.date) < 75 * 864e5) { seen.add(t.id); if (l) c.push({ list: l[1], t, place: +m[2], score: Math.log2(t.n / m[2]) }); } }
    for (const x of c.sort((a, b) => b.score - a.score).slice(0, 3)) { // la de mejor resultado cuyas 60 cartas se reconozcan
      const L = new Map(); let q = 0, ok = true;
      for (const m of (await page('/decks/list/' + x.list)).split('data-image-decklist')[0].matchAll(/data-set="([^"]*)" data-number="([^"]*)"[\s\S]*?data-name="([^"]*)"[\s\S]*?class="card-count">(\d+)</g)) { const k = { set: m[1], number: m[2], name: plain(m[3]) }, id = idOf(k); q += +m[4]; if (id) L.set(id, (L.get(id) || 0) + +m[4]); else { ok = false; unknown.add(Object.values(k).join(' ')); } }
      if (ok && q === 60) { d.best = { src: [x.t.id, x.place, x.t.n, x.t.date, x.t.name], l: [...L] }; break; }
    }
  });
  for (const d of rows) if (d.best && top.length < TOP) { d.name = rows.some(o => o !== d && o.base === d.base) ? `${d.base} ${d.ann}`.trim() : d.base; top.push(d); }
  const used = [...seen].map(id => T.get(id)); console.log(`Presenciales: ${used.length} torneos, ${rows.length} mazos, ${top.length} con lista`, used.map(t => `${t.date} ${t.name} ${t.n}`), [...unknown].slice(0, 10), rows.filter(d => !d.best).map(d => d.base));
  if (top.length < 20) throw new Error(`pocos mazos presenciales (${top.length})`);
  return { at: TODAY, from: used.map(t => t.date).sort()[0], t: used.length, n: used.reduce((s, t) => s + t.n, 0), decks: top.map(d => ({ id: 'live-' + d.no, name: d.name, c: cover(d), s: d.s, src: d.best.src, l: d.best.l })) };
}

const TODAY = new Date().toISOString().slice(0, 10);
const idx = new Map(cat.cards.map((c, i) => [cat.sets[c[0]][0] + '-' + c[1], i]));
const cover = d => { // la carta que da nombre al mazo
  const words = new Set(nz(d.name).split(' ')), ic = nz(d.ic).split(' ')[0]; let b = null, bs = -1;
  for (const [id, q] of d.best.l) { const w = nz(nameOf.get(id)).split(' '), hit = w.filter(x => x.length > 2 && words.has(x)).length, s = hit * 10 + (ic && w.includes(ic) ? 40 : 0) + (/ ex$/i.test(nameOf.get(id)) ? 3 : 0) + (cat.cards[idx.get(id)][8] != null && !/^(Trainer|Energy)$/.test(cat.types[cat.cards[idx.get(id)][8]]) ? 5 : 0) + q / 10; if (s > bs) { bs = s; b = id; } } return b;
};
const soft = (f, old) => f().catch(e => { console.log('Se mantiene la lista anterior:', e.message); return old; });
const A = await soft(online, prev.decks && prev), B = await soft(live, prev.live); if (!A) process.exit(0);
const old = prev.p, p = {}, val = x => x?.marketPrice || x?.midPrice || 0;
await pool(new Set([...A.decks, ...B?.decks || []].flatMap(d => d.l.map(x => x[0]))), 6, async id => {
  try { const c = await get('https://api.tcgdex.net/v2/en/cards/' + encodeURIComponent(id)), t = c.pricing?.tcgplayer || (c.variants_detailed || []).filter(v => !v.stamp).map(v => v.pricing?.tcgplayer).find(Boolean) || {}; const v = val(t.normal) || val(t.holofoil) || val(t['reverse-holofoil']) || old[id]; if (v) p[id] = v; } catch { if (old[id]) p[id] = old[id]; }
});
fs.writeFileSync(OUT, JSON.stringify({ ...A, live: B, p })); console.log(Object.keys(p).length + ' precios');
