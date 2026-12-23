// Los 30 mazos más jugados en los torneos en línea de Limitless (API pública y documentada: docs.limitlesstcg.com/developer). Corre después de catalogo.mjs.
// - docs/meta.json: { at, from, t: torneos, n: jugadores, decks: [{ id, name, c: carta de portada, n, w: % de partidas ganadas, src: [idTorneo, puesto, jugadores, fecha], l: [[idCarta, cantidad]] }], p: { idCarta: USD } }
// No se guardan nombres de jugadores.
import fs from 'node:fs';
const OUT = 'docs/meta.json', DAYS = 14, MAX = 40, MIN = 48, TOP = 30; // la API permite 50 consultas cada 5 minutos
const get = async u => { const r = await fetch(u, { headers: { 'user-agent': 'mis-cartas/1.0 (uso personal)' }, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(r.status + ' ' + u); return r.json(); };
const pool = async (l, k, f) => { const q = [...l]; await Promise.all(Array.from({ length: k }, async () => { while (q.length) await f(q.shift()); })); };
const api = 'https://play.limitlesstcg.com/api/tournaments', nz = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(), bare = s => nz(s).replace(/^basic /, '');
const cat = JSON.parse(fs.readFileSync('docs/catalog.json', 'utf8')), byCode = new Map(), byName = new Map(), nameOf = new Map();
for (const c of cat.cards) { const s = cat.sets[c[0]]; if (/^(ja:|liga)/.test(s[0])) continue; const id = s[0] + '-' + c[1]; nameOf.set(id, c[2]); const k = `${s[4]} ${c[1].replace(/^0+(?=.)/, '')}`.toLowerCase(); (byCode.get(k) || byCode.set(k, []).get(k)).push(id); byName.set(bare(c[2]), id); }
const idOf = x => { const n = bare(x.name); return byCode.get(`${x.set} ${String(x.number).replace(/^0+(?=.)/, '')}`.toLowerCase())?.find(id => bare(nameOf.get(id)) === n) || byName.get(n) || null; };

const since = Date.now() - DAYS * 864e5;
const list = (await get(`${api}?game=PTCG&format=STANDARD&limit=300`)).filter(t => t.format === 'STANDARD' && t.players >= MIN && +new Date(t.date) > since && +new Date(t.date) < Date.now() - 6 * 36e5).sort((a, b) => b.players - a.players).slice(0, MAX);
const D = new Map(); let total = 0, used = 0, unknown = new Set();
await pool(list, 4, async t => {
  const s = await get(`${api}/${t.id}/standings`).catch(e => (console.log(e.message), [])); let k = 0;
  for (const p of s) {
    if (!p.deck?.id || p.deck.id === 'other' || !p.record) continue; k++;
    const d = D.get(p.deck.id) || D.set(p.deck.id, { id: p.deck.id, name: p.deck.name, ic: p.deck.icons?.[0] || '', n: 0, w: 0, g: 0, best: null }).get(p.deck.id), r = p.record;
    d.n++; d.w += r.wins; d.g += r.wins + r.losses + r.ties;
    if (!p.decklist || !p.placing) continue; const l = new Map(); let q = 0, ok = true;
    for (const x of Object.values(p.decklist).flat()) { const id = idOf(x); q += x.count; if (id) l.set(id, (l.get(id) || 0) + x.count); else { ok = false; unknown.add(`${x.name} ${x.set} ${x.number}`); } }
    const score = Math.log2(t.players / p.placing) + (r.wins - r.losses) / 20; // mejor resultado, contando el tamaño del torneo
    if (ok && q === 60 && (!d.best || score > d.best.score)) d.best = { score, src: [t.id, p.placing, t.players, t.date.slice(0, 10)], l: [...l] };
  }
  if (k) { total += k; used++; }
});
const top = [...D.values()].filter(d => d.best).sort((a, b) => b.n - a.n).slice(0, TOP);
if (used < 8 || top.length < TOP) { console.log(`Pocos datos (${used} torneos, ${top.length} mazos): se mantiene la lista anterior`); process.exit(0); }
const cover = d => { // la carta que da nombre al mazo
  const words = new Set(nz(d.name).split(' ')), ic = nz(d.ic).split(' ')[0]; let b = null, bs = -1;
  for (const [id, q] of d.best.l) { const w = nz(nameOf.get(id)).split(' '), hit = w.filter(x => x.length > 2 && words.has(x)).length, s = hit * 10 + (ic && w.includes(ic) ? 40 : 0) + (/ ex$/i.test(nameOf.get(id)) ? 3 : 0) + (cat.cards[idx.get(id)][8] != null && !/^(Trainer|Energy)$/.test(cat.types[cat.cards[idx.get(id)][8]]) ? 5 : 0) + q / 10; if (s > bs) { bs = s; b = id; } } return b;
};
const idx = new Map(cat.cards.map((c, i) => [cat.sets[c[0]][0] + '-' + c[1], i]));
const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')).p : {}, p = {}, val = x => x?.marketPrice || x?.midPrice || 0;
await pool(new Set(top.flatMap(d => d.best.l.map(x => x[0]))), 6, async id => {
  try { const c = await get('https://api.tcgdex.net/v2/en/cards/' + encodeURIComponent(id)), t = c.pricing?.tcgplayer || (c.variants_detailed || []).filter(v => !v.stamp).map(v => v.pricing?.tcgplayer).find(Boolean) || {}; const v = val(t.normal) || val(t.holofoil) || val(t['reverse-holofoil']) || old[id]; if (v) p[id] = v; } catch { if (old[id]) p[id] = old[id]; }
});
const dates = list.map(t => t.date.slice(0, 10)).sort();
fs.writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString().slice(0, 10), from: dates[0], t: used, n: total, decks: top.map(d => ({ id: d.id, name: d.name, c: cover(d), n: d.n, w: Math.round(d.w / d.g * 1000) / 10, src: d.best.src, l: d.best.l })), p }));
console.log(`${used} torneos, ${total} jugadores, ${D.size} mazos distintos, ${Object.keys(p).length} precios`, [...unknown].slice(0, 10));
