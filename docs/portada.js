'use strict';
/* Portada, fichas de cartas y encabezados de expansión. Se carga antes que app.js y usa sus datos al llamarse. */
const TINT = { Grass: '#58a944', Fire: '#e5562a', Water: '#3b8fd9', Lightning: '#eeb200', Psychic: '#9c5cc0', Fighting: '#b8623a', Darkness: '#46566b', Metal: '#8798a6', Dragon: '#b0962a', Fairy: '#db6ca3', Colorless: '#a5a194', Trainer: '#5f7bc4', Energy: '#c59a4a' };
const tyOf = c => c ? types[c.ty] || '' : '', tint = id => ` style="--t:${TINT[tyOf(byId.get(id))] || '#7c8bb5'}"`;
// rareza de 0 a 6, con el símbolo que traen impreso las cartas: círculo, rombo y estrella
const RK = { Common: 0, Uncommon: 1, Rare: 2, Promo: 2, 'Rare Holo': 3, 'Holo Rare': 3, 'Shiny rare': 4, 'Double rare': 4, 'Holo Rare V': 4, 'Rare PRIME': 4, 'Classic Collection': 4, 'Amazing Rare': 4, 'Radiant Rare': 4, 'ACE SPEC Rare': 4, 'Holo Rare VMAX': 5, 'Holo Rare VSTAR': 5, 'Rare Holo LV.X': 5, LEGEND: 5, 'Triple Rare': 5, 'Ultra Rare': 5, 'Illustration rare': 5, 'Full Art Trainer': 5, 'Character Rare': 5, 'Character Super Rare': 5, 'Shiny rare V': 5, 'Shiny rare VMAX': 5, 'Shiny Ultra Rare': 5, 'Rare Shining': 5, 'Special illustration rare': 6, 'Secret Rare': 6, 'Hyper rare': 6, 'Mega Hyper Rare': 6, 'Black White Rare': 6, 'Futuristic Rare': 6, 'Mega Attack Rare': 6, 'RGB Rare': 6, 'Pikachu Rare': 6 };
const rk = c => RK[(rars[c.ra] || '').trim()] ?? 0;
function sym(c) { const r = (rars[c.ra] || '').trim(); if (!r) return ''; const k = rk(c), s = k === 0 ? '<circle cx="6" cy="6" r="4"/>' : k === 1 ? '<path d="M6 1l5 5-5 5-5-5z"/>' : '<path d="M6 .6l1.7 3.5 3.8.5-2.8 2.7.7 3.8L6 9.2l-3.4 1.9.7-3.8L.5 4.6l3.8-.5z"/>'; return `<svg class="sy k${k}" viewBox="0 0 12 12" aria-hidden="true">${s}</svg>`; }
const special = id => { const c = byId.get(id); return c && rk(c) >= 5 ? ' gold' : ''; };
let logos = {}, arts = null, artKey; // logos: expansión -> idioma en TCGdex, ruta de otra expansión o archivo propio (ver logos.py)
function artOf(s) { // la carta más especial con foto, para la placa de las expansiones sin logo
  if (!arts || artKey[0] !== extra || artKey[1] !== liga || artKey[2] !== cards) {
    arts = new Map(); artKey = [extra, liga, cards];
    for (const c of cards) { const k = (!/Trainer|Energy/.test(tyOf(c)) && !/energ/i.test(c.en) ? 10 : 0) + rk(c), o = arts.get(c.set); if (o && k <= o.k) continue; const id = imgUrl(c, 0) ? c.id : c.tw; if (id && imgUrl(byId.get(id), 0)) arts.set(c.set, { k, id, c }); }
  }
  return arts.get(s);
}
const plate = s => { const a = artOf(s), n = s.ab || s.id.replace('ja:', '').slice(0, 6).toUpperCase(); return `<span class="plt"${a ? tint(a.c.id) : ''}>${a ? `<img class="pa" loading="lazy" src="${esc(imgUrl(byId.get(a.id), 0))}" alt="">` : ''}<b>${esc(n)}</b></span>`; };
const logo = s => { const v = s.ja ? '' : logos[s.id], u = !v ? '' : v.endsWith('.webp') ? `logos/${v}` : `https://assets.tcgdex.net/${v.includes('/') ? 'en/' + v : `${v}/${s.p}`}/logo.webp`; return u ? `<img class="lg${/^(promo|kit)/.test(v) ? ' dk' : ''}" loading="lazy" data-s="${esc(s.id)}" src="${esc(u)}" alt="">` : plate(s); };
addEventListener('error', e => { const i = e.target; if (i?.tagName !== 'IMG') return; if ((i.classList.contains('pa') || i.classList.contains('dai'))) return i.remove(); if (i.classList.contains('lg')) { const s = sets.find(s => s.id === i.dataset.s); return s ? i.outerHTML = plate(s) : i.remove(); } if (i.srcset) { i.removeAttribute('srcset'); e.stopPropagation(); return; } if (i.closest('.pic')) { const p = document.createElement('div'); p.className = 'ph'; p.textContent = i.alt; i.replaceWith(p); } }, true);

