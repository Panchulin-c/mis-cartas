// Nombres en inglés y fotos de las cartas japonesas, según el listado público de TCGplayer en tcgcsv.com. Corre después de catalogo.mjs y antes de liga.mjs.
// - docs/catalog.json: nombre en inglés de cada expansión japonesa (el original queda en el campo "en", para buscarlo), nombre de cada carta, y suelta los enlaces con una carta occidental que en realidad es otra.
// - docs/imagenes.json: { idCarta: producto } para las que no tienen imagen en TCGdex.
import fs from 'node:fs';
import { execSync } from 'node:child_process';
const read = f => JSON.parse(fs.readFileSync(f, 'utf8')), cat = read('docs/catalog.json'), extra = read('docs/imagenes.json'), CACHE = process.env.JP_CACHE;
let old = null; try { old = JSON.parse(execSync('git show HEAD:docs/catalog.json', { maxBuffer: 1e8 })); } catch {}
async function get(u) {
  const f = CACHE && `${CACHE}/${u.replace(/\W/g, '_')}.json`; if (f && fs.existsSync(f)) return read(f);
  for (let i = 0; ; i++) try { const r = await fetch('https://tcgcsv.com/tcgplayer/85/' + u, { headers: { 'user-agent': 'mis-cartas/1.0 (uso personal)' }, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(r.status); const d = (await r.json()).results; if (f) fs.writeFileSync(f, JSON.stringify(d)); return d; } catch (e) { if (i > 1) throw e; }
}
// las antiguas no traen código en el listado, y en estas otras el código no coincide
const GROUP = { PMCG1: 23721, PMCG2: 23722, PMCG3: 23723, PMCG4: 23724, PMCG5: 23725, PMCG6: 23726, neo1: 23727, neo2: 23728, neo3: 23720, neo4: 23729, VS1: 24180, web1: 24141, E1: 23730, E2: 23731, E3: 23732, E4: 23733, E5: 23734, ADV1: 24129, ADV2: 24139, ADV3: 24128, ADV4: 24124, ADV5: 24119, PCG1: 24117, PCG2: 24114, PCG3: 24135, PCG4: 24103, PCG5: 24101, PCG6: 24085, PCG7: 24084, PCG8: 24099, PCG9: 24090, BW1a: 23893, BW1b: 23894, BW3a: 23896, BW3b: 23897, BW5a: 23899, BW5b: 23900, BW6a: 23901, BW6b: 23902, BW8a: 23904, BW8b: 23905, L1a: 24025, L1b: 24026, XY5a: 23921, XY5b: 23922, SVLS: 23793, SM1p: 23880, SM2p: 23693, SM3p: 23694, SM4p: 23707, SM5p: 23695 };
const NAME = { PMCG1: 'Expansion Pack (Base Set)', E1: 'Base Expansion Pack (e-Card)', ADV1: 'Expansion Pack (ADV)', SM1p: 'Sun & Moon', CP1: 'Double Crisis', M2a: 'MEGA Dream ex', M6a: '30th Celebration', MF: '30th Celebration: Espeon & Umbreon', MBG: 'Starter Set Mega Gengar ex', MC: 'Start Deck 100 Battle Collection', SVK: 'Stellar Miracle Deck Build Box', SVLN: 'Starter Set Sylveon ex', SVLS: 'Starter Set Ceruledge ex', WCS23: 'Yokohama 2023: Pikachu', 'SV-P': 'Scarlet & Violet Promos', 'M-P': 'MEGA Promos' };
const JP = /[\u3040-\u30ff\u4e00-\u9fff]/, nz = s => String(s).replace('♂', ' m').replace('♀', ' f').toLowerCase().normalize('NFD').replace(/^basic /, '').replace(/[^a-z0-9]/g, ''), num = s => String(s).split('/')[0].toLowerCase().replace(/^0+(?=.)/, '');
const clean = s => s.replace(/\[(Kabuto|Omanyte|Aerodactyl)\]/, '$1').replace(/\s*[([].*?[)\]]/g, '').replace(/\s+-?\s*\S*\d+\/\S+.*$/, '').replace(/\s+-\s*(\d+|[A-Z]\/RGB)$/, '').replace(/\+A\d+$/, '').replace(/[ -]+GX$/, ' GX').replace(/ Prism Star$/, ' ◇').trim();
const exact = new Map(), west = new Map(), low = s => s.toLowerCase().replace(/’/g, "'"); // las terminadas en ex, EX o GX son cartas distintas: solo calzan escritas igual
cat.cards.forEach(c => { if (cat.sets[c[0]][0].startsWith('ja:') || JP.test(c[2])) return; for (const [m, k] of [[exact, /ex$/i.test(c[2]) ? c[2] : low(c[2])], [west, /[δ◇★]|[ -](ex|gx)$/i.test(c[2]) ? '' : nz(c[2])]]) { const o = k && m.get(k); if (k && (!o || !o[1] && c[3])) m.set(k, [c[2], c[3] || 0]); } });
const known = n => exact.get(/ex$/i.test(n) ? n : low(n)) || west.get(nz(n));
const TR = JSON.parse(fs.readFileSync('japon-antiguas.json', 'utf8')); // cartas antiguas que el listado no permite traducir solas
const byCode = new Map();
try { for (const g of await get('groups')) for (const k of [g.name.includes(':') && g.name.split(':')[0], g.abbreviation]) if (k && !byCode.has(k.toLowerCase())) byCode.set(k.toLowerCase(), g); if (byCode.size < 100) throw new Error('lista incompleta'); } catch (e) { console.log('Sin listado nuevo:', e.message); }
const groups = [...new Set(byCode.values())], jobs = cat.sets.map((s, i) => ({ s, i, k: s[0].slice(3) })).filter(x => x.s[0].startsWith('ja:'));
await Promise.all(Array.from({ length: 4 }, async (_, w) => { for (let n = w; n < jobs.length; n += 4) { const x = jobs[n], id = GROUP[x.k] || byCode.get(x.k.toLowerCase())?.groupId; if (id && byCode.size) x.p = await get(id + '/products').catch(() => null); x.g = byCode.get(x.k.toLowerCase()); x.id = id; } }));
const all = byCode.size ? await get('groups') : [], title = new Map(all.map(g => [g.groupId, g.name]));

const count = new Map(), vote = (ja, en) => { const m = count.get(ja) || count.set(ja, new Map()).get(ja); m.set(en, (m.get(en) || 0) + 1); };
const official = n => known(n)?.[0]; const prod = {}, fresh = new Set(); let photos = 0, names = 0, cut = 0; const rest = [];
const setName = (c, en) => { if (c[2] !== en) names++; c[2] = en; c[3] = known(en)?.[1] || 0; if (c[3] === en) c[3] = 0; };
const photo = (id, c, p) => { prod[id] = [p.productId, p.groupId]; if (!c[4] && p.imageCount > 0) { if (!extra[id]) photos++; fresh.add(id); extra[id] = p.productId; } };
const top0 = new Map(); for (const c of cat.cards) if (c[10] && c[11] >= 0) top0.set(c[10], cat.cards[c[11]][2]); // nombre japonés -> occidental ya enlazado
for (const x of jobs) {
  x.rows = cat.cards.filter(c => c[0] === x.i); if (!x.p) { rest.push(...x.rows); continue; }
  const N = new Map(); x.one = [];
  for (const p of x.p) { const v = p.extendedData.find(e => e.name === 'Number')?.value; if (v) { const k = num(v); (N.get(k) || N.set(k, []).get(k)).push(p); } else if (p.extendedData.some(e => e.name === 'Rarity' || e.name === 'CardType' || e.name === 'Card Type')) x.one.push(p); }
  for (const c of x.rows) {
    const l = N.get(num(c[1])); if (!l) { rest.push(c); continue; }
    const was = nz(c[11] >= 0 ? cat.cards[c[11]][2] : c[2]), same = p => nz(clean(p.name)) === was || (c[10] && top0.has(c[10]) && nz(top0.get(c[10])) === nz(clean(p.name)));
    const p = l.sort((a, b) => same(b) - same(a) || (b.imageCount > 0) - (a.imageCount > 0) || a.name.length - b.name.length)[0], raw = clean(p.name), en = official(raw);
    if (c[11] >= 0) { const tw = cat.cards[c[11]]; const a = nz(tw[2]), b = nz(en || ''), near = (a.includes(b) || b.includes(a)) && tw[2].includes('&') === (en || '').includes('&'); if (en && a !== b && !near) { c[11] = -1; cut++; } } // la misma ilustración de otra carta: no era
    setName(c, c[11] >= 0 ? cat.cards[c[11]][2] : en || raw); if (c[10]) vote(c[10], c[2]); photo(x.s[0] + '-' + c[1], c, p);
  }
}
// si casi todas las cartas con ese nombre japonés dicen otra cosa, el listado trae mal el número: manda la mayoría, y va sin esa foto
for (const x of jobs) for (const c of x.rows) { const m = [...(count.get(c[10]) || [])].sort((a, b) => b[1] - a[1]), n = nz(c[2]), t = m[0]; if (x.p && m.length > 1 && (t[1] > 4 || /Energy$/.test(c[2]) && !/エネルギー/.test(c[10])) && m.find(v => v[0] === c[2])?.[1] === 1 && !/[&]/.test(c[2] + t[0]) && !n.includes(nz(t[0])) && !nz(t[0]).includes(n)) { console.log('Número mal en el listado:', x.k, c[1], c[2], '->', t[0]); setName(c, t[0]); delete prod[x.s[0] + '-' + c[1]]; if (fresh.has(x.s[0] + '-' + c[1])) delete extra[x.s[0] + '-' + c[1]]; } }
const top = new Map([...count].map(([k, m]) => [k, [...m].sort((a, b) => b[1] - a[1])[0][0]]));
// japon-antiguas.json manda sobre lo deducido
const PRE = { わるい: 'Dark', やさしい: 'Light', ひかる: 'Shining', タケシの: "Brock's", カスミの: "Misty's", マチスの: "Lt. Surge's", エリカの: "Erika's", ナツメの: "Sabrina's", キョウの: "Koga's", カツラの: "Blaine's", サカキの: "Giovanni's", ロケット団の: "Rocket's" };
for (const c of rest) {
  const own = TR[cat.sets[c[0]][0] + '-' + c[1]], t = own || top.get(c[10]), pre = Object.keys(PRE).find(k => c[10] && c[10].startsWith(k) && !/[ぁ-ん一-鿿]/.test(c[10].slice(k.length))), mon = pre && (top.get(c[10].slice(pre.length)) || (JP.test(c[2]) ? '' : c[2]));
  if (own && c[11] >= 0 && nz(cat.cards[c[11]][2]) !== nz(own)) { c[11] = -1; cut++; }
  if (t) setName(c, t); else if (mon && !c[2].startsWith(PRE[pre])) { const n = `${PRE[pre]} ${mon}`; if (c[11] >= 0 && nz(cat.cards[c[11]][2]) !== nz(n)) { c[11] = -1; cut++; } setName(c, official(n) || n); }
}
// las primeras expansiones no tienen número en el listado: se juntan por nombre, cuando hay uno solo de cada lado
for (const x of jobs) if (x.one?.length > 20) { const A = new Map(), B = new Map(), put = (m, k, v) => (m.get(k) || m.set(k, []).get(k)).push(v); for (const c of x.rows) put(A, nz(c[2]), c); for (const p of x.one) put(B, nz(clean(p.name)), p); x.left = []; for (const [k, l] of A) { const q = B.get(k); if (q?.length === 1 && l.length === 1) { photo(x.s[0] + '-' + l[0][1], l[0], q[0]); B.delete(k); } else x.left.push(...l.map(c => c[1] + ' ' + c[10] + ' = ' + c[2])); } if (process.env.VER) console.log(x.k, '|', x.left.join(', '), '|', [...B.keys()].join(' ')); }
for (const x of jobs) { const t = NAME[x.k] || title.get(x.id); if (t) x.s[2] = NAME[x.k] || t.replace(/^[A-Za-z0-9+-]{1,6}: /, ''); }
if (old) { // lo que hoy no se pudo consultar queda como estaba
  const os = new Map(old.sets.map(s => [s[0], s])), oc = new Map(old.cards.map(c => [old.sets[c[0]][0] + '-' + c[1], c]));
  for (const x of jobs) { const o = os.get(x.s[0]); if (JP.test(x.s[2]) && o) x.s[2] = o[2]; for (const c of x.rows) { const v = JP.test(c[2]) && oc.get(x.s[0] + '-' + c[1]); if (v) { c[2] = v[2]; c[3] = v[3]; } } }
}
fs.writeFileSync('jp-productos.json', JSON.stringify(prod)); // lo usa precios.mjs
cat.at = Date.now(); fs.writeFileSync('docs/catalog.json', JSON.stringify(cat)); fs.writeFileSync('docs/imagenes.json', JSON.stringify(extra));
const mine = jobs.flatMap(x => x.rows.map(c => [x.s[0] + '-' + c[1], c]));
console.log(`Japonesas: ${names} nombres corregidos, ${photos} fotos nuevas, ${cut} enlaces equivocados; quedan ${mine.filter(([, c]) => JP.test(c[2])).length} con nombre japonés y ${mine.filter(([i, c]) => !c[4] && !extra[i] && c[11] < 0).length} sin foto`);
