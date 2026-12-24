'use strict';
/* Mini entrenamiento: rondas de 5 preguntas con manos de tu mazo; las respuestas se calculan, no se adivinan. Se carga antes que app.js.
   Registro train (uno solo): { n respondidas, ok aciertos, run racha actual, best mejor racha, days días entrenados, day último día, r rondas } */
const trRec = () => { const r = recs.get('train'); return r && !r.del ? r : { id: 'train', type: 'train', n: 0, ok: 0, run: 0, best: 0, days: 0, day: '', r: 0 }; };
const TQ = 5, shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const trReady = r => (r.lines || []).reduce((s, l) => s + l.q, 0) >= 40 && r.lines.some(l => inHG('b', l));
const andList = l => l.join(', ').replace(/, ([^,]*)$/, ' y $1');
function pctOpts(p) { // la correcta y dos parecidas pero distinguibles
  const v = Math.round(p * 100), o = [v]; for (const x of shuf(Array.from({ length: 97 }, (_, i) => i + 2))) if (o.length < 3 && Math.abs(x - v) <= 45 && o.every(y => Math.abs(x - y) >= 13)) o.push(x); return o.sort((a, b) => a - b).map(x => ({ v: x, t: `${x}%`, ok: x === v }));
}
const TASK = {
  how(r, h) { const I = idealOf(r), k = judge({ all: h.all, n: 7 }, r); return { q: '¿Cómo viene esta mano?', s: I.length ? `Es buena si trae ${andList(['b', ...I.filter(k => k !== 'b')].map(k => hgName(r, k, 1)))}.` : 'Sirve si trae un Pokémon Básico.', o: [{ t: I.length ? 'Buena' : 'Sirve', ok: k[0] === 'ok' || k[0] === '' }, ...I.length ? [{ t: 'Le falta algo', ok: k[0] === 'mid' }] : [], { t: 'Mulligan', ok: k[0] === 'bad' }], why: k[2] }; },
  draw(r, h) { // probabilidad de robar lo que falta en dos turnos
    if (!h.hand.some(l => inHG('b', l))) return null; const I = idealOf(r).filter(k => !h.hand.some(l => inHG(k, l))), k = I[0]; if (!k) return null; const n = h.rest.filter(l => inHG(k, l)).length; if (n < 2) return null; const N = h.rest.length, p = 1 - none(N, n, 2); if (p < .02 || p > .98) return null;
    return { q: `Te falta ${hgName(r, k, 1)}. ¿Qué tan probable es robar una en tus próximos 2 turnos?`, o: pctOpts(p), why: `Te quedan ${n} entre las ${N} cartas que no ves. En 2 robos, llega ${often(p).replace(' manos', ' veces')}.` };
  },
  more(r, h) { // cuál es más fácil que salga
    const m = new Map(); for (const l of h.rest) if (l.c && byId.has(l.c)) { const k = same(l.c), o = m.get(k) || m.set(k, { c: l.c, n: 0 }).get(k); o.n++; } const l = shuf([...m.values()]), a = l[0], b = l.find(x => a && Math.abs(x.n - a.n) >= 1 && x !== a && h.hand.some(y => same(y.c) === same(x.c) || same(y.c) === same(a.c))) || l.find(x => a && x.n !== a.n); if (!b) return null; const w = a.n > b.n ? a : b, z = w === a ? b : a, N = h.rest.length;
    return { q: '¿Cuál es más probable que robes ahora?', o: [a, b].map(x => ({ c: x.c, t: nameOf(x.c), ok: x === w })), why: `Quedan ${w.n} de ${nameOf(w.c)} (${pc0(w.n / N)}) y ${z.n === 1 ? '1' : z.n} de ${nameOf(z.c)} (${pc0(z.n / N)}).` };
  },
  prize(r, h) { // cartas en los premios
    const m = new Map(); for (const l of h.rest) if (l.c && byId.has(l.c) && !basicE(l.c)) { const k = same(l.c), o = m.get(k) || m.set(k, { c: l.c, n: 0 }).get(k); o.n++; } const x = shuf([...m.values()].filter(x => x.n <= 4))[0]; if (!x) return null; const N = h.rest.length, p = 1 - none(N, x.n, 6);
    return { q: `No ves ${x.n === 1 ? 'tu última copia' : `${x.n} copias`} de ${nameOf(x.c)}. ¿Qué tan probable es que ${x.n === 1 ? 'esté' : 'haya al menos una'} en los premios?`, c: x.c, o: pctOpts(p), why: `Son 6 premios entre ${N} cartas que no ves. ${x.n === 1 ? 'Con una sola copia pasa más o menos 1 de cada 9 veces: ten un plan B.' : `Con ${x.n} copias pasa ${often(p).replace(' manos', ' veces')}.`}` };
  },
};
function trNext() {
  const t = cur.t, r = cur.r, a = r.lines.flatMap(l => Array(l.q).fill(l)); for (let i = 0; i < 60; i++) { shuf(a); const h = { all: a.slice(), hand: a.slice(0, 7), rest: a.slice(7) }, q = TASK[t.plan[t.i]](r, h); if (q) { t.h = h; t.q = q; t.ans = null; return drawTrain(true); } }
  t.plan[t.i] = 'how'; trNext();
}
function trainSheet(id) {
  const r = structuredClone(recs.get(id)); if (!r) return; if (!etapas) return toast('Necesito conexión la primera vez'); if (!trReady(r)) { cur = { k: 'trl' }; return sheet(`${head('Entrenar')}<p>${esc(r.name)} todavía no tiene suficientes cartas. Agrega al menos 40, con algún Pokémon Básico.</p><button class="pri" data-a="deck" data-id="${esc(id)}">Abrir el mazo</button>`); }
  cur = { k: 'train', r, t: { i: 0, res: [], plan: shuf(['how', 'draw', 'more', 'prize', shuf(['how', 'draw', 'more'])[0]]) } }; trNext(); $('#sheet').scrollTop = 0;
}
function drawTrain(anim) {
  const { r, t } = cur, T = trRec(), dots = `<div class="trd"><span role="img" aria-label="Pregunta ${Math.min(TQ, t.i + 1)} de ${TQ}">${Array.from({ length: TQ }, (_, i) => `<i class="${t.res[i] == null ? i === t.i ? 'now' : '' : t.res[i] ? 'ok' : 'no'}"></i>`).join('')}</span><b class="num">${T.run > 1 ? `Racha de ${T.run}` : ''}</b></div>`;
  if (t.i >= TQ) { const n = t.res.filter(Boolean).length; return sheet(`${head('Entrenar')}<div class="trf">${dots}<h1 class="num">${n} de ${TQ}</h1><p>${n === TQ ? '¡Perfecto! Conoces muy bien tu mazo.' : n >= 3 ? 'Muy bien. Cada ronda se te hará más fácil.' : 'Así se aprende. Prueba otra ronda con el mismo mazo.'}</p><p class="dim num">Aciertas el ${Math.round(T.ok / T.n * 100)}% de tus ${T.n} respuestas · mejor racha: ${T.best}</p><button class="pri big1" data-a="train" data-id="${esc(r.id)}">Otra ronda</button><div class="two"><button data-a="trhand">Ver mis porcentajes</button><button data-a="quests">Metas y medallas</button></div></div>`); }
  const q = t.q, a = t.ans, on = a != null, good = on && q.o[a].ok, H = t.h.hand;
  sheet(`${head('Entrenar')}${dots}<div class="hand trh">${H.map((l, i) => `<div style="--i:${i}" class="${anim ? 'in' : ''}">${l.c ? pic(enPic(l.c)) : `<div class="pic"><div class="ph">${esc(l.n)}</div></div>`}</div>`).join('')}</div>
  <div class="trq">${q.c ? pic(enPic(q.c)) : ''}<div><h2>${esc(q.q)}</h2>${q.s ? `<p class="dim">${esc(q.s)}</p>` : ''}</div></div>
  <div class="tro${q.o[0].c ? ' pics' : ''}">${q.o.map((o, i) => `<button data-a="trans" data-i="${i}" class="${on ? o.ok ? 'ok' : i === a ? 'no' : 'off' : ''}"${on ? ' disabled' : ''}>${o.c ? pic(enPic(o.c)) : ''}<span>${esc(o.t)}</span></button>`).join('')}</div>
  <div role="status">${on ? `<div class="hv ${good ? 'ok' : 'bad'}"><strong>${good ? 'Correcto' : 'No era esa'}</strong><span>${esc(q.why)}</span></div>` : ''}</div>${on ? `<div class="gdb"><button class="pri big1" data-a="trnext">${t.i === TQ - 1 ? 'Ver mi resultado' : 'Siguiente'}</button></div>` : ''}`);
}
const TRAIN = {
  train: e => trainSheet(e.id), trnext: () => { cur.t.i++; if (cur.t.i >= TQ) { const T = trRec(); put({ ...T, r: T.r + 1 }); drawTrain(); } else trNext(); $('#sheet').scrollTop = 0; },
  trans: e => { const t = cur.t; if (t.ans != null) return; t.ans = +e.i; const ok = !!t.q.o[t.ans].ok, T = trRec(), run = ok ? T.run + 1 : 0, d = today(); t.res[t.i] = ok; navigator.vibrate?.(ok ? 15 : [20, 40, 20]); put({ ...T, n: T.n + 1, ok: T.ok + ok, run, best: Math.max(T.best, run), days: T.days + (T.day !== d), day: d }); drawTrain(); const v = $('#sheet .hv'); v?.scrollIntoView({ block: 'nearest' }); $('#sheet [data-a=trnext]')?.focus({ preventScroll: true }); },
  trhand: () => { const id = cur.r.id; openDeck(id); ACT.hand(); },
  trainlist: () => { const D = all('deck').filter(d => (d.lines || []).some(l => l.c)).sort((a, b) => (b.id === g.deck) - (a.id === g.deck) || a.name.localeCompare(b.name)); if (D.length === 1) return trainSheet(D[0].id); cur = { k: 'trl' }; sheet(`${head('Entrenar')}${D.length ? `<p class="dim">5 preguntas rápidas con manos de tu mazo. ¿Con cuál?</p>${D.map(d => `<button class="vsr" data-a="train" data-id="${esc(d.id)}">${dart(artDeck(d).slice(0, 1)) || '<span class="das"><i class="da"></i></span>'}<span><strong>${esc(d.name)}</strong></span></button>`).join('')}` : '<p>Primero guarda un mazo. Puedes partir de uno recomendado.</p><button class="pri" data-a="go" data-v="decks:meta">Ver recomendados</button>'}`); },
};
