'use strict';
/* Tu Pokémon favorito: colores de la app, carta en la portada y sonidos. Se carga antes que app.js.
   Registro pref:fav { d: número de Pokédex, c: carta, st, col: usar colores }. Los sonidos son de cada equipo (ls snd). */
const PAL = { // azul base, más claro, más oscuro, acento
  Grass: ['#1f6b34', '#2f8a47', '#12441f', '#ffd93b'], Fire: ['#a3260f', '#c94420', '#6b1608', '#ffc23d'], Water: ['#125a93', '#1f78bb', '#0b3c66', '#7fdcff'], Lightning: ['#7a5200', '#a06f00', '#4d3300', '#ffd91a'], Psychic: ['#6f2c91', '#8d43b3', '#471a5f', '#ffb3e6'], Fighting: ['#8a3f1d', '#a95530', '#582511', '#ffc27a'],
  Darkness: ['#2b3644', '#435266', '#171e28', '#c0b0ff'], Metal: ['#4a5763', '#64737f', '#2e3841', '#d7e3ec'], Dragon: ['#6b5710', '#877021', '#433608', '#f2d64b'], Fairy: ['#a32e66', '#c14a83', '#6b1a41', '#ffc4dd'], Colorless: ['#5f5a4b', '#7a7462', '#3c382d', '#f0e3b8'],
};
const favRec = () => { const r = recs.get('pref:fav'); return r && !r.del && r.d ? r : null; };
const favCard = () => { const r = favRec(); return r?.c && byId.has(r.c) ? { c: r.c, g: (r.st || '').split('|')[1] || 'es', v: (r.st || '').split('|')[0] || '' } : null; };
let palNow = null;
function paint() { // pinta la app; antes.js lo repite al abrir para que no parpadee
  if (guest) return; const r = favRec(), p = r && r.col !== false && byId.has(r.c) ? PAL[tyOf(byId.get(r.c))] : null, k = p ? p.join() : ''; if (r && !byId.size || k === palNow) return; palNow = k; if (k) ls.set('pal', k); else localStorage.removeItem('pal');
  const s = document.documentElement.style; ['--blue', '--b2', '--b3', '--yel'].forEach((n, i) => p ? s.setProperty(n, p[i]) : s.removeProperty(n)); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = p ? p[0] : '#21409a';
}
const favHero = l => { const f = favCard(); return f ? [f, ...l.filter(x => x.c !== f.c)].slice(0, 5) : l; };
let fvq = '';
function favGrid(s = fvq, act = 'favp') {
  dexIndex(); const M = dexMine(), q = norm(s.trim()), top = [...M].sort((a, b) => units(b[1]) - units(a[1])).map(x => x[0]), pop = [25, 6, 150, 94, 197, 448, 384, 1, 7, 133, 143, 658], all_ = q ? DEXN.map((n, i) => [norm(n), i + 1]).filter(x => x[0].includes(q)).sort((a, b) => b[0].startsWith(q) - a[0].startsWith(q)).map(x => x[1]) : [...new Set([...top.slice(0, 9), ...pop])];
  return all_.length ? `${q ? '' : `<p class="dim">${top.length ? 'Los que más tienes y algunos clásicos.' : 'Algunos clásicos.'} Busca para ver cualquiera.</p>`}<div class="dxg">${all_.slice(0, 24).map(d => { const c = M.get(d)?.[0].c || dexFace(d)?.id; return `<button data-a="${act}" data-v="${d}"${c ? tint(c) : ''}><span class="da">${c ? artImg(c) : ''}</span><strong>${esc(DEXN[d - 1])}</strong></button>`; }).join('')}</div>` : '<p class="dim">No encontré ese Pokémon.</p>';
}
function favArt(d) { // cartas para la portada: primero las mías
  dexIndex(); const had = new Set(), L = []; for (const h of dexMine().get(d) || []) if (!had.has(h.c) && had.add(h.c)) L.push({ c: h.c, st: h.s, own: 1 }); for (const c of (dxAll.get(d) || []).filter(c => !had.has(c.id) && !c.set.ja && c.f && c.set.p && !c.lb).sort((a, b) => rk(b) - rk(a) || b.s - a.s).slice(0, 24)) L.push({ c: c.id, st: '|es|' }); return L.slice(0, 40);
}
function drawFav() {
  const r = favRec(), snd = ls.get('snd') === '1', S = `<label class="ck"><input id="fsnd" type="checkbox"${snd ? ' checked' : ''}> Sonidos al agregar, quitar y vender</label>`;
  if (!r || cur.pick) return sheet(`${head('Tu Pokémon favorito')}<p>La app toma sus colores y su carta queda al centro de Inicio.</p><input id="fvq" value="${esc(fvq)}" placeholder="Buscar un Pokémon" aria-label="Buscar un Pokémon" autocomplete="off"><div id="fvl">${favGrid()}</div>${S}`);
  sheet(`${head(DEXN[r.d - 1])}<div class="fvb"${tint(r.c)}><span class="da">${artImg(r.c, 1)}</span></div><h2>Carta de la portada</h2><div class="shelf fvs">${favArt(r.d).map(x => `<button class="card${x.c === r.c ? ' fon' : ''}"${tint(x.c)} data-a="favc" data-c="${esc(x.c)}" data-st="${esc(x.st)}" aria-pressed="${x.c === r.c}">${vitCard(x)}<strong>${esc(byId.get(x.c).set.es)}</strong><small>${x.own ? 'La tienes' : 'No la tienes'}</small></button>`).join('')}</div>
  <label class="ck"><input id="fcol" type="checkbox"${r.col !== false ? ' checked' : ''}> Usar sus colores en la app</label>${S}<div class="two"><button data-a="favo">Elegir otro</button><button data-a="favx">Quitar favorito</button></div><button class="pri big1" data-a="close">Listo</button>`);
}
const favPut = (x, msg) => { put({ ...(recs.get('pref:fav') || {}), id: 'pref:fav', type: 'pref', del: 0, ...x }, msg); paint(); };
document.addEventListener('input', e => { if (e.target.id === 'fvq') { fvq = e.target.value; $('#fvl').innerHTML = favGrid(); } });
document.addEventListener('change', e => { if (e.target.id === 'fcol') favPut({ col: e.target.checked }); if (e.target.id === 'fsnd') { ls.set('snd', e.target.checked ? '1' : '0'); if (e.target.checked) sound('add'); } });

