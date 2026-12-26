'use strict';
/* Botones a tu gusto en Inicio. Se carga antes que app.js. Registro pref:quick { l: [claves en orden] } */
const QBASE = [['scan', 'Escanear', 'scan'], ['qfocus', 'Buscar carta', 'find'], ['mov:sale', 'Vender', 'sale'], ['mov:trade', 'Cambiar', 'trade'], ['go:games:log', 'Anotar partida', 'game'], ['pack', 'Abrir sobres', 'pack']], QMAX = 9;
const QICON = { store: 'box', donde: 'pin', share: 'send', rep: 'turn', pals: 'two', lam: 'cup', avisos: 'bell', jun: 'deck', rot: 'turn', hoy: 'cup', dia: 'note', abs: 'vs', whylist: 'ask', themes: 'star', slabs: 'star', loans: 'two', fav: 'star', paste: 'note', year: 'up', 'go:cards:bind': 'box', 'go:cards:sets': 'up', 'go:cards:vit': 'star', 'show3:mine': 'star', 'go:movs:offer': 'sale', 'go:movs:hist': 'note', 'go:movs:gain': 'up', 'go:movs:packs': 'pack', 'go:decks:meta': 'star', 'go:decks:para': 'deck', 'go:games:tour': 'cup', 'go:games:cal': 'cal', 'go:games:lig': 'pin', 'go:games:stats': 'up', trainlist: 'star', quests: 'star', duel: 'duel', live: 'live', vslist: 'note', betterlist: 'up', 'go:cards:wish': 'find', labels: 'tag', lector: 'scan', voz: 'mic', dex: 'star', inv: 'note', bud: 'price', odds: 'price', week: 'cal', road: 'pin', cp: 'star' };
const QSHORT = { 'go:decks:meta': 'Mazos recomendados', 'go:cards:cards': 'Mis cartas', trainlist: 'Entrenar', live: 'TCG Live', voz: 'Hablar partida', 'show3:mine': 'Vitrina 3D', vslist: 'Planes', store: 'Guardar cartas' };
let qAllMemo = null; const qAll = () => qAllMemo ||= (() => { // [clave, nombre, icono, grupo]
  const L = QBASE.map(x => [...x, 'Rápido']), had = new Set(L.map(x => x[0])); L.push(['mov:buy', 'Comprar', 'cart', 'Rápido']);
  for (const [t, i, l] of MAP) for (const [n, a, v] of l) { const k = a.includes(':') ? 'go:' + a : v ? `${a}:${v}` : a; if (!had.has(k)) { had.add(k); L.push([k, n, QICON[k] || i, t]); } } return L;
})();
const qAttr = k => { const i = k.indexOf(':'); return i < 0 ? `data-a="${k}"` : `data-a="${k.slice(0, i)}" data-v="${k.slice(i + 1)}"`; }, qBy = k => qAll().find(x => x[0] === k), qName = k => QSHORT[k] || qBy(k)[1];
const qList = () => { const r = recs.get('pref:quick'), l = r && !r.del ? r.l.filter(qBy) : []; return l.length ? l : QBASE.map(x => x[0]); };
const quickHtml = () => `<div class="quick">${qList().map((k, i) => `<button ${qAttr(k)} class="${i ? '' : 'pri'}">${ic(qBy(k)[2])}<span>${qName(k)}</span></button>`).join('')}</div><div class="qed"><button class="link" data-a="hmap">Todas las funciones</button><button class="link" data-a="qbtn">Cambiar botones</button></div>`;
function drawQbtn() {
  const L = qList(), on = new Set(L), G = [...new Set(qAll().map(x => x[3]))], own = recs.get('pref:quick'), mv = (i, d, k, t) => `<button class="ib" data-a="qmv" data-i="${i}" data-d="${d}" aria-label="${t} ${esc(qName(L[i]))}"${L[i + d] ? '' : ' disabled'}>${ico(k)}</button>`;
  sheet(`${head('Tus botones')}<p class="dim">El primero sale destacado. Puedes tener hasta ${QMAX}.</p><div class="qls">${L.map((k, i) => `<div class="qli${i ? '' : ' a'}"><i>${ic(qBy(k)[2])}</i><strong>${qName(k)}</strong><span class="up">${mv(i, -1, 'back', 'Subir')}</span><span class="dw">${mv(i, 1, 'next', 'Bajar')}</span><button class="ib" data-a="qtg" data-v="${esc(k)}" aria-label="Quitar ${esc(qName(k))}"${L.length > 1 ? '' : ' disabled'}>${ico('x')}</button></div>`).join('')}</div>
  <h2>Agregar</h2>${G.map(g => { const l = qAll().filter(x => x[3] === g && !on.has(x[0])); return l.length ? `<h3>${g}</h3><div class="chips">${l.map(([k, n, i]) => `<button class="wa qad" data-a="qtg" data-v="${esc(k)}"${L.length >= QMAX ? ' disabled' : ''}>${ic(i)}${n}</button>`).join('')}</div>` : ''; }).join('')}
  ${own && !own.del ? '<button data-a="qreset">Volver a los de antes</button>' : ''}<button class="pri big1" data-a="close">Listo</button>`);
}
const qSave = l => { put({ id: 'pref:quick', type: 'pref', l }); drawQbtn(); };
const BOTON = {
  qbtn: () => { cur = { k: 'qbtn' }; drawQbtn(); $('#sheet').scrollTop = 0; }, qreset: () => { put({ ...recs.get('pref:quick'), del: 1 }); drawQbtn(); },
  qtg: e => { const l = qList(); qSave(l.includes(e.v) ? l.filter(k => k !== e.v) : [...l, e.v].slice(0, QMAX)); }, qmv: e => { const l = qList(), i = +e.i, j = i + +e.d; [l[i], l[j]] = [l[j], l[i]]; qSave(l); $(`#sheet .qli:nth-child(${j + 1}) ${+e.d < 0 ? '.up' : '.dw'} button:not(:disabled)`)?.focus(); },
};
