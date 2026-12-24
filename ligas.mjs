// Ligas y torneos de tiendas de la Quinta Región, desde la cartelera pública torneostcg.cl (una página por corrida; uso personal, citando la fuente).
// docs/ligas.json: { at, st: { tienda: { n, a: dirección, z: comuna, ig, m: mapa, g: [lat, lon] } }, wk: [[día 1-7, tienda, hora, nota, info]], sp: [{ d, s, h, n, i, k, u }], fe: { fecha: feriado } }
// Si la página falla o cambia, se mantiene la lista anterior.
import fs from 'node:fs';
const OUT = 'docs/ligas.json', GEO = JSON.parse(fs.readFileSync('tiendas-geo.json', 'utf8')), DAY = { Lunes: 1, Martes: 2, Miercoles: 3, Jueves: 4, Viernes: 5, Sabado: 6, Domingo: 7 };
const r = await fetch('https://www.torneostcg.cl/quinta-region/torneos/pokemon-tcg', { headers: { 'user-agent': 'mis-cartas/1.0 (uso personal)' }, signal: AbortSignal.timeout(30000) });
if (!r.ok) throw new Error('TorneosTCG respondió ' + r.status);
const F = [...(await r.text()).matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g)].map(m => JSON.parse(`"${m[1]}"`)).join('');
const read = key => { // el valor JSON que sigue a una clave
  const at = F.indexOf(`"${key}":`); if (at < 0) return null; let i = at + key.length + 3, d = 0, q = false; const s = i; for (; i < F.length; i++) { const c = F[i]; if (q) { if (c === '\\') i++; else if (c === '"') q = false; } else if (c === '"') q = true; else if (c === '{' || c === '[') d++; else if (c === '}' || c === ']') { if (!--d) return JSON.parse(F.slice(s, i + 1)); } } return null;
};
const stores = read('stores'), sched = read('schedule'), special = read('specialEvents') || [], years = read('years') || {}, st = {}, web = u => /^https:\/\//.test(u || '') ? u : '';
if (!stores || !sched) throw new Error('Cambió la página de TorneosTCG: se mantiene la lista anterior');
const place = (id, ad) => { const s = stores[id]; if (!s) return ''; const a = s.addresses.find(x => x.id === ad) || s.addresses[0]; if (!a) return ''; st[a.id] ||= { n: s.name, a: a.label, z: a.area, ig: web(s.instagramUrl || s.url), m: web(a.mapUrl), ...GEO[a.id] ? { g: GEO[a.id] } : {} }; return a.id; };
const wk = Object.entries(sched).flatMap(([d, l]) => l.map(x => [DAY[d], place(x.storeId, x.addressId), x.time, x.note || '', (x.infoText || '').trim()])).filter(x => x[0] && x[1] && /^\d\d:\d\d$/.test(x[2]));
const sp = special.filter(x => !x.cancelled && /^\d{4}-\d\d-\d\d$/.test(x.date)).map(x => ({ d: x.date, s: place(x.storeId, x.addressId), h: x.time || '', n: x.note || 'Torneo', i: (x.infoText || '').trim(), k: /cup/.test(x.eventType || x.note || '') || /Cup/.test(x.note || '') ? 'cup' : /challenge/i.test(`${x.eventType} ${x.note}`) ? 'cha' : 'otro', u: web(x.officialSource?.url) })).filter(x => x.s).sort((a, b) => a.d.localeCompare(b.d) || a.h.localeCompare(b.h));
if (wk.length < 8) throw new Error('Muy pocos torneos: se mantiene la lista anterior');
const fe = Object.fromEntries((JSON.stringify(years).match(/\{"date":"[^}]*\}/g) || []).map(x => [x.match(/"date":"([^"]+)/)[1], x.match(/"name":"([^"]+)/)?.[1] || 'Feriado']));
fs.writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString().slice(0, 10), st, wk, sp, fe }));
console.log(`${Object.keys(st).length} tiendas, ${wk.length} semanales, ${sp.length} especiales; sin ubicar: ${Object.keys(st).filter(k => !st[k].g).join(', ')}`);
