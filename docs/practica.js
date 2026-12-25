'use strict';
/* Por qué perdí (partida.why) y prueba entre dos mazos. Se carga antes que app.js.
   Registro ab:<id> { type 'ab', a, b: { d: mazo, v: versión }, opp: [rivales], per: partidas por rival y mazo, at }. Sus partidas llevan ab, sd ('a' | 'b') y dv. */
const WHY = { mano: 'Mala mano', error: 'Error mío', cruce: 'Mal cruce', premios: 'Premios', tiempo: 'Tiempo' };
const WHYT = { // qué hacer con lo que más se repite
  mano: ['Tu mazo se traba al empezar. Revisa cuántas cartas para robar y cuántos básicos llevas.', 'trainlist', 'Practicar manos iniciales'], error: ['Lo bueno: esto depende de ti. Practica con tu mazo y repasa tus partidas de TCG Live turno a turno.', 'trainlist', 'Entrenar con mi mazo'],
  cruce: ['Hay mazos que te ganan por cómo están armados. Prepara un plan o suma una carta contra ellos.', 'vslist', 'Ver mis planes'], premios: ['Se te quedan piezas clave en los premios. Evita depender de una sola copia y cuenta tu mazo en la primera búsqueda.', 'trainlist', 'Practicar conteo'],
  tiempo: ['Juegas más lento de lo que da la ronda. Practica con reloj para acostumbrarte.', 'duel', 'Abrir el modo partida'],
};
let whyId = '';
const lossesNo = () => all('game').filter(x => x.res === 'L' && !x.why && !isBye(x)).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
const whyChips = id => `<div class="chips why">${Object.entries(WHY).map(([k, t]) => `<button data-a="why" data-v="${k}" data-id="${esc(id)}">${t}</button>`).join('')}</div>`;
function whyAsk() { const x = recs.get(whyId); return x && !x.del && x.res === 'L' && !x.why ? `<div class="wya"><p><strong>¿Por qué perdiste${x.opp ? ` contra ${esc(x.opp)}` : ''}?</strong><button class="link" data-a="whyno">Omitir</button></p>${whyChips(x.id)}</div>` : ''; }
function whyHtml(L) { // en Estadísticas
  const lo = L.filter(x => x.res === 'L' && x.id), Y = lo.filter(x => WHY[x.why]), no = lo.length - Y.length; if (!lo.length) return ''; const add = no ? `<button data-a="whylist">Anotar el motivo de ${no === 1 ? '1 derrota' : `${no} derrotas`}</button>` : '';
  if (!Y.length) return `<h2>Por qué pierdes</h2><p class="dim">Cuando marques una derrota, toca el motivo. Con 5 te digo qué te cuesta más victorias.</p>${add}`;
  const R = Object.keys(WHY).map(k => ({ k, n: Y.filter(x => x.why === k).length })).filter(x => x.n).sort((a, b) => b.n - a.n), t = R[0], tie = R[1]?.n === t.n, T = WHYT[t.k], one = oneName(), by = new Map(); if (t.k === 'cruce') for (const x of Y) if (x.why === 'cruce' && x.opp) by.set(one(x), (by.get(one(x)) || 0) + 1); const w = [...by].sort((a, b) => b[1] - a[1])[0];
  return `<h2>Por qué pierdes</h2><div class="wyb">${R.map(x => `<div><span>${WHY[x.k]}</span><i><b style="width:${x.n / t.n * 100}%"></b></i><span class="num">${x.n}</span></div>`).join('')}</div>${Y.length < 5 ? `<p class="dim">Con ${5 - Y.length === 1 ? 'un motivo más' : `${5 - Y.length} motivos más`} te digo qué conviene practicar.</p>` : tie ? '<p class="dim">Todavía no hay un motivo que se repita más que los otros.</p>' : `<div class="hb"><p><b>${WHY[t.k]}: ${t.n} de ${Y.length} derrotas.</b></p><p>${T[0]}${w ? ` El que más se repite es ${esc(w[0])}.` : ''}</p><button data-a="${T[1]}">${T[2]}</button></div>`}${add}`;
}
function drawWhy() { const l = lossesNo().slice(0, 25); sheet(`${head('¿Por qué perdiste?')}${l.length ? `<p class="dim">Marca solo las que recuerdes.</p>${l.map(x => `<section class="wyl"><p><strong>${esc(x.opp || 'Rival sin anotar')}</strong><small>${esc([deckOf(x), fecha(x.date), x.note].filter(Boolean).join(' · '))}</small></p>${whyChips(x.id)}</section>`).join('')}` : '<div class="gdok"><b aria-hidden="true">✓</b><h2>Todas tienen motivo</h2></div>'}<button class="pri big1" data-a="close">Listo</button>`); }

