// Genera docs/catalog.json: todas las cartas físicas de TCGdex en español, inglés, portugués y japonés.
// Uso: node catalogo.mjs   (GitHub lo corre dos veces por semana)
import fs from 'node:fs';
const API = 'https://api.tcgdex.net/v2';

async function get(url, o = {}) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { ...o, signal: AbortSignal.timeout(60000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(r.status + ' ' + url);
      return await r.json();
    } catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 800 * (i + 1))); }
  }
}
async function pool(items, n, fn) { const q = [...items]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); })); }
async function gql(query) {
  const r = await get(API + '/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }) });
  if (!r.data) throw new Error('GraphQL: ' + JSON.stringify(r.errors).slice(0, 200));
  return r.data;
}
// detalle en bloque: rareza, tipo, ilustrador… por idioma
async function details(lang) {
  const out = new Map(), N = 4000;
  for (const cat of ['Pokemon', 'Trainer', 'Energy']) for (let page = 1; ; page++) {
    const { cards } = await gql(`{ cards(filters:{category:"${cat}"},pagination:{page:${page},itemsPerPage:${N}}) @locale(lang:"${lang}") { id name stage effect rarity category illustrator hp dexId types trainerType variants{normal holo reverse firstEdition} attacks{damage} } }`);
    for (const c of cards || []) if (c) out.set(decodeURIComponent(c.id), c);
    if (!cards || cards.length < N) break;
  }
  return out;
}

const LANGS = [['en', 1], ['es', 2], ['pt', 4]];
const [en, es, pt, ptbr, ja, sEn, sEs, sPt, sJa, pocket, dEn, dJa, relEn, relJa] = await Promise.all([
  get(API + '/en/cards'), get(API + '/es/cards'), get(API + '/pt/cards'), get(API + '/pt-br/cards'), get(API + '/ja/cards'),
  get(API + '/en/sets'), get(API + '/es/sets'), get(API + '/pt/sets'), get(API + '/ja/sets'), get(API + '/en/series/tcgp'),
  details('en'), details('ja'), gql('{ sets { id releaseDate } }'), gql('{ sets @locale(lang:"ja") { id releaseDate } }')]);

const digital = new Set((pocket?.sets || []).map(s => s.id)); // TCG Pocket no son cartas físicas
const date = Object.fromEntries((relEn.sets || []).map(s => [s.id, s.releaseDate]));
const dateJa = Object.fromEntries((relJa.sets || []).map(s => [s.id, s.releaseDate]));
const sets = new Map(), cards = new Map();
for (const [list, k] of [[sEn, 'en'], [sEs, 'es'], [sPt, 'pt']]) for (const s of list) {
  if (digital.has(s.id)) continue;
  const o = sets.get(s.id) || { id: s.id, raw: s.id, en: s.name, es: s.name, n: s.cardCount?.official || 0, p: '', d: date[s.id] || '' };
  o[k] = s.name; sets.set(s.id, o);
}
const setOf = c => c.id.slice(0, -String(c.localId).length - 1);
const jaCards = ja.filter(c => sJa.some(s => s.id === setOf(c)));
const jaUsed = new Set(jaCards.map(setOf));
for (const s of sJa) if (jaUsed.has(s.id)) sets.set('ja:' + s.id, { id: 'ja:' + s.id, raw: s.id, en: s.name, es: s.name, n: s.cardCount?.official || 0, p: '', d: dateJa[s.id] || '', ab: s.id });

const abbr = JSON.parse(fs.existsSync('docs/abbr.json') ? fs.readFileSync('docs/abbr.json', 'utf8') : '{}');
await pool([...sets.keys()].filter(id => !id.startsWith('ja:') && !(id in abbr)), 8, async id => {
  const s = await get(`${API}/en/sets/${encodeURIComponent(id)}`).catch(() => undefined);
  if (s) abbr[id] = s.abbreviation?.official || s.tcgOnline || '';
});
fs.writeFileSync('docs/abbr.json', JSON.stringify(abbr));

function add(c, id, set, lang, flag) {
  const o = cards.get(id) || { set: set.id, l: String(c.localId), n: {}, img: 0, a: 0 };
  o.n[lang] = c.name; o.a |= flag;
  if (c.image) { o.img |= flag; set.p ||= c.image.split('/').slice(4, 6).join('/'); }
  cards.set(id, o);
}
for (const [list, lang, flag] of [[en, 'en', 1], [es, 'es', 2], [ptbr, 'pt', 4], [pt, 'pt', 4]]) for (const c of list) { const s = sets.get(setOf(c)); if (s) add(c, c.id, s, lang, flag); }
for (const c of jaCards) add(c, 'ja:' + c.id, sets.get('ja:' + setOf(c)), 'ja', 8);

/* nombre en inglés de las japonesas, por número de Pokédex */
const dex = {};
for (const [id, d] of dEn) if (d.dexId?.length === 1 && cards.has(id)) {
  const nm = cards.get(id).n.en; (dex[d.dexId[0]] ||= {})[nm] = (dex[d.dexId[0]][nm] || 0) + 1;
}
for (const k in dex) dex[k] = Object.entries(dex[k]).sort((a, b) => a[0].length - b[0].length || b[1] - a[1])[0][0];

/* a algunas japonesas les falta el número de Pokédex: se deduce de otras cartas con el mismo nombre */
const baseJa = n => n.replace(/[A-Za-z ]+$/, '').trim(), byName = {};
for (const [raw, d] of dJa) { const c = cards.get('ja:' + raw); if (c && d.dexId?.length === 1) byName[baseJa(c.n.ja)] ||= d.dexId; }
for (const [raw, d] of dJa) { const c = cards.get('ja:' + raw); if (c && d.category === 'Pokemon' && !d.dexId?.length) d.dexId = byName[baseJa(c.n.ja)] || []; }

/* une cada japonesa con su versión occidental: mismo ilustrador, Pokémon, PS y daño de los ataques */
const day = s => Date.parse(s || '') / 864e5;
const sig = d => [d.illustrator, (d.dexId || []).join(), d.hp, (d.attacks || []).map(a => String(a.damage ?? '').replace(/\D/g, '')).join()].join('|');
const rar = r => { r = String(r || 'None').toLowerCase(); return r === 'none' ? '' : r; };
const west = new Map();
for (const [id, d] of dEn) if (cards.has(id) && d.category === 'Pokemon' && d.illustrator && d.dexId?.length) { const k = sig(d); west.has(k) ? west.get(k).push(id) : west.set(k, [id]); }
const twin = new Map(), votes = {};
for (const [raw, d] of dJa) {
  const id = 'ja:' + raw, me = cards.get(id); if (!me || d.category !== 'Pokemon' || !d.illustrator || !d.dexId?.length) continue;
  const t0 = day(sets.get(me.set).d);
  let c = (west.get(sig(d)) || []).map(x => ({ x, r: rar(dEn.get(x).rarity), dt: day(sets.get(cards.get(x).set).d) - t0 })).filter(o => !(o.dt < -200 || o.dt > 800));
  const r = rar(d.rarity); if (r && c.some(o => o.r === r)) c = c.filter(o => o.r === r);
  else if (r && r !== 'promo') c = c.filter(o => o.r !== 'promo');
  if (!c.length) continue;
  c.sort((a, b) => Math.abs(a.dt) - Math.abs(b.dt));
  if (c[1] && Math.abs(c[1].dt) === Math.abs(c[0].dt)) continue; // dudoso: mejor no unir
  if (Number.isNaN(c[0].dt) && c.length > 1) continue;
  twin.set(id, c[0].x);
  const v = votes[me.set] ||= {}, w = cards.get(c[0].x).set; v[w] = (v[w] || 0) + 1;
}
// Entrenadores: solo si ilustrador + tipo + rareza son únicos dentro de los sets hermanos
const uniq = (m, k, v) => m.set(k, m.has(k) ? null : v);
for (const [set, v] of Object.entries(votes)) {
  const w = Object.entries(v).sort((a, b) => b[1] - a[1])[0]; if (w[1] < 8) continue;
  const A = new Map(), B = new Map(), key = d => d.illustrator && [d.illustrator, d.trainerType, rar(d.rarity)].join('|');
  for (const [raw, d] of dJa) if (d.category === 'Trainer' && cards.get('ja:' + raw)?.set === set && key(d)) uniq(A, key(d), 'ja:' + raw);
  for (const [id, d] of dEn) if (d.category === 'Trainer' && cards.get(id)?.set === w[0] && key(d)) uniq(B, key(d), id);
  for (const [k, a] of A) if (a && B.get(k)) twin.set(a, B.get(k));
}

const ids = [...sets.keys()].sort((a, b) => (sets.get(a).d || '0').localeCompare(sets.get(b).d || '0'));
const idx = Object.fromEntries(ids.map((id, i) => [id, i])), rars = [''], types = [''];
const ix = (arr, v) => { v = v && v !== 'None' ? v : ''; let i = arr.indexOf(v); if (i < 0) i = arr.push(v) - 1; return i; };
const keys = [...cards.keys()], pos = new Map(keys.map((k, i) => [k, i]));
const rows = keys.map(id => {
  const c = cards.get(id), jp = id.startsWith('ja:'), d = (jp ? dJa.get(id.slice(3)) : dEn.get(id)) || {}, v = d.variants || {}, tw = twin.get(id);
  let e = c.n.en, s = c.n.es;
  if (jp) { // リザードンex -> Charizard ex
    const suf = (c.n.ja.match(/[A-Za-z][A-Za-z ]*$/)?.[0] || '').replace(/^([XYZ])(ex|EX)$/, '$1 $2'), b0 = d.dexId?.length === 1 ? dex[d.dexId[0]] : '', b = b0 && c.n.ja.startsWith('メガ') && !b0.startsWith('Meg') ? 'Mega ' + b0 : b0;
    e = tw ? cards.get(tw).n.en : b ? b + (suf ? ' ' + suf : '') : c.n.ja; s = tw ? cards.get(tw).n.es : '';
  }
  e ||= s || c.n.pt;
  return [idx[c.set], c.l, e, s && s !== e ? s : 0, c.img, c.n.pt && c.n.pt !== e ? c.n.pt : 0, c.a, ix(rars, d.rarity), ix(types, d.types?.[0] || (d.category === 'Trainer' ? 'Trainer' : d.category === 'Energy' ? 'Energy' : '')),
    (v.normal ? 1 : 0) | (v.holo ? 2 : 0) | (v.reverse ? 4 : 0) | (v.firstEdition ? 8 : 0), jp ? c.n.ja : 0, tw ? pos.get(tw) : -1];
});
const catalog = { v: 2, at: Date.now(), rars, types, sets: ids.map(id => { const s = sets.get(id); return [id, s.en, s.es, s.n, s.ab ?? (abbr[id] || ''), s.p, s.pt || 0, s.d]; }), cards: rows };
const jp = keys.filter(k => k.startsWith('ja:')).length;
if (rows.length - jp < 15000 || jp < 8000) throw new Error('Catálogo incompleto');
fs.writeFileSync('docs/catalog.json', JSON.stringify(catalog));

/* docs/etapas.json, para calcular manos iniciales: b = Pokémon que no son Básicos, x = cartas que se salen de la regla de su nombre, s = Partidarios, k = cartas que buscan Pokémon */
const nrm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ''), names = f => [...new Set([...dEn.values()].filter(d => d.category === 'Trainer' && f(d)).map(d => nrm(d.name)))].sort();
const vote = new Map(), stageOf = d => d.stage ? /^(Basic|Baby)$/.test(d.stage) && !/ (VMAX|VSTAR|V-UNION|BREAK|LEGEND)$|^M .+ EX$/i.test(d.name) : null;
for (const [id, d] of dEn) if (cards.has(id) && d.category === 'Pokemon' && stageOf(d) != null) { const v = vote.get(nrm(d.name)) || [0, 0]; v[+stageOf(d)]++; vote.set(nrm(d.name), v); }
const byVote = n => { const v = vote.get(n); return v ? v[1] >= v[0] : null; }, basic = n => byVote(n) ?? (/ & |[ -]ex$/i.test(n) ? !/^m /.test(n) : byVote(n.replace(/^(alolan|galarian|hisuian) | gx$/g, '')) ?? true);
const evo = new Set(), odd = {}; for (const [id, d] of dEn) if (cards.has(id) && d.category === 'Pokemon' && !basic(nrm(d.name))) evo.add(nrm(d.name));
for (const [id, d] of dEn) if (cards.has(id) && d.category === 'Pokemon' && stageOf(d) != null && stageOf(d) === evo.has(nrm(d.name))) odd[id] = +stageOf(d);
const SEEK = /(search your deck for|look at the (?:top|bottom) \d+ cards of your deck)(?:(?!attach|evolves? from)[^.])*?(\. you may reveal (?:(?!attach)[^.])*?)?pok[eé]mon(?! tool|'s)/i;
const stages = { b: [...evo].sort(), x: odd, s: names(d => d.trainerType === 'Supporter'), k: names(d => SEEK.test(d.effect || '')) };
if (stages.b.length > 500 && stages.s.length > 200) fs.writeFileSync('docs/etapas.json', JSON.stringify(stages)); console.log(`Etapas: ${stages.b.length} no básicos, ${Object.keys(odd).length} excepciones, ${stages.s.length} Partidarios, ${stages.k.length} buscan Pokémon`);
console.log(`${rows.length - jp} occidentales, ${jp} japonesas, ${twin.size} enlazadas, ${ids.length} sets, detalle ${dEn.size}/${dJa.size}`);
