// Precio de referencia de todas las cartas, para saber cuánto cuesta completar una colección. Listado público de TCGplayer en tcgcsv.com.
// Corre al final: usa docs/catalog.json, y el producto de cada carta japonesa que deja japon.mjs en jp-productos.json (no se publica).
// docs/precios.json: { at, s: { expansión: { número: USD } } }. Solo la versión principal, sin reverse ni 1ª edición.
import fs from 'node:fs';
const read = (f, d) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d, cat = read('docs/catalog.json'), jp = read('jp-productos.json', {}), liga = read('docs/liga.json', {}), CACHE = process.env.JP_CACHE, sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(u) {
  const f = CACHE && `${CACHE}/${u.replace(/\W/g, '_')}.json`; if (f && fs.existsSync(f)) return read(f);
  for (let i = 0; ; i++) try { const r = await fetch('https://tcgcsv.com/tcgplayer/' + u, { headers: { 'user-agent': 'mis-cartas/1.0 (uso personal)' }, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(r.status + ' ' + u); const d = (await r.json()).results; if (f) fs.writeFileSync(f, JSON.stringify(d)); return d; } catch (e) { if (i > 1) throw e; await sleep(1500 * (i + 1)); }
}
async function each(l, fn) { let i = 0; await Promise.all(Array.from({ length: 5 }, async () => { while (i < l.length) await fn(l[i++]); })); }
const nz = s => String(s).replace(/♂/g, ' m').replace(/♀/g, ' f').toLowerCase().normalize('NFD').replace(/^basic /, '').replace(/δ|◇|★|\bstar\b|delta species/g, '').replace(/[^a-z0-9]/g, ''), num = s => String(s).split('/')[0].toLowerCase().replace(/^([a-z]*)0+(?=\d)/, '$1');
const clean = s => s.replace(/\s*[([].*?[)\]]/g, '').replace(/\s+-?\s*\S*\d+\/\S+.*$/, '').replace(/\s+-\s*[A-Z]*\d+$/, '').trim(), ORDER = ['Normal', 'Unlimited', 'Holofoil', 'Unlimited Holofoil'];
const best = rows => { const v = r => r && (r.marketPrice ?? r.midPrice ?? r.lowPrice); for (const k of ORDER) { const x = v(rows.find(r => r.subTypeName === k)); if (x > 0) return x; } const l = rows.filter(r => !/reverse/i.test(r.subTypeName)).map(v).filter(x => x > 0); return l.length ? Math.min(...l) : v(rows[0]) || 0; };

const GN = new Map(), groups = (await get('3/groups')).map(g => { GN.set(g.groupId, g); return g.groupId; }), usd = new Map(), key = new Map(), byG = new Map(); let bad = 0;
const priced = async u => { const m = new Map(); for (const r of await get(u + '/prices')) (m.get(r.productId) || m.set(r.productId, []).get(r.productId)).push(r); for (const [id, l] of m) usd.set(id, best(l)); };
await each(groups, async g => { try { await priced('3/' + g); for (const p of await get(`3/${g}/products`)) { const n = p.extendedData.find(e => e.name === 'Number')?.value; if (!n || /jumbo|staff|prerelease|stamp/i.test(p.name)) continue; const k = num(n) + '|' + nz(clean(p.name)); (byG.get(g) || byG.set(g, []).get(g)).push([nz(clean(p.name)), p.productId]); (key.get(k) || key.set(k, []).get(k)).push({ g, id: p.productId, len: p.name.length }); } } catch { bad++; } });
await each([...new Set(Object.values(jp).map(x => x[1]))], g => priced('85/' + g).catch(() => { bad++; }));
if (bad > 20) throw new Error('Demasiadas fallas: ' + bad);

const out = {}; let got = 0, tot = 0; const low = [];
cat.sets.forEach((s, i) => {
  const rows = cat.cards.filter(c => c[0] === i), o = {}, put = (c, v) => { tot++; if (v > 0) { got++; o[c[1]] = v < 10 ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10; } };
  if (/^liga/.test(s[0])) return;
  if (s[0].startsWith('ja:')) for (const c of rows) put(c, usd.get(jp[s[0] + '-' + c[1]]?.[0]));
  else { // el grupo que más calza con la expansión, por número y nombre a la vez; los demás solo si también calzan harto
    const T = new Map(), of = c => key.get(num(c[1]) + '|' + nz(c[2])) || []; for (const c of rows) for (const g of new Set(of(c).map(x => x.g))) T.set(g, (T.get(g) || 0) + 1);
    const top = Math.max(0, ...T.values()), same = g => T.get(g) >= top * .9 && (nz(GN.get(g).abbreviation || '') === nz(s[4] || '-') || nz(GN.get(g).name) === nz(s[2])), // casi empatadas: gana la que se llama igual (hay promos y Shadowless con los mismos números)
      R = [...T].sort((a, b) => same(b[0]) - same(a[0]) || b[1] - a[1] || a[0] - b[0]), ok = R.filter(([, n], j) => n >= Math.max(3, rows.length * .15) && (!j || n < R[0][1] * .9)).map(x => x[0]);
    if (R[0]?.[1] >= Math.max(3, rows.length * .3)) for (const c of rows) { const l = of(c); let p = null; for (const g of ok) { p = l.filter(x => x.g === g).sort((a, b) => a.len - b.len)[0]; if (p) break; } put(c, p && usd.get(p.id)); } else { // numeradas de otra forma: solo por nombre, si un grupo del mismo tamaño las trae casi todas
      const N = rows.map(c => nz(c[2])), uniq = l => l.filter((x, i) => l.indexOf(x) === i && l.lastIndexOf(x) === i), W = new Set(uniq(N)); let b = null;
      for (const [g, l] of byG) { const L = uniq(l.map(x => x[0])).filter(x => W.has(x)).length; if (L >= Math.max(5, rows.length * .7) && l.length <= rows.length * 1.5 && (!b || L > b.L)) b = { L, m: new Map(l) }; }
      for (const c of rows) put(c, b && W.has(nz(c[2])) ? usd.get(b.m.get(nz(c[2]))) : 0);
    }
  }
  const n = Object.keys(o).length; if (n) out[s[0]] = o; if (rows.length && n < rows.length * .9) low.push(`${s[0]} ${n}/${rows.length}`);
});
if (got < 20000) throw new Error('Muy pocos precios: ' + got);
fs.writeFileSync('docs/precios.json', JSON.stringify({ at: Date.now(), s: out }));
console.log(`Precios: ${got} de ${tot} cartas, ${bad} fallas; incompletas: ${low.join(', ')}`);
