'use strict';
/* Sobres abiertos, cartas prestadas y qué conviene vender. Se carga antes que app.js. */
Object.assign(ICON, { pack: '<path d="M6 3h12v18H6zM6 6.5h12M6 17.5h12"/><path d="M12 9l1 2 2.200.300-1.600 1.500.400 2.200-2-1-2 1 .400-2.200-1.600-1.500 2.200-.300z"/>', gift: '<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-5 0-5-4-3-4s3 4 3 4 1-4 3-4 2 4-3 4"/>', lend: '<path d="M4 12h12M12 7l5 5-5 5M20 5v14"/>', star: '<path d="M12 3l2.700 5.700 6.200.800-4.600 4.300 1.200 6.200L12 17l-5.500 3 1.200-6.200L3.100 9.500l6.200-.800z"/>', live: '<rect x="4" y="3" width="16" height="13" rx="2"/><path d="M9 21h6M12 16v5M10 7l4 2.500-4 2.500z"/>' });

/* ---------- sobres ---------- */
const PKW = { buy: 'Comprado', gift: 'Regalo', prize: 'Premio' }, PKT = { '': 'Sobre normal', liga: 'Sobre de liga (Prize Pack)', pre: 'Kit o sobre de prerelease', box: 'Caja, lata o colección' };
const packs = () => all('mov').filter(r => r.pk), packCost = r => Math.max(0, -(convert(r.cash || 0, r.cur) || 0)), packN = r => r.pk.n || 1, sobres = n => `${n} ${n === 1 ? 'sobre' : 'sobres'}`;
function packSet(r) { // la expansión se deduce de las cartas que salieron
  if (r.pk.t === 'liga') return 'Sobres de liga'; if (r.pk.t === 'pre') return 'Prerelease'; const m = new Map(); for (const l of r.in) { const s = byId.get(l.c)?.set; if (s) m.set(s.es, (m.get(s.es) || 0) + l.q); } return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] || 'Sin identificar';
}
function sealPack() { // en sobres de liga o prerelease las cartas traen sello: lo pone solo, una vez por carta
  const { r } = cur, k = { liga: ['l', 'm'], pre: ['p'] }[r.pk.t], old = cur.sealed || (cur.sealed = new WeakSet(recs.has(r.id) ? r.in : [])); if (!k) { r.in.forEach(l => old.add(l)); return; }
  for (const l of r.in) if (!old.has(l)) { old.add(l); const o = vOpts(byId.get(l.c)), v = l.v || '', to = isLiga(v) ? v : v === 'h' && k[1] in o ? k[1] : k.find(x => x in o); if (to) l.v = to; }
  for (let i = r.in.length - 1; i > 0; i--) { const j = r.in.findIndex(x => x.c === r.in[i].c && sk(x) === sk(r.in[i])); if (j < i) { r.in[j].q += r.in[i].q; r.in.splice(i, 1); } }
}
function openPack(r) { openMov(r || { id: uid(), type: 'mov', kind: 'buy', in: [], out: [], cash: 0, pk: { n: 1, w: ls.get('pkw') in PKW ? ls.get('pkw') : 'buy', t: '' } }); }
function drawPack() {
  const { r } = cur, k = r.pk; sealPack(); if ($('#body .pkv') && $('#sheet').open) cur.more = $('#body .more')?.open; cur.auto = false; if (k.w !== 'buy') r.cash = 0;
  const V = value(r.in), C = packCost(r), d = V - C, n = units(r.in), sel = cur.tsel && r.in[cur.tsel.i]?.c === cur.tsel.c ? cur.tsel : cur.tsel = null, x = sel && r.in[sel.i], free = k.w !== 'buy', best = r.in.reduce((a, l) => (lp(l) || 0) > (a ? lp(a) || 0 : 0) ? l : a, null);
  sheet(`${head(recs.has(r.id) ? 'Sobres abiertos' : 'Abrir sobres')}<div class="seg">${Object.entries(PKW).map(([i, t]) => `<button data-a="pkw" data-v="${i}" class="${i === k.w ? 'on' : ''}" aria-pressed="${i === k.w}">${t}</button>`).join('')}</div>
  <div class="two pkf"><label>Qué abriste<select id="pkt">${opts(PKT, k.t || '')}</select></label><div class="lbx"><span>Cuántos sobres</span>${stepper('pkn', packN(r))}</div>${free ? '' : `<label class="full">Cuánto pagaste en total (${esc(r.cur)})<input id="cash" type="number" inputmode="decimal" min="0" step="any" value="${Math.abs(r.cash || 0) || ''}" placeholder="0"></label>`}</div>
  <div class="pkv ${n && (free || C) ? d >= 0 ? 'up' : 'down' : ''}" role="status">${n ? `<b class="num">${free ? `Ganaste ${money(V)}` : !C ? `Salieron ${money(V)}` : Math.abs(d) < 1 ? 'Quedaste igual' : d > 0 ? `Ganaste ${money(d)}` : `Perdiste ${money(-d)}`}</b><small class="num">${free ? k.w === 'gift' ? 'Fue un regalo, no te costó nada' : 'Fue un premio, no te costó nada' : C ? `Pagaste ${money(C)} y salieron ${money(V)}` : 'Anota cuánto pagaste para saber si ganaste'}${best && lp(best) ? `<br>La mejor: ${esc(nameOf(best.c))}, ${money(lp(best))}` : ''}</small>` : '<b>Muestra tus cartas</b><small>Cada una aparece con su precio</small>'}</div>
  <div class="two"><button class="pri big1" data-a="scan" data-s="in">${ic('scan')}Usar la cámara</button><button class="big1" data-a="tfind" data-s="in" aria-expanded="${!!cur.tadd}">${ic('find')}Buscar</button></div>
  ${cur.tadd ? `<div class="side"><input data-pick="in" value="${esc(cur.q.in)}" placeholder="Nombre o número" aria-label="Buscar carta" autocomplete="off">${langSeg()}<div id="pick-in">${picks('in')}</div></div>` : ''}
  ${n ? `<div class="tg0 pkg">${r.in.map((l, i) => ({ l, i })).sort((a, b) => (lp(b.l) || 0) - (lp(a.l) || 0)).map(({ l, i }) => `<button class="tt${sel?.i === i ? ' on' : ''}${special(l.c)}" data-a="tsel" data-s="in" data-i="${i}" aria-label="${esc(nameOf(l.c))}, ${l.q}. Cambiar">${pic(l.c, 2, lg(l), l.v)}${l.q > 1 ? `<span class="q num">${l.q}</span>` : ''}<span class="num">${lp(l) == null ? 'Sin precio' : money(lp(l) * l.q)}</span></button>`).join('')}</div>` : ''}
  ${x ? inEdit(x, sel.i) : ''}
  <details class="more"${cur.more ? ' open' : ''}><summary>Fecha y nota</summary><div class="two"><label>Fecha<input id="date" type="date" value="${esc(r.date)}"></label><label>Nota<input id="note" value="${esc(r.note)}" placeholder="Opcional"></label></div></details>
  <button class="pri big1" data-a="savemov">Guardar${n ? ` ${n} ${n === 1 ? 'carta' : 'cartas'}` : ''}</button>${recs.has(r.id) ? '<button class="loss" data-a="del">Eliminar y devolver el stock</button>' : '<p class="dim">Las cartas comunes que no quieras guardar, no las escanees. El costo se reparte entre las que sí.</p>'}`);
}
const inEdit = (x, i) => `<div class="side tsl"><div class="row"><div class="t">${esc(nameOf(x.c))}<small class="num">${esc(stName(x.c, sk(x)))} · ${money(lp(x))}</small></div>${stepper('line', x.q, `data-s="in" data-i="${i}"`)}</div><div class="ls">${isJa(x.c) ? '' : `<select data-ls="g" data-i="${i}" aria-label="Idioma">${opts({ ...(x.g ? {} : { '': 'Idioma' }), es: 'Español', en: 'Inglés', pt: 'Portugués' }, x.g || '')}</select>`}<select data-ls="v" data-i="${i}" aria-label="Versión">${opts(vOpts(byId.get(x.c)), x.v || '')}</select><select data-ls="k" data-i="${i}" aria-label="Estado">${opts(COND, x.k || '')}</select></div></div>`;
let revT;
function reveal(id, s) { // la carta recién abierta, en grande y con su precio
  const host = $('#scan'); if (!host.open) return; host.querySelector('.rev')?.remove(); clearTimeout(revT); const [v, g] = s.split('|'), c = byId.get(id), e = document.createElement('button'), show = () => { const p = price(id, v, g), b = e.querySelector('.rp'); if (b) b.textContent = p == null ? 'Buscando precio' : money(p); };
  e.className = `rev r${rk(c)}`; e.dataset.a = 'revx'; e.style.setProperty('--t', TINT[tyOf(c)] || '#7c8bb5'); e.innerHTML = `<i class="rays" aria-hidden="true"></i>${pic(id, 1, g, v)}<strong>${esc(nameOf(id))}</strong><b class="num rp" role="status"></b><small>Toca para seguir</small>`; host.append(e); show();
  if (rk(c) >= 4) navigator.vibrate?.([30, 50, 30, 50, 80]); fetchPrice(id).then(show).catch(() => {}); revT = setTimeout(() => e.remove(), rk(c) >= 4 ? 3500 : 1900);
}
function packHtml() {
  const L = packs().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)), go = `<button class="pri big1" data-a="pack">${ic('pack')}Abrir sobres</button>`;
  if (!L.length) return empty('Anota cada sobre que abras: comprado, de regalo, de premio o de liga. Muestras las cartas a la cámara y ves si ganaste o perdiste.', go);
  const C = L.reduce((s, r) => s + packCost(r), 0), V = L.reduce((s, r) => s + value(r.in), 0), N = L.reduce((s, r) => s + packN(r), 0), fr = L.filter(r => r.pk.w !== 'buy'), by = new Map(), d = V - C;
  for (const r of L) { const k = packSet(r), o = by.get(k) || by.set(k, { k, n: 0, c: 0, v: 0 }).get(k); o.n += packN(r); o.c += packCost(r); o.v += value(r.in); }
  return `<div class="sum"><h1 class="num ${tone(d)}">${plusM(d)}</h1><p>${d < 0 ? 'pérdida' : 'ganancia'} con ${sobres(N)}<br><span class="dim num">Pagaste ${money(C)} · Salieron ${money(V)}${fr.length ? ` · ${sobres(fr.reduce((s, r) => s + packN(r), 0))} gratis` : ''}</span></p></div>${go}
  ${by.size > 1 ? `<h2>Dónde te ha ido mejor</h2>${[...by.values()].sort((a, b) => (b.v - b.c) / b.n - (a.v - a.c) / a.n).map(o => `<div class="row"><div class="t">${esc(o.k)}<small class="num">${sobres(o.n)} · salen ${money(o.v / o.n)} en promedio</small></div><b class="num ${tone(o.v - o.c)}">${plusM(o.v - o.c)}</b></div>`).join('')}` : ''}
  <h2>Sobres abiertos</h2>${L.slice(0, limit).map(r => { const x = value(r.in) - packCost(r), t = r.in.slice().sort((a, b) => (lp(b) || 0) - (lp(a) || 0)).slice(0, 2); return `<div class="row mv1"><span class="pv">${t.map(l => pic(l.c, 0, lg(l), l.v)).join('') || '<span class="pic"></span>'}<i class="kd buy">${ic(r.pk.w === 'buy' ? 'pack' : 'gift')}</i></span><button class="t" data-a="movedit" data-id="${esc(r.id)}">${esc(packSet(r))}<small>${esc([sobres(packN(r)), PKW[r.pk.w].toLowerCase(), fecha(r.date), r.note].filter(Boolean).join(' · '))}</small></button><b class="num gx ${tone(x)}">${plusM(x)}</b></div>`; }).join('')}${L.length > limit ? '<div class="tools"><button data-a="more">Mostrar más</button></div>' : ''}`;
}

