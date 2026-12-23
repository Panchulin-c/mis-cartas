// Cartas de liga y torneos, según el listado público de TCGplayer en tcgcsv.com. Corre después de catalogo.mjs.
// - docs/liga.json: { idCarta: [producto, USD, productoHolo|0, USDholo, sello, propia, grupo, productoRegional, USDregional] }
//     sello: 1 Prize Pack de Play! Pokémon, 2 Pokémon League, 3 campeonato regional (solo en fichas propias), 0 otro que la cámara no reconoce
//     propia: 0 es una versión de una carta normal; 1 o 2, carta con ficha propia (2: misma imagen que otra, o Staff: no se usa para reconocer)
// - agrega a docs/catalog.json las que no existen en ninguna expansión: energías, promos, medallas, premios y Staff.
// - docs/staff.json: { idCarta: [fichas Staff de esa misma carta] }, para que el escáner pase de una a otra al ver la marca STAFF
// - docs/pre.json: { idCarta: producto si esa promo se entregó en un prerelease, o [producto, USD] si es una carta normal que además existe con sello de prerelease }
import fs from 'node:fs';
const read = (f, d) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d;
const cat = read('docs/catalog.json'), OWN = 'docs/liga-cartas.json';
{ // quita lo agregado antes, para poder correrlo varias veces
  const mine = new Set(cat.sets.map((s, i) => /^liga/.test(s[0]) ? i : -1).filter(i => i >= 0));
  cat.cards = cat.cards.filter(c => !mine.has(c[0])); cat.sets = cat.sets.filter(s => !/^liga/.test(s[0]));
}
const save = own => {
  for (const [set, rows] of own) { const n = cat.sets.push(set) - 1; for (const [rar, type, ...r] of rows) { const ix = (a, v) => { const i = a.indexOf(v); return i < 0 ? a.push(v) - 1 : i; }; cat.cards.push([n, ...r.slice(0, 6), ix(cat.rars, rar), ix(cat.types, type), ...r.slice(6)]); } }
  fs.writeFileSync('docs/catalog.json', JSON.stringify(cat));
};
const get = async u => { const r = await fetch('https://tcgcsv.com/tcgplayer/3/' + u, { headers: { 'user-agent': 'mis-cartas/1.0 (uso personal)' }, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(r.status + ' ' + u); return (await r.json()).results; };

// las cuatro de liga completas; de las promos de cada época, solo prerelease y Staff, con la expansión a la que pertenecen
const PROMOS = { 1861: 'smp', 2545: 'swshp', 22872: 'svp', 24451: 'mep', 1451: 'xyp', 1407: 'bwp', 1421: 'dpp', 1423: 'np', 1453: 'hgssp', 1418: 'basep' };
const SAME = { 580335: 'svp-134', 164204: 'dp2-48' }; // en TCGplayer su número está mal escrito
const GROUPS = [22880, 1539, 2332, 24529, 1861, 2545, 22872, 24451, 1451, 1407, 1421, 1423, 1453, 1418]; let data;
try { data = []; for (const g of GROUPS) data.push([await get(g + '/products'), await get(g + '/prices')]); if (data[0][0].length < 700 || data[1][0].length < 500) throw new Error('lista incompleta'); }
catch (e) { console.log('Sin listado nuevo (' + e.message + '): se mantienen las cartas de liga anteriores'); save(read(OWN, [])); process.exit(0); }

const nz = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, ''), num = s => s.toLowerCase().replace(/^([a-z]*)0+(?=\d)/, '$1');
const by = new Map(), names = {};
for (const c of cat.cards) { const s = cat.sets[c[0]]; if (s[0].startsWith('ja:')) continue; const o = { id: s[0] + '-' + c[1], en: nz(c[2]).replace(/^basic/, ''), set: s[0], n: s[3] }, k = num(c[1]); by.has(k) ? by.get(k).push(o) : by.set(k, [o]); if (c[3]) { const t = (names[c[2]] ||= {}), v = c[3] + '|' + (c[5] || ''); t[v] = (t[v] || 0) + (c[5] ? 1.5 : 1); } }
const trans = en => (Object.entries(names[en] || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || '|').split('|');
const FIX = { 498192: '014/202' }, SEAL = read('sellos.json', {}), PROMO = /^(swshp|svp|mep|sve|mee|xyp|bwp|smp|hgssp|dpp)$/;
const sealOf = (g, p) => SEAL[p.productId] ?? (/regional/i.test(p.name) ? 3 : g === 0 ? 1 : /pokemon league|league (cup|challenge)/i.test(p.name) ? 2 : 0);
const staff = p => /\bstaff[\])]/i.test(p.name), regional = p => /regional/i.test(p.name) && !/\[(?!cyrus|professor)/i.test(p.name);
const side = p => /\[|championship|staff|place/i.test(p.name) ? 1 : 0; // premio o Staff: nunca es "la" versión de liga
const label = p => p.name.replace(/^[^([]*?(?= \(| \[|$)/, '').replace(/ - [\w/]+ ?/g, ' ').replace(/[()[\]]/g, ' ').replace(/Prize Pack Series (\w+)/, 'Prize Pack serie $1').replace(/Unnumbered/g, 'sin número').replace(/D\/P Style/, 'estilo Diamante y Perla').replace(/HGSS Style/, 'estilo HGSS').replace(/Non-Holo/, 'no holo').replace(/Play! Pokemon/g, 'Play! Pokémon').replace(/Pokemon League/g, 'Pokémon League')
  .replace(/1st Place/, '1.er lugar').replace(/2nd Place/, '2.º lugar').replace(/3rd Place/, '3.er lugar').replace(/4th Place/, '4.º lugar').replace(/Winner/, 'Ganador').replace(/\s+/g, ' ').trim();
const pre = {}, out = {}, own = [[], [], []], staffs = [], ownBy = {}; let base = 0;
data.forEach(([prods, prices], g) => {
  const usd = {}; for (const p of prices) (usd[p.productId] ||= {})[p.subTypeName] = p.marketPrice ?? p.midPrice ?? 0;
  const promo = PROMOS[GROUPS[g]]; if (promo) prods = prods.filter(p => (/prerelease/i.test(p.name) || staff(p)) && !/\bkit\b/i.test(p.name));
  prods = prods.filter(p => !/^(code card|play! pokemon prize pack|.*\b(booster|box|bundle)\b)/i.test(p.name)).sort((a, b) => side(a) - side(b) || sealOf(g, b) - sealOf(g, a) || a.productId - b.productId);
  for (const p of prods) {
    const ext = k => p.extendedData.find(e => e.name === k)?.value || '', u = usd[p.productId] || {}, seal = sealOf(g, p), plain = u.Normal ?? u['Reverse Holofoil'], holo = u.Holofoil, id = p.productId;
    const nm = p.name.split(/ - |\(|\[/)[0].trim(), key = nz(nm).replace(/^basic/, ''), same = c => c.en.length > 2 && (c.en === key || key.startsWith(c.en) || c.en.startsWith(key) || (/^blendenergy/.test(key) && /^blendenergy/.test(c.en)));
    const nums = [FIX[id], ext('Number').trim(), p.name.match(/(?:^|[ -])([a-z]*\d+[a-z]?\/\d+)/i)?.[1]].filter(Boolean); let hits = [];
    for (const no of nums) {
      const [, l, t] = no.match(/^([a-z]*\d+[a-z]?)(?:\/(\d+))?$/i) || []; if (!l || hits.length === 1) continue;
      hits = (by.get(num(l)) || []).filter(c => same(c) && (t ? c.n === +t : promo ? c.set === promo : PROMO.test(c.set) && (c.set !== 'mee' || /MEE/.test(p.name)) && (c.set !== 'sve' || !/MEE/.test(p.name))));
      if (hits.length > 1 && /Shelmet/.test(nm)) hits = hits.filter(c => c.set === 'xy3');
    }
    if (!hits.length && SAME[id]) hits = [...by.values()].flat().filter(c => c.id === SAME[id]);
    if (promo && !staff(p) && hits.length === 1) { pre[hits[0].id] = hits[0].set === promo ? id : [id, plain ?? holo ?? 0]; continue; }
    if (regional(p) && hits.length === 1) { const r = out[hits[0].id] ||= [0, 0, 0, 0, 0, 0, g]; if (!r[7]) { r[7] = id; r[8] = plain ?? holo ?? 0; base++; continue; } }
    const known = hits.length === 1, o = known && !staff(p) && (out[hits[0].id] ||= [0, 0, 0, 0, seal, 0, g]);
    if (o && !o[0] && !o[2] && !side(p)) { o[4] = seal; o[6] = g; }
    if (o && o[6] === g && !(side(p) && o[0] | o[2])) {
      let used = false;
      if (plain != null && !o[0]) { o[0] = id; o[1] = plain; used = true; } if (holo != null && !o[2]) { o[2] = id; o[3] = holo; used = true; }
      if (plain == null && holo == null && !o[0] && !o[2]) { o[0] = id; used = true; }
      if (used) { base++; continue; }
    }
    const [es, pt] = trans(nm), type = ext('Card Type'), n = own[promo ? 2 : g ? 1 : 0];
    const set = promo ? 'ligapre' : g ? 'liga' : 'ligapp', vb = u.Normal != null || (plain == null && holo == null) ? 1 | (holo != null ? 2 : 0) : holo != null ? 2 : 4;
    out[`${set}-${id}`] = [id, plain ?? holo ?? 0, plain != null && holo != null ? id : 0, plain != null && holo != null ? holo : 0, seal, known || staff(p) ? 2 : 1, g];
    { const k = nz(nm) + '|' + (nums[0] || '').replace(/^0+/, ''); if (staff(p)) staffs.push([`${set}-${id}`, hits.length === 1 ? hits[0].id : '', k]); else ownBy[k] ||= `${set}-${id}`; }
    n.push(['Promo', /energy/i.test(type) || /energy$/i.test(nm) ? 'Energy' : cat.types.includes(type) ? type : /item|supporter|stadium|tool|trainer/i.test(type) ? 'Trainer' : '', String(id), nm, es && es !== nm ? es : 0, 0, pt || 0, 7, vb, 0, -1, label(p) || (g === 2 ? 'Programa de profesores' : g ? 'Liga' : 'Prize Pack'), /\d/.test(nums[0] || '') ? nums[0].replace(/^0+(?=\d)/, '') : 0]);
  }
});
for (const o of Object.values(out)) if (!o[5] && !o[0] && o[2]) { o[0] = o[2]; o[1] = o[3]; o[2] = o[3] = 0; } // solo existe en holo: una sola versión
const twin = {}; for (const [id, card, k] of staffs) { const b = card || ownBy[k]; if (b) (twin[b] ||= []).push(id); else { console.log('Staff sin carta normal:', id); out[id][5] = 1; } }
fs.writeFileSync('docs/staff.json', JSON.stringify(twin)); fs.writeFileSync('docs/pre.json', JSON.stringify(pre));
const sets = [[['liga', 'League & Tournament', 'Liga y torneos', 0, 'LIGA', '', 0, '2016-06-01'], own[1]], [['ligapp', 'Prize Pack Energies & Promos', 'Liga: Prize Pack', 0, 'PRIZE', '', 0, '2022-11-30'], own[0]], [['ligapre', 'Prerelease & Staff Promos', 'Prerelease y Staff', 0, 'PRE', '', 0, '2003-01-01'], own[2]]].filter(x => x[1].length);
fs.writeFileSync('docs/liga.json', JSON.stringify(out)); fs.writeFileSync(OWN, JSON.stringify(sets)); save(sets);
const v = Object.values(out); console.log(v.filter(o => !o[5]).length, 'cartas normales con versión de liga;', own.reduce((s, l) => s + l.length, 0), 'con ficha propia; sellos', [0, 1, 2].map(k => v.filter(o => o[4] === k).length).join('/'));
console.log(Object.values(pre).filter(x => !x.length).length, 'promos de prerelease;', Object.values(pre).filter(x => x.length).length, 'cartas normales con sello de prerelease;', own[2].length, 'Staff o sin carta normal');