/* ---------- prueba entre dos mazos ---------- */
const abName = s => { const d = recs.get(s.d); return !d || d.del ? 'Mazo borrado' : s.v != null && s.v !== (d.v || 0) ? `${d.name} (versión ${s.v + 1})` : d.name; };
const abGames = r => all('game').filter(x => x.ab === r.id).sort((a, b) => a.id.localeCompare(b.id)), abTotal = r => r.opp.length * r.per * 2;
function abNext(r) { // lo que toca jugar: siempre el lado y el rival más atrasados, alternando quién parte
  const G = abGames(r), n = (s, o) => G.filter(x => x.sd === s && vk(x.opp) === vk(o)).length; let b = null; r.opp.forEach((o, i) => { for (const s of ['a', 'b']) { const k = n(s, o); if (k >= r.per) continue; const w = k * 1000 + i * 10 + (G.filter(x => x.sd === s).length - G.length / 2) * 2 + (s === 'a' ? 0 : .5); if (!b || w < b.w) b = { w, sd: s, opp: o, first: k % 2 === 0 }; } }); return b;
}
const Phi = z => { const t = 1 / (1 + .2316419 * Math.abs(z)), p = .3989423 * Math.exp(-z * z / 2) * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
function abScore(r) {
  const G = abGames(r), one = s => { const l = G.filter(x => x.sd === s), t = tally(l), n = l.length, w = t.w + t.t / 2, m = (w + 1) / (n + 2); return { ...t, m, v: m * (1 - m) / (n + 3), pts: n ? Math.round(w / n * 100) : 0 }; }, A = one('a'), B = one('b'), d = A.m - B.m, p = Phi(d / Math.sqrt(A.v + B.v)), top = p >= .5 ? 'a' : 'b', sure = Math.max(p, 1 - p), q = (A.m + B.m) / 2;
  const need = Math.abs(d) > .03 ? Math.ceil(2 * q * (1 - q) * 2.7 / (d * d)) : null; return { G, A, B, top, sure, need, n: G.length };
}
function abVerdict(r) {
  const s = abScore(r), end = s.n >= abTotal(r), N = esc(abName(r[s.top])), O = esc(abName(r[s.top === 'a' ? 'b' : 'a'])), more = s.need ? Math.max(0, s.need - Math.min(s.A.n, s.B.n)) : 0; if (s.A.n < 4 || s.B.n < 4) return { c: '', t: 'Todavía es muy pronto', s: 'Con 4 partidas de cada uno empiezo a comparar.' };
  if (s.sure >= .95) return { c: 'ok', t: `${N} rinde mejor`, s: `En ${s.n} partidas le sacó ventaja a ${O}. Es difícil que sea solo suerte.` };
  if (s.sure >= .8) return { c: '', t: `${N} va adelante`, s: `Aún puede ser suerte.${more && more < 80 ? ` Con unas ${more} partidas más por mazo se podría saber.` : ''}` };
  return { c: '', t: end ? 'Van parejos' : 'Por ahora van parejos', s: end ? 'Con estas partidas no se nota diferencia. Lleva el que más te guste o el que mejor conozcas.' : 'Sigue jugando para ver si alguno se separa.' };
}
const abOpts = sel => all('deck').sort((a, b) => a.name.localeCompare(b.name)).flatMap(d => [{ k: d.id, t: d.name }, ...(d.hist || []).map(h => ({ k: `${d.id}~${h.v}`, t: `${d.name}, versión ${h.v + 1} (hasta el ${fecha(h.to)})` }))]).map(o => `<option value="${esc(o.k)}"${o.k === sel ? ' selected' : ''}>${esc(o.t)}</option>`).join('');
const abSide = k => { const [d, v] = k.split('~'); return { d, v: v != null ? +v : recs.get(d)?.v || 0 }; };
function abTop() { const had = new Set(), l = []; for (const d of (rec30.live?.decks || []).slice().sort((a, b) => b.s - a.s).concat(rec30.decks)) if (!had.has(vk(d.name)) && l.length < 8) { had.add(vk(d.name)); l.push(d.name); } return l; }
function drawAbs() {
  const L = all('ab').sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id)), D = all('deck'), n = cur.n; if (!n.opp) n.opp = abTop().slice(0, 4);
  if (!D.length) return sheet(`${head('Prueba entre dos mazos')}<p>Primero crea los mazos que quieres comparar.</p><button class="pri" data-a="deck" data-id="">Nuevo mazo</button>`); n.a ||= g.deck && recs.get(g.deck) ? g.deck : D[0].id; n.b ||= (D.find(d => d.id !== n.a) || {}).id || (D[0].hist?.[0] ? `${D[0].id}~${D[0].hist[0].v}` : n.a);
  const T = [...new Set([...abTop(), ...n.opp])];
  sheet(`${head('Prueba entre dos mazos')}${L.map(r => { const v = abVerdict(r), k = abGames(r).length; return `<button class="abr" data-a="abopen" data-id="${esc(r.id)}"><strong>${esc(abName(r.a))} o ${esc(abName(r.b))}</strong><small class="num">${k} de ${abTotal(r)} partidas · ${v.t}</small><span class="bar2"><i style="width:${Math.min(100, k / abTotal(r) * 100)}%"></i></span></button>`; }).join('')}
  ${L.length ? '<h2>Nueva prueba</h2>' : '<p>Juega con los dos contra los mismos rivales y te digo cuál rinde mejor. Sirve también para comparar dos versiones del mismo mazo.</p>'}
  <label>Primer mazo<select id="aba">${abOpts(n.a)}</select></label><label>Segundo mazo<select id="abb">${abOpts(n.b)}</select></label><p class="lb">Contra</p><div class="chips">${T.map(o => `<button data-a="abopp" data-v="${esc(o)}" class="wa ${n.opp.includes(o) ? 'on' : ''}" aria-pressed="${n.opp.includes(o)}">${dart(artText(o).slice(0, 1))}${esc(o)}</button>`).join('')}</div>
  <p class="lb">Largo</p><div class="seg">${[[2, 'Corta'], [3, 'Normal'], [5, 'Larga']].map(([k, t]) => `<button data-a="abper" data-v="${k}" class="${n.per === k ? 'on' : ''}" aria-pressed="${n.per === k}">${t}<small class="num">${k * n.opp.length} por mazo</small></button>`).join('')}</div>
  <button class="pri big1" data-a="abnew"${n.a === n.b || !n.opp.length ? ' disabled' : ''}>${n.a === n.b ? 'Elige dos distintos' : n.opp.length ? 'Empezar' : 'Elige algún rival'}</button><p class="dim">Mientras más partidas, más confiable. Las diferencias chicas pueden necesitar más de 40 por mazo.</p>`);
}
function drawAb() {
  const r = recs.get(cur.id); if (!r || r.del) { cur = { k: 'abs', n: { per: 3 } }; return drawAbs(); } const s = abScore(r), v = abVerdict(r), x = abNext(r), side = k => { const t = k === 'a' ? s.A : s.B; return `<div class="absd${s.sure >= .8 && s.top === k && s.n > 7 ? ' up' : ''}">${dart(artDeck(recs.get(r[k].d) || { name: '' }).slice(0, 1))}<strong>${esc(abName(r[k]))}</strong><b class="num">${t.n ? t.pts + '%' : '—'}</b><small class="num">${wlt(t)}</small></div>`; };
  sheet(`${head('Prueba entre dos mazos')}<div class="ab2">${side('a')}${side('b')}</div><div class="hv ${v.c}"><strong>${v.t}</strong><span>${v.s}</span></div>
  ${x ? `<div class="abn"><p class="dim num">Partida ${s.n + 1} de ${abTotal(r)}</p><p>Juega con <b>${esc(abName(r[x.sd]))}</b> contra <b>${esc(x.opp)}</b>, partiendo <b>${x.first ? 'primero' : 'segundo'}</b>.</p><div class="res"><button class="w" data-a="abres" data-v="W">Gané</button><button class="l" data-a="abres" data-v="L">Perdí</button><button class="d" data-a="abres" data-v="T">Empate</button></div></div>` : '<button class="pri big1" data-a="abmore">Agregar otra vuelta</button>'}
  <h2>Contra cada rival</h2><table class="abt"><tr><th></th><th>${esc(abName(r.a))}</th><th>${esc(abName(r.b))}</th></tr>${r.opp.map(o => `<tr><th>${esc(o)}</th>${['a', 'b'].map(k => { const t = tally(s.G.filter(y => y.sd === k && vk(y.opp) === vk(o))); return `<td class="num">${t.n ? wlt(t) : '—'}</td>`; }).join('')}</tr>`).join('')}</table><p class="dim">Ganadas, perdidas y empates. También cuentan en tus estadísticas como práctica.</p>
  <div class="two"><button data-a="abs">Todas las pruebas</button>${s.n ? '<button data-a="abundo">Borrar la última partida</button>' : ''}<button class="loss" data-a="abdel">${cur.sure ? 'Toca otra vez para eliminar' : 'Eliminar la prueba'}</button></div>`);
}
const PRAC = {
  why: e => { const r = recs.get(e.id); if (!r) return; if (whyId === e.id) whyId = ''; put({ ...r, why: e.v }, `Anotado: ${WHY[e.v].toLowerCase()}`); if (cur?.k === 'why') reDraw(drawWhy); }, whyno: () => { whyId = ''; render(); }, whylist: () => { cur = { k: 'why' }; drawWhy(); $('#sheet').scrollTop = 0; },
  abs: () => { cur = { k: 'abs', n: { per: 3 } }; drawAbs(); $('#sheet').scrollTop = 0; }, abopen: e => { cur = { k: 'ab', id: e.id }; drawAb(); $('#sheet').scrollTop = 0; }, abper: e => { cur.n.per = +e.v; reDraw(drawAbs); }, abopp: e => { const o = cur.n.opp; cur.n.opp = o.includes(e.v) ? o.filter(x => x !== e.v) : o.length < 6 ? [...o, e.v] : o; reDraw(drawAbs); },
  abnew: () => { const n = cur.n, r = { id: 'ab:' + uid(), type: 'ab', a: abSide(n.a), b: abSide(n.b), opp: n.opp, per: n.per, at: today() }; put(r); cur = { k: 'ab', id: r.id }; drawAb(); $('#sheet').scrollTop = 0; },
  abres: e => { const r = recs.get(cur.id), x = abNext(r); if (!x) return; put({ id: uid(), type: 'game', deck: r[x.sd].d, opp: x.opp, res: e.v, first: x.first, date: today(), note: '', ab: r.id, sd: x.sd, abv: r[x.sd].v }); drawAb(); }, abmore: () => { const r = recs.get(cur.id); put({ ...r, per: r.per + 2 }); drawAb(); },
  abundo: () => { const l = abGames(recs.get(cur.id)).at(-1); if (l) put({ ...l, del: 1 }); drawAb(); }, abdel: () => { if (!cur.sure) { cur.sure = true; return reDraw(drawAb); } const r = recs.get(cur.id); close(); put({ ...r, del: 1 }, 'Prueba eliminada. Las partidas siguen en tus estadísticas.'); },
};
document.addEventListener('change', e => { if (cur?.k === 'abs' && /^ab[ab]$/.test(e.target.id)) { cur.n[e.target.id.at(-1)] = e.target.value; reDraw(drawAbs); } });