/* ---------- cartas prestadas ---------- */
const loans = () => all('loan').filter(l => byId.has(l.c)).sort((a, b) => a.date.localeCompare(b.date)), lentQ = (c, st) => loans().filter(l => l.c === c && l.st === st).reduce((s, l) => s + l.q, 0);
const ago = d => { const n = -daysTo(d); return n <= 0 ? 'desde hoy' : n === 1 ? 'desde ayer' : `hace ${n} días`; };
function lendSheet() {
  const { c, st, q } = cur, mx = have(c, st) - lentQ(c, st), who = [...new Set(all('loan').concat([...recs.values()].filter(r => r.type === 'loan' && r.del)).sort((a, b) => b.t - a.t).map(l => l.to))].filter(Boolean).slice(0, 8), [v, g] = st.split('|');
  sheet(`${head('Prestar')}<div class="row">${pic(c, 0, g, v)}<div class="t">${esc(nameOf(c))}<small>${esc(stName(c, st))}</small></div>${mx > 1 ? stepper('lendq', q) : ''}</div><label>¿A quién?<input id="lto" value="${esc(cur.to || '')}" placeholder="Nombre" autocomplete="off" enterkeyhint="done"></label>${who.length ? `<div class="chips">${who.map(n => `<button data-a="lendto" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}<button class="pri big1" data-a="lendto">Prestar</button>`);
}
function lentBox(c, st) { const l = loans().filter(l => l.c === c); return l.length ? `<div class="side"><h3><span>Prestada</span></h3>${l.map(loanRow).join('')}</div>` : ''; }
const loanRow = l => `<div class="row">${cur?.k === 'card' ? '' : pic(l.c, 0, l.st.split('|')[1], l.st.split('|')[0])}<div class="t">${cur?.k === 'card' ? '' : esc(nameOf(l.c)) + '<br>'}${l.q > 1 ? l.q + ' a ' : 'A '}${esc(l.to)}<small>${esc(ago(l.date))} · ${esc(stName(l.c, l.st))}</small></div><button data-a="lback" data-id="${esc(l.id)}">Volvió</button></div>`;
function loansSheet() { cur = { k: 'loans' }; const l = loans(); sheet(`${head('Cartas prestadas')}${l.length ? l.map(loanRow).join('') : '<p>No tienes cartas prestadas. Para prestar una, ábrela y toca <b>Prestar</b>.</p>'}`); }
function lentWarn(r) { // avisa una vez si se entrega una carta que está prestada
  for (const l of r.out) { const st = sk(l), n = lentQ(l.c, st); if (n && have(l.c, st, r.id) - n < l.q) return loans().find(x => x.c === l.c && x.st === st); } return null;
}

/* ---------- qué conviene vender ---------- */
function sellTips() { // copias que te sobran y hoy están caras
  const need = new Map(), on = new Set(offers().map(o => o.r.id)), by = new Map(), out = [], min = convert(.5, 'USD') || 0; for (const d of all('deck')) for (const l of d.lines || []) if (l.c) need.set(same(l.c), Math.max(need.get(same(l.c)) || 0, l.q));
  for (const i of holdings()) if (byId.has(i.c)) { const k = same(i.c), o = by.get(k) || by.set(k, { n: 0, l: [] }).get(k); o.n += i.q; o.l.push(i); }
  for (const [k, o] of by) { let spare = o.n - Math.max(1, need.get(k) || 0); for (const i of o.l.sort((a, b) => (b.p || 0) - (a.p || 0))) { const [v, g] = i.s.split('|'), n = Math.min(spare, i.q - lentQ(i.c, i.s)); if (n <= 0 || !(i.p >= min) || on.has(offId(i.c, i.s))) continue;
    const h = histOf(hkey(i.c, v, g) + srcTag(i.c, v, g)), ys = h.map(p => p.y), hi = Math.max(...ys, i.p), lo = Math.min(...ys, i.p), long = h.length > 1 && daysTo(h[0].d) <= -14, m = prices.cards[i.c], up = !v && m?.tr && m?.a30 ? m.tr / m.a30 - 1 : 0;
    const why = long && i.p >= hi * .95 && hi >= lo * 1.1 ? 'Cerca de su precio más alto' : up >= .08 ? `${Math.round(up * 100)}% sobre su promedio del mes` : ''; if (why) { spare -= n; out.push({ c: i.c, s: i.s, n, p: i.p, why }); } } }
  return out.sort((a, b) => b.p * b.n - a.p * a.n).slice(0, 8);
}
function tipsHtml() { const l = sellTips(); return l.length ? `<div class="ofh"><h2>Conviene vender ahora</h2><button data-a="tipall">Poner todas</button></div><p class="dim">Te sobran y hoy están caras. Ya descontamos una para ti y las que usan tus mazos.</p>${l.map(x => `<div class="row">${pic(x.c, 0, x.s.split('|')[1], x.s.split('|')[0])}<button class="t" data-a="card" data-c="${esc(x.c)}" data-st="${esc(x.s)}">${esc(nameOf(x.c))}<small class="num">${x.n > 1 ? `Te sobran ${x.n}` : 'Te sobra 1'} · ${money(x.p)} · <span class="win">${x.why}</span></small></button><button data-a="tipadd" data-c="${esc(x.c)}" data-st="${esc(x.s)}" data-n="${x.n}">Vender</button></div>`).join('')}` : ''; }

const PACK = {
  pack: () => openPack(), pkw: e => { pull(); const r = cur.r; if (e.v !== 'buy' && r.pk.w === 'buy') cur.paid = r.cash; r.pk = { ...r.pk, w: e.v }; r.cash = e.v === 'buy' ? cur.paid || 0 : 0; ls.set('pkw', e.v); drawPack(); }, pkn: e => { pull(); cur.r.pk = { ...cur.r.pk, n: Math.max(1, Math.min(999, packN(cur.r) + +e.d)) }; drawPack(); }, revx: (e, b) => { clearTimeout(revT); b.remove(); },
  lend: e => { const mx = have(e.c, e.st) - lentQ(e.c, e.st); if (mx < 1) return toast('Ya prestaste todas las que tienes'); cur = { k: 'lend', c: e.c, st: e.st, q: 1 }; lendSheet(); }, lendq: e => { cur.to = $('#lto').value; cur.q = Math.max(1, Math.min(have(cur.c, cur.st) - lentQ(cur.c, cur.st), cur.q + +e.d)); lendSheet(); },
  lendto: e => { const to = (e.v || $('#lto').value).trim(); if (!to) { toast('Escribe a quién se la prestas'); return $('#lto').focus(); } const { c, st, q } = cur; close(); put({ id: uid(), type: 'loan', c, st, q, to, date: today() }, `Prestada a ${to}`); },
  lback: e => { const k = cur?.k; put({ ...recs.get(e.id), del: 1 }, 'De vuelta contigo'); if (k === 'card') drawCard(); else if (k === 'loans') loansSheet(); }, loans: loansSheet,
  tipadd: e => putAll([offRec(e.c, e.st, +e.n)], 'Puesta en venta'), tipall: () => { const l = sellTips(); putAll(l.map(x => offRec(x.c, x.s, x.n)), `${l.length} puestas en venta`); },
};