/* sonidos cortos hechos en el momento, sin archivos */
let sAc = null;
function sound(k) {
  if (ls.get('snd') !== '1') return; try { sAc ||= new (self.AudioContext || self.webkitAudioContext)(); if (sAc.state === 'suspended') sAc.resume(); const N = { add: [[660, 0, .09], [990, .07, .16]], out: [[520, 0, .1], [350, .08, .16]], sale: [[988, 0, .08], [1319, .08, .34]] }[k] || [];
    for (const [f, t, d] of N) { const o = sAc.createOscillator(), g = sAc.createGain(), at = sAc.currentTime + t; o.type = k === 'sale' ? 'square' : 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(k === 'sale' ? .05 : .16, at); g.gain.exponentialRampToValueAtTime(.001, at + d); o.connect(g).connect(sAc.destination); o.start(at); o.stop(at + d + .02); } } catch {}
}
function soundFor(r, old) { if (r.type !== 'mov' || ls.get('snd') !== '1') return; const n = x => x && !x.del ? units(x.in || []) - units(x.out || []) : 0, d = n(r) - n(old); if (!r.del && r.kind === 'sale' && (!old || old.del)) sound('sale'); else if (d) sound(d > 0 ? 'add' : 'out'); }
const FAV = {
  fav: () => { fvq = ''; cur = { k: 'fav' }; drawFav(); $('#sheet').scrollTop = 0; }, favo: () => { fvq = ''; cur.pick = true; drawFav(); $('#sheet').scrollTop = 0; }, favx: () => { put({ ...recs.get('pref:fav'), del: 1 }, 'Volvieron los colores de siempre'); paint(); cur.pick = false; drawFav(); },
  favp: e => { const d = +e.v, a = favArt(d)[0], f = a || { c: dexFace(d)?.id, st: '||' }; if (!f.c) return toast('No encontré cartas de ese Pokémon'); cur.pick = false; favPut({ d, c: f.c, st: f.st }); drawFav(); $('#sheet').scrollTop = 0; },
  favc: e => { const x = $('.fvs').scrollLeft; favPut({ c: e.c, st: e.st }); drawFav(); $('.fvs').scrollLeft = x; },
};
