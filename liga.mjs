// Genera docs/liga.json: qué cartas existen con sello de liga, según el listado público de TCGplayer en tcgcsv.com.
// { idCarta: [producto, USD, productoHolo|0, USDholo, sello] }  sello 1: Prize Pack de Play! Pokémon (el que reconoce la cámara); 0: otros de liga y torneos.
import fs from 'node:fs';
const get = async u => { const r = await fetch('https://tcgcsv.com/tcgplayer/3/' + u, { headers: { 'user-agent': 'mis-cartas/1.0 (uso personal)' }, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(r.status + ' ' + u); return (await r.json()).results; };
const cat = JSON.parse(fs.readFileSync('docs/catalog.json')), nz = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, ''), num = s => s.toLowerCase().replace(/^([a-z]*)0+(?=\d)/, '$1');
const cards = cat.cards.filter(c => !cat.sets[c[0]][0].startsWith('ja:')).map(c => ({ id: cat.sets[c[0]][0] + '-' + c[1], l: num(c[1]), en: nz(c[2]), set: cat.sets[c[0]][0], n: cat.sets[c[0]][3] }));
const by = new Map(); for (const c of cards) by.has(c.l) ? by.get(c.l).push(c) : by.set(c.l, [c]);
const out = {}; let lost = 0;
for (const [group, seal] of [[22880, 1], [1539, 0]]) {
  const usd = {}; for (const p of await get(group + '/prices')) (usd[p.productId] ||= {})[p.subTypeName] = p.marketPrice ?? p.midPrice ?? 0;
  const prods = (await get(group + '/products')).map(p => ({ id: p.productId, name: p.name, no: (p.extendedData.find(e => e.name === 'Number')?.value || '').trim() }));
  prods.sort((a, b) => /\[|championship/i.test(a.name) - /\[|championship/i.test(b.name)); // primero la versión sencilla
  for (const p of prods) {
    const [, l, t] = p.no.match(/^([a-z]*\d+[a-z]?)(?:\/(\d+))?$/i) || []; if (!l) { lost++; continue; }
    const base = nz(p.name.split(/ - |\(|\[/)[0]).replace(/^basic/, ''), same = c => { const e = c.en.replace(/^basic/, ''); return e.length > 2 && (e === base || base.startsWith(e) || e.startsWith(base)); };
    const hits = (by.get(num(l)) || []).filter(c => same(c) && (t ? c.n === +t : /^(swshp|svp|mep|sve|mee)$/.test(c.set) && (c.set !== 'mee' || /MEE/.test(p.name)) && (c.set !== 'sve' || !/MEE/.test(p.name))));
    if (hits.length !== 1) { lost++; continue; }
    const o = out[hits[0].id] ||= [0, 0, 0, 0, seal]; if (o[4] !== seal) continue; // Prize Pack manda
    const u = usd[p.id] || {}, holo = u.Holofoil, plain = u.Normal ?? u['Reverse Holofoil'];
    if (plain != null && !o[0]) { o[0] = p.id; o[1] = plain; } if (holo != null && !o[2]) { o[2] = p.id; o[3] = holo; }
    if (plain == null && holo == null && !o[0]) o[0] = p.id;
  }
}
for (const o of Object.values(out)) if (!o[0]) { o[0] = o[2]; o[1] = o[3]; o[2] = o[3] = 0; } // solo existe en holo: una sola versión
if (Object.keys(out).length < 700) throw new Error('lista incompleta');
fs.writeFileSync('docs/liga.json', JSON.stringify(out));
console.log(Object.keys(out).length, 'cartas de liga,', Object.values(out).filter(o => o[4]).length, 'con sello Prize Pack,', Object.values(out).filter(o => o[2]).length, 'también holo;', lost, 'productos sin pareja');
