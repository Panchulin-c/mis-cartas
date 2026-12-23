// Próximos torneos oficiales, desde la base pública limitlesstcg.com/tournaments/upcoming.
// docs/calendario.json: { at, ev: [{ id, d: fecha en que empieza, c: país, n: nombre, k: tipo (ver TK en app.js), u: página oficial }] }
// Si la página falla o cambia, se mantiene la lista anterior.
import fs from 'node:fs';
const OUT = 'docs/calendario.json', TODAY = new Date().toISOString().slice(0, 10), prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { ev: [] };
const plain = s => s.replace(/&#0?39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const IC = { EUIC: 'Internacional de Europa', NAIC: 'Internacional de Norteamérica', LAIC: 'Internacional de Latinoamérica', OCIC: 'Internacional de Oceanía' };
const name = s => s.replace(/^Special Event\b/, 'Evento especial').replace(/^(EUIC|NAIC|LAIC|OCIC)\b/, x => IC[x]).replace(/^World Championships?\b/, 'Mundial');
const kind = s => /^Regional\b(?! League)/.test(s) ? 'reg' : /^Special Event/.test(s) ? 'esp' : /^(EUIC|NAIC|LAIC|OCIC)\b|International/.test(s) ? 'int' : /^World/.test(s) ? 'mun' : 'otro';
const r = await fetch('https://limitlesstcg.com/tournaments/upcoming', { headers: { 'user-agent': 'mis-cartas/1.0 (uso personal)' }, signal: AbortSignal.timeout(30000) });
if (!r.ok) throw new Error('Limitless respondió ' + r.status);
const ev = [];
for (const m of (await r.text()).matchAll(/<tr data-date="(\d{4}-\d\d-\d\d)" data-country="(\w*)"\s+data-name="([^"]*)"[^>]*>([\s\S]*?)<\/tr>/g)) {
  const id = m[4].match(/href="\/tournaments\/(\w+)"/)?.[1], n = plain(m[3]); if (!id) continue;
  ev.push({ id, d: m[1], c: m[2], n: name(n), k: kind(n), u: plain(m[4].match(/href="(https:\/\/(?!limitlesstcg)[^"]+)"/)?.[1] || '') });
}
if (!ev.length) throw new Error('No se encontraron torneos: se mantiene la lista anterior');
const ids = new Set(ev.map(x => x.id)), past = prev.ev.filter(x => x.d < TODAY && !ids.has(x.id) && Date.now() - new Date(x.d) < 365 * 864e5); // los ya pasados quedan un año para verlos en el calendario
fs.writeFileSync(OUT, JSON.stringify({ at: TODAY, ev: [...past, ...ev].sort((a, b) => a.d.localeCompare(b.d)) }));
console.log(`${ev.length} próximos torneos oficiales`, ev.filter(x => x.c === 'CL').map(x => `${x.d} ${x.n}`));