const shelf = (l, foot) => `<div class="shelf">${l.map(x => `<button class="card${special(x.c)}"${tint(x.c)} data-a="card" data-c="${esc(x.c)}"${x.s ? ` data-st="${esc(x.s)}"` : ''}>${pic(x.c, 2, x.g, x.v)}<strong>${esc(nameOf(x.c))}</strong>${foot(x)}</button>`).join('')}</div>`;
let tops = new Map();
function best(s) { // las más especiales de una expansión, con imagen
  if (!tops.has(s.id)) { const l = cards.filter(c => c.set === s && c.f && rk(c) >= 4); const pk = c => /Trainer|Energy/.test(tyOf(c)) || /energ/i.test(c.en + c.es) ? 1 : 0; tops.set(s.id, l.sort((a, b) => pk(a) - pk(b) || rk(b) - rk(a) || (parseInt(b.num) || 0) - (parseInt(a.num) || 0)).slice(0, 12)); } return tops.get(s.id);
}
function setTile(s, extra = '') { return `<button class="exp" data-a="album" data-v="${esc(s.id)}"><span class="exl">${logo(s)}</span><strong>${esc(s.es)}</strong><span class="dim num">${esc((extra ? [s.ab, s.d.slice(0, 4)] : [s.ab, s.n ? s.n + ' cartas' : '']).filter(Boolean).join(' · '))}</span>${extra}</button>`; }
function setHead(s, got, total) { // portada de una expansión
  const b = best(s), pc = total ? got / total * 100 : 0;
  return `<section class="sethd"${b[0] ? tint(b[0].id) : ''}><button data-a="fset" data-v="">‹ Expansiones</button><div class="setid"><span class="exl">${logo(s)}</span><div><h1>${esc(s.es)}</h1>${s.ja && s.en !== s.es ? `<p class="dim" lang="ja">${esc(s.en)}</p>` : ''}<p class="num">${esc([s.ab, s.d && fecha(s.d)].filter(Boolean).join(' · '))}</p></div></div><p class="num"><b>Tienes ${got} de ${total}</b>${got ? ` · ${pc < 1 ? 'menos de 1' : Math.floor(pc)}%` : ''}</p><div class="bar2"><i style="width:${got ? Math.max(1.5, pc) : 0}%"></i></div>${goalBtn(s)}</section>${b.length > 3 ? `<h2>Las más especiales</h2>${shelf(b.map(c => ({ c: c.id, g: M.g })), x => { const c = byId.get(x.c); return `<span class="ln">${sym(c)}${esc(rarOf(c))}</span>`; })}<h2>Todas las cartas</h2>` : ''}`;
}
const typeDots = (a, on, only) => `<div class="tys" role="group" aria-label="Tipo de carta">${Object.keys(TINT).filter(t => !only || only.has(t)).map(t => `<button data-a="${a}" data-v="${t}" class="${on === t ? 'on' : ''}" aria-pressed="${on === t}" style="--t:${TINT[t]}"><i></i>${TYPE[t]}</button>`).join('')}</div>`;

/* ---------- portada ---------- */
const ICON = {
  cart: '<path d="M3 4h2l2.4 11h10.4L20 7H6"/><circle cx="9" cy="19" r="1.4"/><circle cx="16.5" cy="19" r="1.4"/>',
  scan: '<path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3"/><rect x="8.5" y="7" width="7" height="10" rx="1"/>', find: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>', sale: '<path d="M4 12l8-8h7v7l-8 8z"/><circle cx="15.5" cy="8.5" r="1.3"/>', trade: '<path d="M4 8h15l-4-4M20 16H5l4 4"/>', duel: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>', game: '<path d="M4 12.5l5 5L20 6.5"/>', cards: '<rect x="4" y="3" width="11" height="15" rx="2"/><path d="M18 7l2 .6-3 13L8 18.6"/>', deck: '<path d="M3 8l9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>', cup: '<path d="M7 4h10v5a5 5 0 01-10 0zM7 6H3c0 4 2 5 4 5M17 6h4c0 4-2 5-4 5M12 14v4M8 21h8M9 18h6"/>'
};
const ic = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
const MAP = [['Mi colección', 'cards', [['Mis cartas', 'cards:cards'], ['Carpetas y cajas', 'cards:bind'], ['Guardar mis cartas', 'store'], ['¿Dónde está?', 'donde'], ['Avance por expansión', 'cards:sets'], ['Cartas que busco', 'cards:wish'], ['Cartas prestadas', 'loans'], ['Compartir mis cartas', 'share'], ['Vitrina 3D', 'show3', 'mine'], ['Pegar una lista', 'paste']]],
  ['Comprar y vender', 'trade', [['Historial', 'movs:hist'], ['Mi lista en venta', 'movs:offer'], ['Sobres abiertos', 'movs:packs'], ['Mi ganancia', 'movs:gain']]],
  ['Mazos', 'deck', [['Mis mazos', 'decks:mine'], ['Mejorar un mazo', 'betterlist'], ['Recomendados de torneos', 'decks:meta']]],
  ['Jugar', 'cup', [['Partidas', 'games:log'], ['Entrenar con mi mazo', 'trainlist'], ['Metas y medallas', 'quests'], ['Modo partida', 'duel'], ['Planes contra cada mazo', 'vslist'], ['Traer de TCG Live', 'live'], ['Torneos', 'games:tour'], ['Calendario', 'games:cal'], ['Estadísticas', 'games:stats'], ['Tu año Pokémon', 'year']]]];
