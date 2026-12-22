// Genera docs/catalog.json con todas las cartas físicas de TCGdex. Uso: node catalogo.mjs
import fs from 'node:fs';
const API = 'https://api.tcgdex.net/v2';

async function get(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(r.status + ' ' + url);
      return await r.json();
    } catch (e) {
      if (i >= 2) throw e;
      await new Promise(r => setTimeout(r, 600 * (i + 1)));
    }
  }
}
async function pool(items, n, fn) {
  const q = [...items];
  await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); }));
}

async function buildCatalog() {
  const [en, es, setsEn, setsEs, pocket] = await Promise.all([
    get(API + '/en/cards'), get(API + '/es/cards'), get(API + '/en/sets'), get(API + '/es/sets'), get(API + '/en/series/tcgp')]);
  const digital = new Set((pocket?.sets || []).map(s => s.id)); // TCG Pocket no son cartas físicas
  const sets = new Map();
  for (const s of [...setsEn, ...setsEs]) {
    if (digital.has(s.id)) continue;
    const o = sets.get(s.id) || { id: s.id, en: s.name, es: s.name, n: s.cardCount?.official || 0, ab: '', p: '' };
    if (setsEs.includes(s)) o.es = s.name;
    sets.set(s.id, o);
  }
  const abbr = JSON.parse(fs.existsSync('docs/abbr.json') ? fs.readFileSync('docs/abbr.json', 'utf8') : '{}');
  await pool([...sets.keys()].filter(id => !(id in abbr)), 8, async id => {
    const s = await get(`${API}/en/sets/${encodeURIComponent(id)}`).catch(() => undefined);
    if (s) abbr[id] = s.abbreviation?.official || s.tcgOnline || '';
  });
  fs.writeFileSync('docs/abbr.json', JSON.stringify(abbr));
  const cards = new Map();
  for (const [list, lang, flag] of [[en, 'en', 1], [es, 'es', 2]]) for (const c of list) {
    const set = sets.get(c.id.slice(0, -String(c.localId).length - 1));
    if (!set) continue;
    const o = cards.get(c.id) || { set: set.id, l: String(c.localId), en: '', es: '', f: 0 };
    o[lang] = c.name;
    if (c.image) { o.f |= flag; set.p ||= c.image.split('/').slice(4, 6).join('/'); }
    cards.set(c.id, o);
  }
  const ids = [...sets.keys()];
  const idx = Object.fromEntries(ids.map((id, i) => [id, i]));
  const catalog = {
    at: Date.now(),
    sets: ids.map(id => { const s = sets.get(id); return [id, s.en, s.es, s.n, abbr[id] || '', s.p]; }),
    cards: [...cards.values()].map(c => [idx[c.set], c.l, c.en || c.es, c.es && c.es !== c.en ? c.es : 0, c.f]),
  };
  if (catalog.cards.length < 15000) throw new Error('Catálogo incompleto');
  fs.writeFileSync('docs/catalog.json', JSON.stringify(catalog));
  console.log(`Catálogo: ${catalog.cards.length} cartas, ${ids.length} sets`);
}

await buildCatalog();
