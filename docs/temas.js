'use strict';
/* Colecciones por versión y por tema. Se carga antes que app.js. Usa las metas de metas.js: registro goal:<s> { s, all, vx }.
   all: 0 numeradas, 1 con secretas, 2 todas las versiones. s de un tema: th:p<número de Pokédex>:<idioma> o th:r<rareza>:<idioma>. */
let vbulk = null, vbAt = 0; // versiones.json, solo cuando hace falta
async function loadVb() { if (vbulk || Date.now() - vbAt < 15000) return; vbAt = Date.now(); vbulk = await kvGet('vbulk') || null; if (vbulk && vbulk.at0 > Date.now() - 864e5) return vbDone(); try { const x = await getJson('versiones.json'); if (x?.v) { vbulk = { ...x, at0: Date.now() }; kvSet('vbulk', vbulk); } } catch {} vbDone(); }
const vbDone = () => { if (!vbulk) return; if (cur?.k === 'goal') reDraw(drawGoal); else softRender(); };
const vbUsd = (id, v) => { const c = byId.get(id); return c && vbulk?.v[v]?.[c.set.id]?.[c.l] || null; };
const VX0 = ['', 'h', 'r', 'l', 'm', 'p'], VXN = { '': 'Principal', h: 'Holo', r: 'Reverse', f: '1ª edición', l: 'Liga', m: 'Liga holo', g: 'Regional', p: 'Prerelease' };
const vxOf = id => (cur?.k === 'goal' && cur.s === id && cur.vx) || goalOf(id)?.vx || VX0;
const ownV = (o, v, g) => !!o && Object.entries(o.st).some(([s, n]) => { const p = s.split('|'); return n > 0 && (p[0] || '') === v && (!g || p[1] === g); });
function verStat(L, st, g, vx) { const U = L.flatMap(c => Object.keys(vOpts(c)).filter(v => vx.includes(v)).map(v => ({ c, v }))); return { U, miss: U.filter(x => !ownV(st.get(x.c.id), x.v)).map(x => ({ ...x, p: price(x.c.id, x.v, g) ?? convert(vbUsd(x.c.id, x.v), 'USD') })) }; }
const vxChips = G => { const has = new Set(G.L.flatMap(c => Object.keys(vOpts(c)))), on = vxOf(G.s.id); return `<div class="chips" role="group" aria-label="Qué versiones cuentan">${Object.keys(VXN).filter(k => has.has(k)).map(k => `<button data-a="goalvx" data-v="${k}" class="${on.includes(k) ? 'on' : ''}" aria-pressed="${on.includes(k)}">${VXN[k]}</button>`).join('')}</div>`; };

