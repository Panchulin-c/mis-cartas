'use strict';
/* Plan contra cada mazo: mis notas, mi porcentaje y las cartas clave del rival, a la vista antes de jugar. Se carga antes que app.js. */
const vk = s => { const n = norm(s || ''); return n.replace(/\bex\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim() || n.trim(); }; // "Dragapult ex" y "dragapult" son el mismo rival
const vsRec = o => { const r = recs.get('vs:' + vk(o)); return r && !r.del ? r : null; }, vsMeta = o => metaAll().find(d => vk(d.name) === vk(o));
const vsGames = (o, d) => all('game').filter(x => vk(x.opp) === vk(o) && (!d || x.deck === d)).sort((a, b) => b.date.localeCompare(a.date) || (b.t || 0) - (a.t || 0));
const vsNote = (o, d) => { const n = vsRec(o)?.n || {}; return [d && n[d], n['*']].filter(Boolean).join('\n'); };
const oneName = () => { const m = {}; return x => x.opp ? m[vk(x.opp)] ??= vsRec(x.opp)?.opp || x.opp : x.opp; }; // junta las formas de escribir un mismo rival
const ownDeck = d => { const r = recs.get(d); return r && !r.del ? r : null; };
function vsTurn(L) { // partir primero o segundo, cuando hay con qué comparar
  const a = tally(L.filter(x => x.first === true)), b = tally(L.filter(x => x.first === false)); if (!a.n && !b.n) return ''; const t = [a.n && `Primero ${a.pct}% (${a.n})`, b.n && `segundo ${b.pct}% (${b.n})`].filter(Boolean).join(' · ');
  return t[0].toUpperCase() + t.slice(1) + (a.n > 2 && b.n > 2 && Math.abs(a.pct - b.pct) >= 20 ? `. Te va mejor partiendo ${a.pct > b.pct ? 'primero' : 'segundo'}` : '');
}
function vsCard(o, d) { // resumen para antes de jugar
  if (!vk(o) || vk(o) === 'bye') return ''; const L = vsGames(o, d), all_ = d ? vsGames(o) : L, t = tally(L.length ? L : all_), n = vsNote(o, d), turn = vsTurn(L.length ? L : all_);
  if (!t.n && !n && !vsMeta(o)) return ''; const dk = ownDeck(d);
  return `<button class="vsc" data-a="vs" data-v="${esc(o)}" data-id="${esc(d || '')}">${versus(artId(d), artText(o), dk?.name || '', vsRec(o)?.opp || o)}<span><strong>Contra ${esc(vsRec(o)?.opp || o)}</strong>${t.n ? `<small class="num">${t.w} ganadas, ${t.l} perdidas${t.t ? `, ${t.t} empates` : ''}${dk && L.length ? ` con ${esc(dk.name)}` : dk && L.length !== all_.length ? ' con otros mazos' : ''}${turn ? `<br>${turn}` : ''}</small>` : '<small>Todavía no has jugado contra este mazo</small>'}</span>${t.n ? `<b class="num">${t.pct}%</b>` : ''}<em>${n ? esc(n) : 'Escribir mi plan'}</em></button>`;
}
const logDeck = () => gv.sub === 'tour' && gv.id ? recs.get(gv.id)?.deck : g.deck;
const vsLive = () => { const e = $('#vsp'); if (e) e.innerHTML = vsCard(g.opp, logDeck()); };
const VS_TIPS = ['Partir primero', 'Partir segundo', 'Cuidar mi banca', 'Atacar su banca', 'Guardar Órdenes de Jefes', 'Quitarle Energías', 'Cuidado con que me cambie la mano', 'Ir rápido por los premios'];
const vsPokes = d => { const seen = new Set(); return metaLines(d).filter(l => byId.has(l.c) && !basicE(l.c) && !seen.has(same(l.c)) && seen.add(same(l.c))).sort((a, b) => (kindOf(a.c) !== 'Pokemon') - (kindOf(b.c) !== 'Pokemon') || / ex$/i.test(byId.get(b.c).en) - / ex$/i.test(byId.get(a.c).en) || b.q - a.q); };
const mineBy = () => all('deck').sort((a, b) => a.name.localeCompare(b.name));
function drawVs() {
  const { o, d } = cur, M0 = vsMeta(o), D = mineBy(), L = vsGames(o, d === '*' ? '' : d), t = tally(L), turn = vsTurn(L), n = vsRec(o)?.n || {}, txt = n[d] || '', K = M0 ? vsPokes(M0) : [], rows = L.filter(x => x.note || x.an).slice(0, 6), sh_ = (rec30.decks.find(x => vk(x.name) === vk(o))?.n || 0) / (rec30.n || 1) * 100;
  sheet(`${head(`Contra ${vsRec(o)?.opp || o}`)}${d !== '*' && versus(artId(d), artText(o), ownDeck(d)?.name || '', vsRec(o)?.opp || o) || banner(artText(o))}${cur.day ? `<button class="link" data-a="dia" data-id="${esc(cur.day)}">‹ Día de torneo</button>` : ''}${cur.back ? '<button class="link" data-a="vslist">‹ Todos los rivales</button>' : ''}
  ${D.length ? `<label>Jugando con<select id="vsdk"><option value="*"${d === '*' ? ' selected' : ''}>Cualquier mazo</option>${D.map(x => `<option value="${esc(x.id)}"${x.id === d ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}
  ${t.n ? `<div class="sum vsm"><h1 class="num">${t.pct}%</h1><p>${t.w} ganadas, ${t.l} perdidas, ${t.t} empates${turn ? `<br><span class="dim num">${turn}</span>` : ''}</p></div>${meter(t)}` : `<p class="dim">Todavía no has jugado contra este mazo${d === '*' ? '' : ' con el tuyo'}.</p>`}
  <label class="vsl">Mi plan<textarea id="vst" rows="5" placeholder="Qué hacer, qué evitar y qué cartas guardar">${esc(txt)}</textarea></label><p class="dim">Se guarda solo.${d !== '*' && n['*'] ? ` Con cualquier mazo: ${esc(n['*'])}` : ''}</p>
  <div class="chips strip vst">${VS_TIPS.map(x => { const on = txt.split('\n').includes(x); return `<button data-a="vstip" data-v="${esc(x)}" class="${on ? 'on' : ''}" aria-pressed="${on}">${esc(x)}</button>`; }).join('')}</div>
  ${qLive().some(r => r.q === 'beat' && vk(r.o) === vk(o)) ? '' : `<button data-a="qbeat" data-v="${esc(o)}">${ic('cup')} Meta: ganarle 3 veces</button>`}
  ${K.length ? `<h2>Lo que suele llevar</h2><p class="dim num">Lista de torneo${sh_ >= .1 ? `. Lo juega el ${pct1(sh_)} de los jugadores` : ''}.</p><div class="vsk">${K.slice(0, cur.more ? 99 : 8).map(l => `<button data-a="vscard" data-c="${esc(l.c)}" aria-label="Ver ${esc(nameOf(l.c))}">${pic(l.c)}<span class="q num">${l.q}</span></button>`).join('')}</div>${K.length > 8 && !cur.more ? '<div class="tools"><button data-a="vsmore">Ver todas</button></div>' : ''}` : ''}
  ${rows.length ? `<h2>Tus notas de partidas</h2>${rows.map(x => `<div class="row"><span class="tag ${x.res === 'W' ? 'win' : x.res === 'L' ? 'loss' : ''}">${{ W: 'Ganada', L: 'Perdida', T: 'Empate' }[x.res]}</span><button class="t" data-a="${x.an ? 'rev' : 'gedit'}" data-id="${esc(x.id)}">${esc(x.note || 'Ver el repaso')}<small>${esc([deckOf(x), fecha(x.date)].join(' · '))}</small></button></div>`).join('')}` : ''}`);
}
let vsT = 0;
function vsSave(o, d, txt) {
  clearTimeout(vsT); const old = vsRec(o), n = { ...old?.n }; txt = txt.trim(); if ((n[d] || '') === txt) return; if (txt) n[d] = txt; else delete n[d];
  put({ ...(old || { id: 'vs:' + vk(o), type: 'vs', opp: vsMeta(o)?.name || o }), n, ...Object.keys(n).length ? { del: 0 } : { del: 1 } }); if ($('#duel').open) drawDu();
}
const vsFlush = () => { if (cur?.k === 'vs' && $('#vst')) vsSave(cur.o, cur.d, $('#vst').value); };
function drawVsList() {
  cur = { k: 'vsl' }; const m = new Map(), add = o => { const k = vk(o); if (k && k !== 'bye' && !m.has(k)) m.set(k, vsRec(o)?.opp || o); }; for (const r of all('vs')) add(r.opp); const ps = m.size; for (const o of oppList(all('game'))) add(o); for (const d of metaAll()) if (m.size < ps + 20) add(d.name);
  const l = [...m.values()].map(o => ({ o, t: tally(vsGames(o)), p: vsRec(o), d: vsMeta(o) })).sort((a, b) => !!b.p - !!a.p || b.t.n - a.t.n || (b.d?.n || 0) - (a.d?.n || 0));
  sheet(`${head('Planes contra cada mazo')}<p class="dim">Toca un rival para ver cómo te va y escribir tu plan. Aparecerá solo cuando lo elijas al anotar una partida.</p>${l.map(({ o, t, p, d }) => `<button class="vsr" data-a="vs" data-v="${esc(o)}" data-back="1">${dart(artText(o).slice(0, 1)) || '<span class="das"><i class="da"></i></span>'}<span><strong>${esc(o)}</strong><small>${p ? esc(Object.values(p.n).join(' ').replace(/\n/g, ', ')) : 'Sin plan'}</small></span><b class="num">${t.n ? `${t.pct}%` : ''}</b></button>`).join('')}`);
}
const VSP = {
  vs: e => { if (cur?.k === 'vs') vsFlush(); cur = { k: 'vs', o: e.v, d: ownDeck(e.id) ? e.id : ownDeck(g.deck) && !e.back && vsRec(e.v)?.n[g.deck] ? g.deck : '*', back: !!e.back, day: e.day || '' }; drawVs(); $('#sheet').scrollTop = 0; }, vslist: () => { vsFlush(); drawVsList(); $('#sheet').scrollTop = 0; },
  vstip: (e, b) => { const t = $('#vst'), l = t.value.split('\n').filter(x => x.trim()), i = l.indexOf(e.v), alt = { 'Partir primero': 'Partir segundo', 'Partir segundo': 'Partir primero' }[e.v]; if (i >= 0) l.splice(i, 1); else l.push(e.v); if (i < 0 && l.includes(alt)) l.splice(l.indexOf(alt), 1); t.value = l.join('\n'); vsTips(); vsFlush(); },
  vsmore: () => { vsFlush(); cur.more = true; drawVs(); }, vscard: e => { const l = vsPokes(vsMeta(cur.o)); open3(l.map(x => ({ c: x.c, v: '', g: M.g === 'ja' ? 'es' : M.g })), l.findIndex(x => x.c === e.c)); },
};
const vsTips = () => { const l = $('#vst').value.split('\n').map(x => x.trim()); for (const b of document.querySelectorAll('[data-a=vstip]')) { const on = l.includes(b.dataset.v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } };
document.addEventListener('input', e => { if (e.target.id === 'vst') { vsTips(); clearTimeout(vsT); const { o, d } = cur, v = e.target; vsT = setTimeout(() => vsSave(o, d, v.value), 700); } if (e.target.id === 'opp') { g.opp = e.target.value; vsLive(); } });
document.addEventListener('change', e => { const t = e.target; if (t.id === 'vst') vsFlush(); if (t.id === 'vsdk') { cur.d = t.value; drawVs(); } if (t.id === 'duvs' && du) { du.opp = t.value; saveDu(); drawDu(); } });
const duVs = () => `<div class="dvs"><label>¿Contra qué mazo juegas?<select id="duvs"><option value="">Sin elegir</option>${[...new Set([du.opp, ...oppList(all('game')), ...metaAll().slice(0, 30).map(d => d.name)].filter(x => x && x !== 'Bye'))].map(o => `<option${o === du.opp ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>${vsCard(du.opp, du.deck)}</div>`;
document.addEventListener('visibilitychange', () => { if (document.hidden && document.querySelector('#vst')) vsFlush(); });
