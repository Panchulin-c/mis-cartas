'use strict';
/* Secciones de Inicio a tu gusto. Se carga antes que app.js. Registro pref:home { l: [secciones en orden] } */
const HSEC = { news: 'Novedades', vit: 'Mi vitrina', lig: 'Ligas cerca', road: 'Camino al Regional', day: 'Carta del día', bud: 'Presupuesto del mes', quest: 'Metas de juego', hot: 'Mazos del momento', value: 'Cómo va el valor', last: 'Últimas que agregaste', goals: 'Colección más avanzada', movers: 'Lo que más se movió' }, HBASE = ['news', 'vit', 'road', 'lig', 'day', 'bud', 'quest', 'hot', 'value'];
const homeList = () => { const r = recs.get('pref:home'); return r && !r.del ? r.l.filter(k => HSEC[k]) : all('goal').length ? HBASE.flatMap(k => k === 'vit' ? [k, 'goals'] : k) : HBASE; };
const homeSecs = X => homeList().map(k => X[k]?.() || '').join('\n') + '<div class="two hbt"><button data-a="hmap">Todo lo que puedes hacer</button><button data-a="hset">Ordenar Inicio</button></div>';
function drawHome() {
  const L = homeList(), off = Object.keys(HSEC).filter(k => !L.includes(k)), own = recs.get('pref:home'), mv = (i, d, k, t) => `<button class="ib" data-a="hmv" data-i="${i}" data-d="${d}" aria-label="${t} ${HSEC[L[i]]}"${L[i + d] ? '' : ' disabled'}>${ico(k)}</button>`;
  sheet(`${head('Ordenar Inicio')}<p class="dim">Deja arriba lo que más miras y quita lo que no usas. Las secciones sin nada que mostrar no aparecen.</p><div class="qls">${L.map((k, i) => `<div class="qli"><strong>${HSEC[k]}</strong><span class="up">${mv(i, -1, 'back', 'Subir')}</span><span class="dw">${mv(i, 1, 'next', 'Bajar')}</span><button class="ib" data-a="htg" data-v="${k}" aria-label="Quitar ${HSEC[k]}">${ico('x')}</button></div>`).join('')}</div>
  ${off.length ? `<h2>Agregar</h2><div class="chips">${off.map(k => `<button data-a="htg" data-v="${k}">${HSEC[k]}</button>`).join('')}</div>` : ''}<button data-a="qbtn">Cambiar los botones de arriba</button>${own && !own.del ? '<button data-a="hreset">Volver al orden original</button>' : ''}<button class="pri big1" data-a="close">Listo</button>`);
}
const hSave = l => { put({ id: 'pref:home', type: 'pref', l }); drawHome(); };
const HOME = {
  hset: () => { cur = { k: 'hset' }; drawHome(); $('#sheet').scrollTop = 0; }, hreset: () => { put({ ...recs.get('pref:home'), del: 1 }); drawHome(); }, htg: e => { const l = homeList(); hSave(l.includes(e.v) ? l.filter(k => k !== e.v) : [...l, e.v]); },
  hmv: e => { const l = homeList().slice(), i = +e.i, j = i + +e.d; [l[i], l[j]] = [l[j], l[i]]; hSave(l); $(`#sheet .qli:nth-child(${j + 1}) ${+e.d < 0 ? '.up' : '.dw'} button:not(:disabled)`)?.focus(); },
  hmap: () => { cur = { k: 'hmap' }; sheet(head('Todo lo que puedes hacer') + homeMap()); $('#sheet').scrollTop = 0; }, newsall: () => { newsAll = true; render(); },
};
let newsAll = false;
