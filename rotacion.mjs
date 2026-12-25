// Genera docs/rotacion.json: con qué marca de regulación sigue siendo legal cada carta en Estándar, contando reimpresiones. Datos de TCGdex.
// { at, r: próxima rotación, m: { marca: { expansión: 'números' } } }. Marca X: carta reciente que ya no es legal. Uso: node rotacion.mjs, después de catalogo.mjs
import fs from 'node:fs';
// Se cambia a mano cuando Pokémon la anuncie: ok true, d con la fecha en que empieza a regir y u con la página oficial.
const NEXT = { y: 2027, out: ['H'], ok: false, d: '', u: '', at: '2026-12-25', last: '2026-01-09' };
const LEGAL = ['H', 'I', 'J', 'K', 'L', 'M'], cat = JSON.parse(fs.readFileSync('docs/catalog.json', 'utf8')), N = 4000, all = [];
async function gql(query) {
  for (let i = 0; ; i++) try { const r = await fetch('https://api.tcgdex.net/v2/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }), signal: AbortSignal.timeout(60000) }), j = await r.json(); if (!j.data) throw new Error(JSON.stringify(j.errors).slice(0, 200)); return j.data; } catch (e) { if (i > 1) throw e; await new Promise(r => setTimeout(r, 1500)); }
}
await Promise.all(['Pokemon', 'Trainer', 'Energy'].map(async k => { for (let p = 1; ; p++) { const { cards } = await gql(`{ cards(filters:{category:"${k}"},pagination:{page:${p},itemsPerPage:${N}}) { id name hp category regulationMark attacks{name damage} abilities{name} } }`); for (const c of cards || []) if (c) all.push(c); if (!cards || cards.length < N) break; } }));
const nz = s => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, ''), key = c => c.category !== 'Pokemon' ? c.category + nz(c.name.replace(/\s*\(.*\)/, '')) : [nz(c.name), c.hp, ...(c.abilities || []).filter(Boolean).map(a => nz(a.name)), ...(c.attacks || []).filter(Boolean).map(a => nz(a.name) + (a.damage ?? ''))].join('|');
const best = new Map(), info = new Map(); for (const c of all) { const k = key(c), m = c.regulationMark || ''; info.set(decodeURIComponent(c.id), { k, m }); if (LEGAL.includes(m) && m > (best.get(k) || '')) best.set(k, m); }
const m = {}; let n = 0, re = 0, no = 0; for (const c of cat.cards) { const s = cat.sets[c[0]]; if (s[0].startsWith('ja:')) continue; const i = info.get(`${s[0]}-${c[1]}`), b = i && best.get(i.k), v = b || (i?.m && s[7] >= '2023-01' ? 'X' : ''); if (!v) { if (s[7] >= '2024-04' && !s[0].startsWith('liga')) no++; continue; } if (b) n++; if (b && b !== i.m) re++; ((m[v] ??= {})[s[0]] ??= []).push(c[1]); }
if (n < 2500) throw new Error('Muy pocas cartas con marca: ' + n);
for (const v in m) for (const s in m[v]) m[v][s] = m[v][s].join(' ');
fs.writeFileSync('docs/rotacion.json', JSON.stringify({ at: Date.now(), r: NEXT, m }));
console.log(`Rotación: ${n} cartas legales, ${re} por reimpresión, ${no} recientes sin marca`);
