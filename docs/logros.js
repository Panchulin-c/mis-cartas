'use strict';
/* Metas de juego y medallas. Se carga antes que app.js.
   Registro quest { q: beat|win|play|train, o rival, d mazo, n cuántas, b cuántas llevaba al empezar, at fecha, done fecha }. Las medallas se calculan con los datos, no se guardan. */
const QK = { beat: ['Ganarle a un mazo', 'cup'], win: ['Ganar partidas', 'cup'], play: ['Jugar partidas', 'deck'], train: ['Entrenar', 'star'] };
const qCount = r => r.q === 'train' ? trRec().days : all('game').filter(x => !isBye(x) && (!r.d || x.deck === r.d) && (r.q === 'play' || x.res === 'W') && (r.q !== 'beat' || vk(x.opp) === vk(r.o))).length;
const qNow = r => Math.max(0, Math.min(r.n, qCount(r) - r.b)), qLive = () => all('quest').filter(r => !r.done), qDone = () => all('quest').filter(r => r.done).sort((a, b) => b.done.localeCompare(a.done) || b.t - a.t);
const qTxt = r => { const d = r.d && recs.get(r.d)?.name, w = d ? ` con ${d}` : '', p = r.n === 1 ? '1 partida' : `${r.n} partidas`; return r.q === 'beat' ? `Gana ${p} contra ${r.o}${w}` : r.q === 'win' ? `Gana ${p}${w}` : r.q === 'play' ? `Juega ${p}${w}` : `Entrena ${r.n === 1 ? '1 día' : `${r.n} días`}`; };
const qArt = r => { const l = r.q === 'beat' ? artText(r.o) : r.d ? artId(r.d) : []; return dart(l.slice(0, 1)) || `<i class="ni">${ic(QK[r.q][1])}</i>`; };
const mkQuest = (q, n, x = {}) => { const r = { id: uid(), type: 'quest', q, n, ...x, at: today() }; r.b = qCount(r); return r; }, qSame = (a, b) => a.q === b.q && vk(a.o) === vk(b.o) && (a.d || '') === (b.d || '');
function qIdeas() { // tres metas a la medida de cómo te va
  const G = all('game').filter(x => !isBye(x) && x.opp), one = oneName(), by = new Map(), L = []; for (const x of G) { const k = one(x); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  const hard = [...by].map(([o, l]) => ({ o, t: tally(l) })).filter(x => x.t.l >= 2 && x.t.pct < 50).sort((a, b) => a.t.pct - b.t.pct || b.t.l - a.t.l)[0]; if (hard) L.push([mkQuest('beat', hard.t.pct < 25 ? 1 : 3, { o: hard.o }), `Difícil: le ganas el ${hard.t.pct}%`]);
  const top = (rec30.live?.decks || rec30.decks).find(d => !by.has(d.name) && vk(d.name) !== vk(hard?.o)); if (top) L.push([mkQuest('beat', 1, { o: top.name }), 'Muy jugado y nuevo para ti']);
  const dk = recs.get(g.deck); if (dk && !dk.del && dk.type === 'deck') L.push([mkQuest('play', 5, { d: dk.id }), 'Para conocerlo mejor']); L.push([mkQuest('win', 3), 'Con el mazo que quieras']); if (dk && !dk.del) L.push([mkQuest('train', 3), '5 preguntas por ronda']);
  return L.filter(([r]) => !qLive().some(x => qSame(x, r))).slice(0, 3);
}
function medals() { // [clave, icono, nombre, llevo, niveles, unidad]
  const G = all('game').filter(x => !isBye(x)).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)), T = trRec(), to = tours(); let k = 0, run = 0; for (const x of G) { k = x.res === 'W' ? k + 1 : 0; run = Math.max(run, k); }
  return [['w', 'cup', 'Victorias', G.filter(x => x.res === 'W').length, [1, 10, 50, 100], 'partidas ganadas'], ['r', 'star', 'En racha', run, [3, 5, 10], 'ganadas seguidas'], ['o', 'game', 'Cazador', new Set(G.filter(x => x.res === 'W' && x.opp).map(x => vk(x.opp))).size, [3, 10, 20], 'mazos distintos vencidos'],
    ['t', 'duel', 'Torneos', to.length, [1, 5, 20], 'torneos jugados'], ['8', 'cup', 'Top 8', to.filter(r => r.pos && r.pos <= 8 && (!r.n || r.n > 8)).length, [1, 5, 10], 'veces entre los 8 mejores'], ['e', 'cards', 'Estudio', T.ok, [10, 50, 200], 'respuestas correctas'], ['m', 'star', 'Memoria', T.best, [5, 10, 25], 'aciertos seguidos'],
    ['q', 'game', 'Metas', qDone().length, [1, 5, 15], 'metas cumplidas'], ['c', 'cards', 'Colección', units(holdings().filter(i => i.q > 0)), [50, 250, 1000], 'cartas']].map(([k, i, n, v, L, u]) => { const lv = L.filter(x => v >= x).length; return { k, i, n, v, L, u, lv, next: L[lv], m: !lv ? 0 : lv === L.length ? 3 : lv > 1 ? 2 : 1 }; });
}
const METAL = ['', 'Bronce', 'Plata', 'Oro'], nl = n => n.toLocaleString('es-CL');
const medalHtml = m => `<div class="md m${m.m}"><i>${ic(m.i)}</i><strong>${m.n}</strong><small class="num">${m.next ? `${nl(m.v)} de ${nl(m.next)}` : nl(m.v)}</small><small>${m.u}</small>${m.m ? `<span class="sr">Medalla de ${METAL[m.m].toLowerCase()}</span>` : ''}</div>`;
const qRow = (r, end) => { const n = qNow(r); return `<div class="qr">${qArt(r)}<div><strong>${esc(qTxt(r))}</strong><span class="bar2"><i style="width:${n / r.n * 100}%"></i></span><small class="num">${n} de ${r.n}</small></div>${end}</div>`; };
function drawQuests() {
  const L = qLive(), I = qIdeas(), M = medals(), D = qDone(), D0 = all('deck').sort((a, b) => a.name.localeCompare(b.name)), f = cur.f, n = M.filter(m => m.m).length;
  sheet(`${head('Metas y medallas')}${L.length ? L.map(r => qRow(r, ibtn('qdel', 'x', `Quitar meta: ${esc(qTxt(r))}`, `data-id="${esc(r.id)}"`))).join('') : '<p>Elige una meta. Se marca sola cuando anotas tus partidas.</p>'}
  ${I.length ? `<h2>${L.length ? 'Agregar otra' : 'Para ti'}</h2>${I.map(([r, w], i) => `<button class="vsr" data-a="qidea" data-i="${i}">${qArt(r)}<span><strong>${esc(qTxt(r))}</strong><small>${esc(w)}</small></span><b class="qp" aria-hidden="true">+</b></button>`).join('')}` : ''}
  <details class="qf"${f.open ? ' open' : ''}><summary>Crear la mía</summary><label>Qué quieres lograr<select id="qk">${opts(Object.fromEntries(Object.entries(QK).map(([k, x]) => [k, x[0]])), f.q)}</select></label>${f.q === 'beat' ? `<label>Contra<input id="qo" value="${esc(f.o)}" list="qol" placeholder="Nombre del mazo rival" autocomplete="off"></label><datalist id="qol">${oppList(all('game')).map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : ''}${f.q !== 'train' && D0.length ? `<label>Con<select id="qd"><option value="">Cualquier mazo</option>${D0.map(d => `<option value="${esc(d.id)}"${d.id === f.d ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label>` : ''}<label>${f.q === 'train' ? 'Cuántos días' : 'Cuántas partidas'}<input id="qn" type="number" inputmode="numeric" min="1" max="500" value="${f.n}"></label><button class="pri" data-a="qmake">Fijar esta meta</button></details>
  <h2>Medallas <span class="dim num">${n} de ${M.length}</span></h2><div class="mds">${M.map(medalHtml).join('')}</div>
  ${D.length ? `<h2>Metas cumplidas</h2>${D.slice(0, 20).map(r => `<div class="qr dn">${qArt(r)}<div><strong>${esc(qTxt(r))}</strong><small>${esc(fecha(r.done))}</small></div><b class="qp ok" aria-hidden="true">✓</b></div>`).join('')}` : ''}`); cur.I = I;
}
function questHome() { // en Inicio y en Partidas: las que están en marcha
  const L = qLive(); return L.length ? `<div class="hdh"><h2>Metas de juego</h2><button class="link" data-a="quests">Ver medallas</button></div><div class="qrs">${L.slice(0, 3).map(r => qRow(r, r.q === 'train' ? '<button data-a="trainlist">Entrenar</button>' : '')).join('')}</div>` : '';
}
let festT = 0, qT = 0;
function fest(t, s, art, m) { // celebración arriba, sin tapar el Deshacer de abajo
  let f = $('#fest'); if (!f) { f = document.createElement('button'); f.id = 'fest'; f.dataset.a = 'quests'; f.setAttribute('aria-live', 'polite'); } const host = ['#v3', '#duel', '#scan', '#sheet'].map($).find(d => d?.open) || document.body; host.append(f);
  f.className = 'm' + m; f.innerHTML = `${art}<span><strong>${esc(t)}</strong><small>${esc(s)}</small></span>${calm() ? '' : Array.from({ length: 18 }, (_, i) => `<u style="--x:${Math.round(Math.random() * 100)}%;--d:${Math.round(Math.random() * 500)}ms;--h:${i * 47 % 360}"></u>`).join('')}`; f.hidden = false; navigator.vibrate?.([20, 50, 40]); clearTimeout(festT); festT = setTimeout(() => { f.hidden = true; }, 6000);
}
function questCheck() { // tras cada cambio: cierra las metas logradas y avisa de medallas nuevas
  if (guest) return; const L = [], ok = []; for (const r of all('quest')) { const y = qCount(r) - r.b >= r.n; if (!r.done && y) { ok.push(r); L.push({ ...r, done: today() }); } else if (r.done === today() && !y) { const { done, ...x } = r; L.push(x); } }
  if (L.length) putAll(L); if (!cards.length) return; const M = medals(); let was = null; try { was = JSON.parse(ls.get('med')); } catch { } const now = Object.fromEntries(M.map(m => [m.k, m.m]));
  const up = was && M.find(m => m.m > (was[m.k] || 0) && !(ok.length && m.k === 'q')); if (!was || M.some(m => m.m > (was[m.k] || 0))) ls.set('med', JSON.stringify(Object.fromEntries(M.map(m => [m.k, Math.max(m.m, was?.[m.k] || 0)]))));
  if (ok.length) fest('¡Meta cumplida!', qTxt(ok[0]), qArt(ok[0]), 3); else if (up) fest(`Medalla de ${METAL[up.m].toLowerCase()}: ${up.n}`, `${nl(up.v)} ${up.v === 1 ? up.u.replace('torneos jugados', 'torneo jugado').replace('veces', 'vez') : up.u}`, `<i class="ni">${ic(up.i)}</i>`, up.m); if ((ok.length || L.length) && cur?.k === 'quests') drawQuests();
}
const questSoon = () => { clearTimeout(qT); qT = setTimeout(questCheck, 350); };
const qAdd = r => { if (qLive().some(x => qSame(x, r))) return toast('Ya tienes una meta así'); put(r, 'Meta fijada'); if (cur?.k === 'quests') drawQuests(); };
const QUEST = {
  quests: () => { if (cur?.k === 'vs') vsFlush(); $('#fest')?.setAttribute('hidden', ''); if ($('#duel').open) return; if ($('#scan').open) return; cur = { k: 'quests', f: { q: 'beat', o: '', d: '', n: 3, open: false } }; drawQuests(); $('#sheet').scrollTop = 0; },
  qidea: e => { const [r] = cur.I[+e.i]; qAdd({ ...r, id: uid(), b: qCount(r) }); }, qdel: e => { put({ ...recs.get(e.id), del: 1 }, 'Meta quitada'); drawQuests(); }, qbeat: e => qAdd(mkQuest('beat', 3, { o: e.v })),
  qmake: () => { qPull(); const f = cur.f, o = f.o.trim(); if (f.q === 'beat' && !o) { toast('Escribe contra qué mazo'); return $('#qo').focus(); } f.open = false; qAdd(mkQuest(f.q, f.n, { ...f.q === 'beat' ? { o } : {}, ...f.d && f.q !== 'train' ? { d: f.d } : {} })); },
};
const qPull = () => { const f = cur.f; f.q = $('#qk').value; if ($('#qo')) f.o = $('#qo').value; if ($('#qd')) f.d = $('#qd').value; f.n = Math.min(500, Math.max(1, parseInt($('#qn').value) || 1)); };
document.addEventListener('change', e => { if (e.target.id === 'qk' && cur?.k === 'quests') { qPull(); cur.f.open = true; drawQuests(); $('#qk').focus(); } });
