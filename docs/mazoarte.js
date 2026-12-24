'use strict';
/* Ilustración del Pokémon principal de cada mazo, en cualquier parte donde se nombre uno. Se carga antes que app.js. */
const words = s => ' ' + norm(s || '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ', pokeBase = n => words(n).replace(/ (ex|gx|v|vmax|vstar|break|lv x)(?= )/g, '').trim();
let dkArtKey = '', artMemo = new Map(), artIdx = null;
const artFresh = () => { const k = `${cards.length}|${catAt}|${rec30.at || ''}|${rec30.decks.length}`; if (k !== dkArtKey) { dkArtKey = k; artMemo = new Map(); artIdx = null; } };
function artIndex() { // nombre de Pokémon -> su carta más nueva con foto; prefiere la versión ex
  if (artIdx) return artIdx; artIdx = new Map(); const sc = c => (/ (ex|V|VMAX|VSTAR|GX)$/.test(c.en) ? 1e4 : 0) + c.s - (+c.num > c.set.n ? 2e4 : 0);
  for (const c of cards) if (c.f && c.set.p && !c.set.ja && !c.lb && !['Trainer', 'Energy', ''].includes(types[c.ty] || '')) { const v = sc(c); for (const n of new Set([c.en, c.es])) { const b = pokeBase(n); if (b.length > 2 && !(artIdx.get(b)?.v >= v)) artIdx.set(b, { c: c.id, v }); } } return artIdx;
}
const linePokes = L => { const seen = new Set(); return (L || []).filter(l => l.c && byId.has(l.c) && kindOf(l.c) === 'Pokemon' && !seen.has(same(l.c)) && seen.add(same(l.c))); };
function inName(name, L) { // Pokémon de la lista que aparecen en el nombre del mazo, en ese orden
  const w = words(name), hit = []; for (const l of L) { const c = byId.get(l.c), bs = [...new Set([c.en, c.es].map(pokeBase))].flatMap(b => [b, b.replace(/^(mega|team|teal mask|paldean|galarian|alolan|hisuian) /, '')]).filter(b => b.length > 2), at = Math.max(...bs.map(b => w.indexOf(` ${b} `))); if (at >= 0) hit.push({ c: l.c, at, x: / ex$|VSTAR|VMAX/i.test(c.en) }); }
  hit.sort((a, b) => a.at - b.at || b.x - a.x); return hit.filter((h, i) => !hit.slice(0, i).some(o => o.at === h.at)).map(h => h.c);
}
function artMeta(d) { const n = inName(d.name, linePokes(metaLines(d))), m = byId.has(d.c) ? d.c : n[0]; return m ? [m, ...n.filter(c => pokeBase(byId.get(c).en).split(' ').pop() !== pokeBase(byId.get(m).en).split(' ').pop())].slice(0, 2) : n.slice(0, 2); }
function artText(name) { // un mazo del que solo sé el nombre
  artFresh(); const k = vk(name); if (!k || k === 'bye' || !cards.length) return []; if (artMemo.has(k)) return artMemo.get(k); const d = vsMeta(name); let r = [];
  if (d) r = artMeta(d); else { let w = words(name).trim().split(' '); for (let i = 0; i < w.length && r.length < 2; i++) for (let n = Math.min(4, w.length - i); n; n--) { const h = artIndex().get(w.slice(i, i + n).join(' ')); if (h) { r.push(h.c); i += n - 1; break; } } } artMemo.set(k, r); return r;
}
function artDeck(d) { // mazo mío: la portada elegida, lo que dice su nombre o su Pokémon más fuerte
  if (!d) return []; const L = linePokes(d.lines), n = inName(d.name, L); if (d.cover && byId.has(d.cover)) return [d.cover, ...n.filter(c => same(c) !== same(d.cover))].slice(0, 2); if (n.length) return n.slice(0, 2);
  const m = d.from && metaBy(d.from); if (m) return artMeta(m); if (!L.length) return artText(d.name); return [L.slice().sort((a, b) => / ex$|VSTAR|VMAX/i.test(byId.get(b.c).en) - / ex$|VSTAR|VMAX/i.test(byId.get(a.c).en) || b.q - a.q)[0].c];
}
const artId = (id, dname) => { const d = recs.get(id); return d && !d.del ? artDeck(d) : artText(d?.name || dname); }, artOf1 = x => x.deck || x.dname ? artId(x.deck, x.dname) : x.tour ? artOf1(recs.get(x.tour) || {}) : [], artName = n => { const d = all('deck').find(d => d.name === n); return d ? artDeck(d) : artText(n); };
const artImg = (c, hi) => { const o = byId.get(c), u = o && (imgUrl(o, hi, 'es') || imgUrl(byId.get(o.tw), hi, 'es')); return u ? `<img class="dai" loading="lazy" src="${esc(u)}" alt="">` : ''; };
const dart = (l, x = '') => l.length ? `<span class="das ${x}" aria-hidden="true">${l.map(c => `<i class="da"${tint(c)}>${artImg(c)}</i>`).join('')}</span>` : ''; // uno o dos cuadraditos
const banner = l => l.length ? `<span class="dbn${l.length > 1 ? ' two' : ''}" aria-hidden="true">${l.map(c => `<i class="da"${tint(c)}>${artImg(c, 1)}</i>`).join('')}</span>` : '';
const versus = (a, b, na, nb) => a.length && b.length ? `<div class="vsb"><div class="da"${tint(a[0])}>${artImg(a[0], 1)}<b>${esc(na)}</b></div><div class="da"${tint(b[0])}>${artImg(b[0], 1)}<b>${esc(nb)}</b></div><em aria-hidden="true">VS</em></div>` : '';
function coverBox(r) { // elegir la portada de un mazo mío
  const L = linePokes(r.lines); if (L.length < 2) return ''; const now = artDeck(r)[0];
  return `<details class="cvb"${cur.cvo ? ' open' : ''}><summary>Cambiar portada</summary><div class="cvl">${L.map(l => `<button data-a="cover" data-c="${esc(l.c)}" class="${l.c === now ? 'on' : ''}" aria-pressed="${l.c === now}" aria-label="${esc(nameOf(l.c))}">${dart([l.c])}</button>`).join('')}</div></details>`;
}
function hotDecks() { // los más jugados hoy, para mirar y abrir
  const l = (rec30.live?.decks || rec30.decks).slice(0, 12); return l.length && cards.length ? `<div class="hdh"><h2>Mazos del momento</h2><button class="link" data-a="go" data-v="decks:meta">Ver todos</button></div><div class="hdk">${l.map((d, i) => `<button data-a="metaopen" data-id="${esc(d.id)}">${banner(artMeta(d))}<strong>${i + 1}. ${esc(d.name)}</strong></button>`).join('')}</div>` : '';
}
const ARTE = { cover: e => { pull(); cur.r.cover = e.c; cur.cvo = true; const o = !cur.isNew && !cur.meta && recs.get(cur.r.id); if (o && !o.del) put({ ...o, cover: e.c }); drawDeck(); } };