const homeMap = () => `<h2>Todo lo que puedes hacer</h2><div class="hmap">${MAP.map(([t, i, l]) => `<section><h3>${ic(i)}${t}</h3>${l.map(([n, a, v]) => a.includes(':') ? `<button data-a="go" data-v="${a}">${n}</button>` : `<button data-a="${a}"${v ? ` data-v="${v}"` : ''}>${n}</button>`).join('')}</section>`).join('')}</div>`;
function homeHtml() {
  const items = holdings().filter(i => byId.has(i.c)), total = worth(items), seen = new Set(), top = items.slice().sort((a, b) => (b.p || 0) - (a.p || 0)).filter(i => !seen.has(i.c) && seen.add(i.c)).slice(0, 5).map(i => ({ c: i.c, g: i.g, v: i.s.split('|')[0] }));
  const demo = top.length ? [] : sets.filter(s => !s.ja).slice(-24).flatMap(s => best(s).slice(0, 1)).slice(-5).map(c => ({ c: c.id, g: 'es', v: '' })), F5 = top.length ? top : demo, mid5 = F5.length > 2 ? [F5[3], F5[1], F5[0], F5[2], F5[4]].filter(Boolean) : F5;
  const quick = [['scan', 'Escanear', 'data-a="scan"', 1], ['find', 'Buscar carta', 'data-a="qfocus"'], ['sale', 'Vender', 'data-a="mov" data-v="sale"'], ['trade', 'Cambiar', 'data-a="mov" data-v="trade"'], ['game', 'Anotar partida', 'data-a="go" data-v="games:log"'], ['pack', 'Abrir sobres', 'data-a="pack"']];
  const last = [], had = new Set(); for (const r of all('mov').sort((a, b) => b.date.localeCompare(a.date) || (b.t || 0) - (a.t || 0))) for (const x of (r.in || []).slice().reverse()) if (last.length < 12 && byId.has(x.c) && !had.has(x.c)) { had.add(x.c); last.push({ c: x.c, g: lg(x), v: x.v || '', s: sk(x), d: r.date }); }
  return `<section class="hero"${F5[0] ? tint(F5[0].c) : ''}><${top.length ? 'button data-a="show3" data-v="mine" aria-label="Ver mis mejores cartas en 3D"' : 'div'} class="hfan n${mid5.length}">${mid5.map((x, i) => `<span style="--i:${i - (mid5.length - 1) / 2}">${pic(x.c, 2, x.g, x.v)}</span>`).join('')}</${top.length ? 'button' : 'div'}>
  <div class="htx">${top.length ? `<p>Mi colección</p><h1 class="num">${money(total)}</h1><p class="num">${units(items)} cartas, ${items.length} distintas</p><button data-a="go" data-v="cards:cards">Ver mis cartas</button>` : `<h1>Empieza tu colección</h1><p>Muestra una carta a la cámara o escribe su nombre. El precio aparece solo.</p><button class="pri" data-a="scan">Escanear mi primera carta</button>`}</div></section>
  <div class="quick">${quick.map(([i, t, a, p]) => `<button ${a} class="${p ? 'pri' : ''}">${ic(i)}<span>${t}</span></button>`).join('')}</div>
  ${newsHtml()}
  ${questHome()}
  ${goalsHtml()}
  ${hotDecks()}
  ${last.length ? `<h2>Últimas que agregaste</h2>${shelf(last, x => `<b class="num">${money(price(x.c, x.v, x.g))}</b>`)}` : ''}
  ${top.length ? `<h2>Cómo va el valor</h2>${chart(total)}${movers(items)}` : ''}${homeMap()}`;
}
