'use strict';
/* Precios de venta al día: cuando el mercado cambia, propone el precio nuevo y mantiene tu margen. Se carga antes que app.js.
   Cada oferta guarda con qué mercado se le puso precio: { mk: valor, mc: moneda, ms: tienda }. Registro pref:reprice { auto } */
const offSrc = (c, st) => { const [v, g] = st.split('|'); return conf().src + srcTag(c, v, g); };
const offMk = (c, st) => { const p = stPrice(c, st); return p > 0 ? { mk: Math.round(p * 100) / 100, mc: cur1(), ms: offSrc(c, st) } : { mk: 0, mc: cur1(), ms: '' }; };
const repOn = () => { const r = recs.get('pref:reprice'); return !!(r && !r.del && r.auto); };
function reprices() { // [{ r, was, val, m0, m1, k }]; sin m0 no se sabe con qué mercado se puso el precio
  if (!prices.fx || !cards.length) return []; const min = convert(.3, 'USD') || 0, L = [];
  for (const { r, p, n } of offers()) {
    if (!(p > 0)) continue; const [v, g] = r.st.split('|'), m1 = stPrice(r.c, r.st); if (!(m1 > 0) || oddOf(r.c, v, g, m1)) continue;
    const m0 = r.mk > 0 && r.ms === offSrc(r.c, r.st) ? convert(r.mk, r.mc) : null, k = m0 ? m1 / m0 : null, val = nice(m0 ? p * k : m1), was = nice(p);
    if (m0 ? Math.abs(k - 1) < .1 : r.no === offSrc(r.c, r.st) || Math.abs(m1 / p - 1) < .25) continue; if (Math.abs(val - was) < min) continue; L.push({ r, n, was, val, m0, m1, k });
  }
  return L.sort((a, b) => !!b.m0 - !!a.m0 || Math.abs(b.val - b.was) - Math.abs(a.val - a.was));
}
const repSet = x => ({ ...x.r, val: x.val, cur: cur1(), ...offMk(x.r.c, x.r.st) }), repKeep = r => ({ ...r, ...offMk(r.c, r.st) });
const pct0 = k => `${Math.round(Math.abs(k - 1) * 100)}%`;
function repAuto() { // cambia solo lo claro: se conoce el mercado de partida y no se movió más del doble o la mitad
  if (guest || prices.busy || !repOn()) return; const L = reprices().filter(x => x.m0 && x.k <= 2 && x.k >= .5); if (!L.length) return; const old = L.map(x => x.r);
  putAll(L.map(repSet)); toast(L.length === 1 ? `Actualicé el precio de ${nameOf(L[0].r.c)}: ${money(L[0].val)}` : `Actualicé ${L.length} precios de venta`, () => putAll(old.map(repKeep)));
}
function drawRep() {
  const L = reprices(), on = cur.on, a = L.filter(x => x.m0), b = L.filter(x => !x.m0), n = L.filter(x => on.has(x.r.id)).length;
  const row = x => { const y = on.has(x.r.id); return `<button class="btr rpr${y ? ' on' : ''}" data-a="repsel" data-id="${esc(x.r.id)}" aria-pressed="${y}">${pic(x.r.c, 0, x.r.st.split('|')[1], x.r.st.split('|')[0])}<span><strong>${esc(nameOf(x.r.c))}</strong><small>${esc(stName(x.r.c, x.r.st))}</small><b class="num"><s>${money(x.was)}</s> ${money(x.val)}</b><small class="num">${x.m0 ? `El mercado ${x.k > 1 ? 'subió' : 'bajó'} ${pct0(x.k)}` : `Hoy vale ${money(x.m1)}`}</small></span><em aria-hidden="true">${y ? '✓' : ''}</em></button>`; };
  sheet(`${head('Precios de venta al día')}${L.length ? `${a.length ? `<p>El mercado cambió desde que pusiste estos precios. El nuevo mantiene tu mismo margen.</p>${a.map(row).join('')}` : ''}${b.length ? `<h2>Lejos del mercado</h2><p class="dim">No sé con qué valor pusiste estos precios. Si los quieres así, déjalos.</p>${b.map(row).join('')}` : ''}` : '<div class="gdok"><b aria-hidden="true">✓</b><h2>Tus precios están al día</h2><p class="dim">Te aviso cuando el mercado cambie un 10% o más.</p></div>'}
  <label class="ck"><input id="repa" type="checkbox"${repOn() ? ' checked' : ''}> Cambiarlos solos de ahora en adelante</label><p class="dim">Funciona cuando abres la app, y puedes deshacerlo. Si el precio sube a más del doble o baja a menos de la mitad, te pregunto igual.</p>
  ${L.length ? `<div class="gdb two"><button data-a="repkeep">Dejar todos así</button><button class="pri" data-a="repgo"${n ? '' : ' disabled'}>${n ? `Cambiar ${n} ${n === 1 ? 'precio' : 'precios'}` : 'Elige uno'}</button></div>` : '<button class="pri big1" data-a="close">Listo</button>'}`);
}
const repBar = () => { const n = reprices().length; return n ? `<div class="note"><span>${n === 1 ? '1 precio quedó' : `${n} precios quedaron`} lejos del mercado.</span><button class="pri" data-a="rep">Revisar</button></div>` : `<button class="link bdl" data-a="rep">Precios al día${repOn() ? ': se cambian solos' : ''}</button>`; };
const repNews = row => { const L = reprices(), x = L[0]; if (L.length) row('data-a="rep"', pic(x.r.c, 0, x.r.st.split('|')[1], x.r.st.split('|')[0]), L.length === 1 ? `Cambia el precio de ${esc(nameOf(x.r.c))}` : `${L.length} precios de venta por actualizar`, L.length === 1 ? `De ${money(x.was)} a ${money(x.val)}` : 'El mercado cambió: te propongo los nuevos'); };
const REP = {
  rep: () => { cur = { k: 'rep', on: new Set(reprices().filter(x => x.m0).map(x => x.r.id)) }; drawRep(); $('#sheet').scrollTop = 0; }, repsel: e => { if (!cur.on.delete(e.id)) cur.on.add(e.id); reDraw(drawRep); },
  repgo: () => { const L = reprices().filter(x => cur.on.has(x.r.id)); if (!L.length) return; putAll(L.map(repSet), `${L.length === 1 ? 'Precio cambiado' : `${L.length} precios cambiados`}. Si ya compartiste tu lista, envíala otra vez.`); cur.on.clear(); drawRep(); $('#sheet').scrollTop = 0; },
  repkeep: () => { putAll(reprices().map(x => ({ ...repKeep(x.r), no: offSrc(x.r.c, x.r.st) })), 'Quedaron como estaban'); drawRep(); $('#sheet').scrollTop = 0; },
};
document.addEventListener('change', e => { if (e.target.id === 'repa') { put({ id: 'pref:reprice', type: 'pref', auto: e.target.checked }, e.target.checked ? 'Listo: se cambiarán solos' : 'Listo: te preguntaré antes'); reDraw(drawRep); } });