/* ---------- temas ---------- */
const isTh = s => String(s).startsWith('th:'), TRAR = { 'Special illustration rare': 'Ilustraciones especiales', 'Illustration rare': 'Ilustraciones raras', 'Hyper rare': 'Híper raras doradas', 'Mega Hyper Rare': 'Mega híper raras', 'Secret Rare': 'Secretas', 'Radiant Rare': 'Radiantes', 'Amazing Rare': 'Asombrosas', 'ACE SPEC Rare': 'AS TÁCTICO', 'Shiny rare': 'Brillantes', 'Rare Shining': 'Shining clásicas', 'Rare PRIME': 'Prime', LEGEND: 'LEGEND', 'Rare Holo LV.X': 'Nivel X' };
let thMemo = { k: '', m: new Map() };
function thOf(s) { // datos del tema: nombre, cartas e idioma
  const k = `${cards.length}|${catAt}`; if (thMemo.k !== k) thMemo = { k, m: new Map() }; if (thMemo.m.has(s)) return thMemo.m.get(s); const [, a, g = ''] = s.split(':'), ja = g === 'ja', what = a.slice(1); let name = '', L = [];
  if (a[0] === 'p') { dexIndex(); name = DEXN[what - 1]; L = dxAll.get(+what) || []; } else { const r = decodeURIComponent(what); name = TRAR[r] || r; L = cards.filter(c => (rars[c.ra] || '').trim() === r); }
  L = L.filter(c => c.set.ja === ja && !c.lb && (ja || !g || c.f & LBIT[g])).sort((x, y) => y.s - x.s || x.num.localeCompare(y.num, 'es', { numeric: true })); if (!name) return null;
  const o = { id: s, th: 1, es: name + (g ? ` en ${LANG[g].toLowerCase()}` : ''), name, g, L }; thMemo.m.set(s, o); return o;
}
function themeStat(s) {
  const t = thOf(s), st = stock(), g = t.g || (M.g === 'ja' ? 'es' : M.g), ok = c => { const o = st.get(c.id); return o?.total > 0 && (!t.g || t.g === 'ja' || Object.entries(o.st).some(([k, n]) => n > 0 && k.split('|')[1] === t.g)); }, miss = t.L.filter(c => !ok(c)).map(c => ({ c, v: '', p: price(c.id, '', g) })), priced = miss.filter(x => x.p > 0).sort((a, b) => a.p - b.p);
  let sum = 0; const cum = priced.map(x => sum += x.p); return { s: t, U: t.L, L: t.L, B: t.L, two: false, g, got: t.L.length - miss.length, miss, priced, cum, sum, dup: 0 };
}
const goalPic = s => { if (!s.th) return logo(s); const st = stock(), c = s.L.find(c => st.get(c.id)?.total > 0 && imgUrl(c, 0)) || s.L.slice().sort((a, b) => rk(b) - rk(a) || b.s - a.s).find(c => imgUrl(c, 0)); return c ? `<span class="tha"${tint(c.id)}><span class="da">${artImg(c.id)}</span></span>` : ''; };
const goalOk = r => cards.length && (isTh(r.s) ? !!thOf(r.s)?.L.length : sets.some(s => s.id === r.s));
function thGal(G) { // todas las cartas del tema: las que faltan, apagadas
  const no = new Set(G.miss.map(x => x.c.id)), l = G.L.slice(0, cur.gal || 36); return `<h2>Tu colección</h2><div class="grid thg">${l.map(c => `<button class="card${no.has(c.id) ? ' no' : special(c.id)}"${tint(c.id)} data-a="card" data-c="${esc(c.id)}"${G.s.g && G.s.g !== 'ja' ? ` data-g="${G.s.g}"` : ''} aria-label="${esc(nameOf(c.id))}, ${esc(c.set.es)}, ${no.has(c.id) ? 'te falta' : 'la tienes'}">${pic(c.id, 2, G.g)}<small>${esc(c.set.es)}</small></button>`).join('')}</div>${G.L.length > l.length ? `<div class="tools"><button data-a="thmore">Ver más (${G.L.length - l.length})</button></div>` : ''}`;
}
const thLang = G => { const [, a] = G.s.id.split(':'); return `<div class="seg" role="group" aria-label="Idioma">${[['', 'Cualquiera'], ['es', 'Español'], ['en', 'Inglés'], ['ja', 'Japonés']].map(([k, t]) => `<button data-a="thg" data-v="th:${a}${k ? ':' + k : ''}" class="${G.s.g === k ? 'on' : ''}" aria-pressed="${G.s.g === k}">${t}</button>`).join('')}</div>`; };
let thq = '';
function drawThemes() {
  const R = all('goal').filter(r => isTh(r.s) && goalOk(r)); sheet(`${head('Colecciones por tema')}${R.length ? `<div class="gls">${R.map(r => goalLine(r.s, themeStat(r.s))).join('')}</div><h2>Crear otra</h2>` : '<p>Junta todas las cartas de un Pokémon o de un tipo de rareza, de cualquier expansión.</p>'}
  <input id="thq" value="${esc(thq)}" placeholder="Buscar un Pokémon" aria-label="Buscar un Pokémon" autocomplete="off"><div id="thl">${favGrid(thq, 'thp')}</div><h2>Por rareza</h2><div class="chips">${Object.entries(TRAR).filter(([k]) => thOf('th:r' + encodeURIComponent(k)).L.length).map(([k, t]) => `<button data-a="thgo" data-v="th:r${encodeURIComponent(k)}">${t}</button>`).join('')}</div>`);
}
const goalLine = (s, G) => `<button class="gl" data-a="goal" data-v="${esc(s)}"><span class="exl">${goalPic(G.s)}</span><span class="gli"><strong>${esc(G.s.es)}</strong><small class="num">${G.miss.length ? `${G.miss.length === 1 ? 'Falta 1' : `Faltan ${G.miss.length}`}${G.ver ? ` ${G.miss.length === 1 ? 'versión' : 'versiones'}` : G.miss.length === 1 ? ' carta' : ' cartas'}${G.priced.length ? `, ${money(G.sum)}` : ''}` : '¡Completa!'}</small><span class="bar2"><i style="width:${G.got ? Math.max(1.5, G.got / G.U.length * 100) : 0}%"></i></span></span><b class="num">${pctOf(G.got, G.U.length)}%</b></button>`;
document.addEventListener('input', e => { if (e.target.id === 'thq') { thq = e.target.value; $('#thl').innerHTML = favGrid(thq, 'thp'); } });
const THEME = {
  themes: () => { thq = ''; cur = { k: 'themes' }; drawThemes(); $('#sheet').scrollTop = 0; }, thp: e => ACT.thgo({ v: 'th:p' + e.v }), thgo: e => { const s = e.v; if (!thOf(s)?.L.length) return toast('No encontré cartas de ese tema'); ACT.goal({ v: s }); $('#sheet').scrollTop = 0; },
  thg: e => { if (!thOf(e.v)?.L.length) return toast('No hay cartas en ese idioma'); const old = goalOf(cur.s); cur = { k: 'goal', s: e.v, all: 0 }; if (old && !goalOf(e.v)) putAll([{ ...old, del: 1 }, { id: goalId(e.v), type: 'goal', s: e.v, all: 0 }]); reDraw(drawGoal); }, thmore: () => { cur.gal = (cur.gal || 36) + 72; reDraw(drawGoal); },
  goalvx: e => { const l = vxOf(cur.s), n = l.includes(e.v) ? l.filter(k => k !== e.v) : [...l, e.v]; if (!n.length) return toast('Deja al menos una versión'); cur.vx = n; cur.n = null; const r = goalOf(cur.s); if (r) put({ ...r, vx: n }); reDraw(drawGoal); },
};
