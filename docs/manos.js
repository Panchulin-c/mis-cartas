'use strict';
/* Probar mano: reparte como en una partida y calcula, sin azar, cada cuánto sale una buena mano. Se carga antes que app.js. */
let etapas = null, etSets = null; // ver catalogo.mjs
const useEtapas = x => { if (!x?.b) return; etapas = x; etSets = { b: new Set(x.b), s: new Set(x.s), k: new Set(x.k) }; };
const inSet = (k, o) => !!etSets && o.nm.split('|').some(n => etSets[k].has(n));
function isBasic(c) {
  const o = byId.get(c); if (!o || kindOf(c) !== 'Pokemon') return false; const x = etapas?.x[c] ?? etapas?.x[o.tw]; if (x != null) return !!x;
  return /[ -]EX$/.test(o.en) && !/^(M|Mega) /.test(o.en) || !inSet('b', o);
}
/* grupos de la mano ideal: uno de cada uno. 'c:' + nombre es una carta puntual */
const HG = { b: ['Pokémon Básico', 'un Pokémon Básico'], e: ['Energía', 'una Energía'], s: ['Partidario', 'un Partidario'], k: ['Buscar Pokémon', 'una carta para buscar Pokémon'] };
const inHG = (k, l) => !!l.c && byId.has(l.c) && (k === 'b' ? isBasic(l.c) : k === 'e' ? kindOf(l.c) === 'Energy' : k === 's' || k === 'k' ? kindOf(l.c) === 'Trainer' && inSet(k, byId.get(l.c)) : k === 'c:' + same(l.c));
const hgName = (r, k, i) => HG[k]?.[i] || nameOf(r.lines.find(l => inHG(k, l))?.c);
const hgHas = (r, k) => r.lines.some(l => l.q > 0 && inHG(k, l)), idealOf = r => (r.ideal || ['e', 's']).filter(k => hgHas(r, k));
const none = (N, q, k) => { let p = 1; for (let i = 0; i < k; i++) p *= Math.max(0, N - q - i) / (N - i); return p; }; // no ver ninguna de q cartas al sacar k de N
function chance(lines, groups, d) { // que la mano de 7 sea válida (con un Básico) y que tras robar d cartas esté uno de cada grupo; [válida, válida y buena]
  const N = lines.reduce((s, l) => s + l.q, 0), B = l => inHG('b', l), masks = lines.map(l => groups.reduce((m, k, i) => m | (inHG(k, l) ? 1 << i : 0), 0)), b = lines.map(B), cnt = f => lines.reduce((s, l, i) => s + (f(i) ? l.q : 0), 0); let good = 0;
  for (let m = 0; m < 1 << groups.length; m++) { const u = cnt(i => masks[i] & m), ub = cnt(i => masks[i] & m || b[i]); let bits = 0; for (let x = m; x; x &= x - 1) bits++; good += (bits % 2 ? -1 : 1) * (none(N, u, 7 + d) - none(N, ub, 7) * none(N - 7, u, d)); }
  return [1 - none(N, cnt(i => b[i]), 7), Math.max(0, good)];
}
const pc0 = x => x > 0 && x < .01 ? 'menos de 1%' : x < 1 && x > .99 ? '99%' : Math.round(x * 100) + '%';
const often = x => { const n = Math.round(x * 10); return n <= 0 ? 'casi nunca' : n >= 10 ? 'casi siempre' : `${n} de cada 10 manos`; };
function judge(h, r) { // cómo salió esta mano
  const l = h.all.slice(0, h.n); if (!h.all.slice(0, 7).some(x => inHG('b', x))) return ['bad', 'Mulligan', 'No hay Pokémon Básico: se baraja y se roba otra vez.'];
  const I = idealOf(r), miss = I.filter(k => !l.some(x => inHG(k, x))); if (!I.length) return ['', 'Se puede jugar', 'Elige abajo qué quieres ver en tu mano.'];
  return miss.length ? ['mid', miss.length === I.length ? 'Mano floja' : 'Le falta algo', `No salió ${miss.map(k => hgName(r, k, 1)).join(' ni ')}.`] : ['ok', 'Buena mano', `Tiene ${['b', ...I.filter(k => k !== 'b')].map(k => hgName(r, k, 1)).join(', ').replace(/, ([^,]*)$/, ' y $1')}.`];
}
const HD = [['Mano inicial', 'en la mano inicial'], ['Turno 1', 'al robar en tu primer turno'], ['Turno 2', 'al robar en tu segundo turno']]; let hturn = 0;
function drawHand() {
  const h = cur.h, r = cur.r, N = h.all.length, [k, t, s] = judge(h, r), T = h.tally, B = r.lines.some(l => inHG('b', l));
  sheet(`${head('Probar mano')}<div class="hv ${k}" role="status"><strong>${t}</strong><span>${esc(s)}</span></div>
  <div class="hand">${h.all.slice(0, h.n).map((l, i) => `<div style="--i:${h.anim ? i : 0}" class="${h.anim || i === h.n - 1 && h.n > 7 ? 'in' : ''}">${l.c ? pic(enPic(l.c)) : `<div class="pic"><div class="ph">${esc(l.n)}</div></div>`}</div>`).join('')}</div>
  <p class="dim num">${h.n > 7 ? `7 de la mano y ${h.n - 7} ${h.n === 8 ? 'robada' : 'robadas'}. ` : ''}Quedan ${Math.max(0, N - 6 - h.n)} en el mazo y 6 de premio.${T.n > 1 ? ` Llevas ${T.n} manos: ${T.ok} ${T.ok === 1 ? 'buena' : 'buenas'} y ${T.mul} con mulligan.` : ''}</p>
  <div class="two"><button class="pri" data-a="deal">${k === 'bad' ? 'Barajar otra vez' : 'Otra mano'}</button><button data-a="draw"${h.n >= N - 6 || k === 'bad' ? ' disabled' : ''}>Robar una</button><button data-a="backdeck">Volver al mazo</button></div>
  ${!etapas ? '<p class="note"><span>Para calcular tus porcentajes necesito conexión la primera vez.</span></p>' : !B ? '<p class="note"><span>Este mazo no tiene Pokémon Básicos: no se puede empezar una partida.</span></p>' : oddsHtml(r, N)}`);
}
function oddsHtml(r, N) {
  const I = idealOf(r), d = hturn, [v, g] = chance(r.lines, I, d), good = g / v, mul = 1 - v, nb = r.lines.reduce((s, l) => s + (inHG('b', l) ? l.q : 0), 0), one = k => chance(r.lines, [k], d)[1] / v;
  const G = ['e', 's', 'k'].filter(k => hgHas(r, k)), seen = new Set(), C = [...r.lines].sort((a, b) => b.q - a.q).filter(l => l.c && byId.has(l.c) && !basicE(l.c) && !seen.has(same(l.c)) && seen.add(same(l.c))).map(l => ({ k: 'c:' + same(l.c), c: l.c, q: r.lines.reduce((s, x) => s + (x.c && same(x.c) === same(l.c) ? x.q : 0), 0) }));
  const btn = (k, t) => `<button data-a="ideal" data-v="${esc(k)}" class="${I.includes(k) ? 'on' : ''}" aria-pressed="${I.includes(k)}">${t}</button>`, P = I.map(k => [k, one(k)]).sort((a, b) => a[1] - b[1]);
  const more = none(N, nb + 2, 7), tip = mul >= .15 && N === 60 ? `Tienes ${nb} ${nb === 1 ? 'Básico' : 'Básicos'}. Si cambias 2 cartas por Básicos, el mulligan baja a ${pc0(more)}.` : '';
  return `<h2>Cada cuánto te sale buena</h2><div class="seg" role="group" aria-label="Hasta cuándo">${HD.map(([t], i) => `<button data-a="hturn" data-v="${i}" class="${d === i ? 'on' : ''}" aria-pressed="${d === i}">${t}</button>`).join('')}</div>
  <div class="hod"><div><b class="num">${pc0(good)}</b><span>${I.length ? `buena mano ${HD[d][1]}` : 'elige qué quieres ver'}</span><small>${I.length ? often(good) : ''}</small></div><div><b class="num">${pc0(mul)}</b><span>parte con mulligan</span><small>${often(mul)}</small></div></div>
  ${tip ? `<p class="note"><span>${tip}</span></p>` : ''}
  <h3>Mi mano ideal</h3><p class="dim">Toca todo lo que quieres tener. El Pokémon Básico ya está contado.</p><div class="chips">${G.map(k => btn(k, HG[k][0])).join('')}</div><p class="dim hcp">O cartas puntuales de tu mazo:</p><div class="chips strip hch">${[...C].sort((a, b) => I.includes(b.k) - I.includes(a.k)).map(x => btn(x.k, `<span class="num">${x.q}</span> ${esc(nameOf(x.c))}`)).join('')}</div>
  ${P.length > 1 ? `<h3>Qué tan seguido sale cada cosa</h3>${P.map(([k, p], i) => `<div class="odd"><span>${esc(hgName(r, k, 0))}${i ? '' : ' <span class="dim">(lo que más te falla)</span>'}</span><b class="num">${pc0(p)}</b><span class="bar2"><i style="width:${p * 100}%"></i></span></div>`).join('')}` : ''}
  <details><summary>Todas las cartas del mazo</summary>${C.map(x => { const p = one(x.k); return `<div class="odd"><span><span class="num">${x.q}</span> ${esc(nameOf(x.c))}</span><b class="num">${pc0(p)}</b><span class="bar2"><i style="width:${p * 100}%"></i></span></div>`; }).join('')}</details>
  <p class="dim">Cálculo exacto con tus ${N} cartas${N === 60 ? '' : ' (un mazo completo lleva 60)'}. Cuenta solo lo que robas, sin sumar lo que consigas al jugar cartas.</p>`;
}
const enPics = {}; function enPic(c) { // las energías básicas nuevas no tienen foto: sirve la de otra edición
  const o = byId.get(c); if (!o || o.f || !basicE(c)) return c; const n = o.en.replace(/^Basic /, ''); return enPics[n] ??= cards.filter(x => x.f & 2 && !x.set.ja && !x.lb && x.en.replace(/^Basic /, '') === n).pop()?.id || c;
}
function deal() {
  const a = cur.r.lines.flatMap(l => Array(l.q).fill(l)); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  const T = cur.h?.tally || { n: 0, ok: 0, mul: 0 }; cur.h = { all: a, n: 7, anim: true, tally: T }; const k = judge(cur.h, cur.r)[0]; T.n++; if (k === 'ok') T.ok++; if (k === 'bad') T.mul++; drawHand(); cur.h.anim = false;
}
const HAND = {
  hand: () => { pull(); cur.h = null; deal(); $('#sheet').scrollTop = 0; }, deal: () => { deal(); $('#sheet').scrollTop = 0; }, draw: () => { cur.h.n++; drawHand(); }, backdeck: () => { cur.h = null; drawDeck(); $('#sheet').scrollTop = 0; }, hturn: e => { hturn = +e.v; drawHand(); },
  ideal: e => { // se guarda con el mazo; en uno ya guardado, al tiro
    const r = cur.r, I = idealOf(r); if (!I.includes(e.v) && I.length >= 6) return toast('Elige hasta 6 cosas'); r.ideal = I.includes(e.v) ? I.filter(k => k !== e.v) : [...I, e.v]; cur.h.tally = { n: 0, ok: 0, mul: 0 };
    const o = !cur.isNew && !cur.meta && recs.get(r.id); if (o && !o.del) put({ ...o, ideal: r.ideal }); drawHand();
  },
};
