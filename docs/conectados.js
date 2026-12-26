'use strict';
/* Amigos conectados entre cuentas: ver sus cartas, pedir prestado y proponer cambios. Solo con cuenta (Vercel). Se carga antes que app.js.
   Cada uno publica una ficha { has: [[carta, estado, cantidad]], want: [cartas] }, sin precios ni nada más; la base solo se la entrega a sus amigos.
   Registro pref:amigos { n: mi nombre, m: 'all' | 'rep' | 'no', w: comparto lo que busco }. Lo que llega de otros no es de confianza: se revisa y se escapa. */
let amNet = { am: [], ped: [] }, netF = new Map(), netAt = 0, netBusy = false, netId = '', netV = 0, netMemo = null;
const amOn = () => NUBE && !guest && !!key && !!nb, amPref = () => goPref('amigos'), amBy = id => amNet.am.find(x => x.id === id), amName = id => amBy(id)?.n || 'Un amigo';
const isSt = s => typeof s === 'string' && s.length <= 48 && /^[^<>"'&|]*\|[a-z]{0,2}\|[^<>"'&|]*$/.test(s), okLines = l => (Array.isArray(l) ? l : []).filter(x => Array.isArray(x) && typeof x[0] === 'string' && x[0].length < 60 && isSt(x[1]) && Number.isInteger(x[2]) && x[2] > 0 && x[2] < 1000);
async function amRpc(f, b = {}) {
  const r = await nbApi('rest/v1/rpc/' + f, { method: 'POST', body: JSON.stringify(b) }); if (r.ok) return r.json().catch(() => null);
  const m = String((await r.json().catch(() => null))?.message || ''); throw fail(/muchos pendientes/.test(m) ? 'Ya tienes varios pedidos esperando respuesta. Espera a que conteste.' : /no es tu amigo/.test(m) ? 'Ya no están conectados.' : 'No se pudo. Intenta de nuevo en un momento.');
}
const amTry = async f => { try { return await f(); } catch (e) { toast(e.known ? e.message : 'Sin conexión. Intenta de nuevo.'); return undefined; } };
async function netCache() { // lo último que se vio, para abrir sin internet
  if (!nb || netId === nb.id) return; const id = nb.id, k = await kvGet('net'); if (nb?.id !== id || netId === id) return; netId = id; amNet = { am: [], ped: [] }; netF = new Map(); if (k?.id === id) { amNet = k.net; netF = new Map(k.f); } netV++;
}
function myFicha() {
  const p = amPref(), has = []; if (p.m !== 'no') for (const [c, o] of stock()) { let left = p.m === 'rep' ? o.total - 1 : o.total; for (const [s, n] of Object.entries(o.st).sort((a, b) => b[1] - a[1])) { const q = Math.min(left, n - lentQ(c, s)); if (q > 0) { has.push([c, s, q]); left -= q; } } }
  return { has: has.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1), want: p.w ? all('wish').map(w => w.c).sort() : [] };
}
async function amPublish() { const p = amPref(); if (!p?.n || !cards.length) return; const d = myFicha(), t = JSON.stringify([nb.id, p.n, d]); let h = 5381; for (let i = 0; i < t.length; i++) h = h * 33 + t.charCodeAt(i) | 0; h = t.length + '.' + h; if (ls.get('amh') === h) return; await amRpc('amigo_publicar', { nombre: p.n, d }); ls.set('amh', h); }
const pedSide = p => { const me = p.de === nb?.id, i = okLines(p.d?.in), o = okLines(p.d?.out); return { me, who: me ? p.para : p.de, in: me ? i : o, out: me ? o : i, msg: typeof p.d?.msg === 'string' ? p.d.msg.slice(0, 140) : '' }; }; // visto desde mí: in recibo, out entrego
const loansOf = id => [...recs.values()].filter(r => r.type === 'loan' && r.ped === id), pedQ = l => l.reduce((s, x) => s + x[2], 0), pedMov = p => { const r = recs.get('ped:' + p.id); return r && !r.del ? r : null; };
async function amLoans() { // lo que acepté prestar queda anotado; cuando todo vuelve, se avisa
  for (const p of amNet.ped) if (p.tipo === 'prestamo' && p.para === nb?.id && p.e === 'aceptado') {
    const L = loansOf(p.id); if (!L.length) { const S = pedSide(p), l = S.out.map(([c, st, q], i) => ({ id: `loan:${p.id}:${i}`, type: 'loan', c, st, q: Math.min(q, have(c, st) - lentQ(c, st)), to: amName(S.who), date: String(p.upd).slice(0, 10), ped: p.id })).filter(x => byId.has(x.c) && x.q > 0); if (l.length) putAll(l); }
    else if (L.every(r => r.del && Date.now() - r.t > 15000)) { if (await amRpc('responder', { pedido: p.id, estado: 'devuelto' })) p.e = 'devuelto'; }
  }
}
async function netTick(force) {
  if (!amOn() || netBusy || !amPref() || !force && Date.now() - netAt < 30000) return; netBusy = true; netAt = Date.now(); const me = nb.id;
  try {
    await netCache(); await amPublish(); const j = await amRpc('amigos_todo'); if (nb?.id !== me || !j) return;
    const am = (j.am || []).map(x => ({ id: String(x.id), n: String(x.n).slice(0, 30), at: x.at })), old = new Map(amNet.ped.map(p => [p.id, p.e])), at0 = new Map(amNet.am.map(x => [x.id, x.at])), was = JSON.stringify(amNet);
    for (const x of am) if (!netF.has(x.id) || at0.get(x.id) !== x.at) { const d = await amRpc('amigo_ficha', { quien: x.id }); if (nb?.id !== me) return; netF.set(x.id, { has: okLines(d?.has).slice(0, 40000), want: (Array.isArray(d?.want) ? d.want : []).filter(c => typeof c === 'string' && c.length < 60).slice(0, 20000) }); netV++; }
    for (const k of netF.keys()) if (!am.some(x => x.id === k)) { netF.delete(k); netV++; }
    amNet = { am, ped: (j.ped || []).filter(p => p && /^[\w-]{36}$/.test(p.id)) }; await amLoans();
    if (JSON.stringify(amNet) !== was) {
      kvSet('net', { id: me, net: amNet, f: [...netF] }); softRender(); const n = amNet.ped.find(p => old.get(p.id) !== p.e && (p.para === me ? p.e === 'pendiente' : /^(aceptado|rechazado)$/.test(p.e))); if (n && !cur?.quiet) toast(pedTitle(n)); if (cur?.k === 'amis' && !$('#body').contains(document.activeElement?.closest?.('input,select'))) reDraw(drawAmis);
    }
  } catch (e) { if (!e.known && force) throw e; } finally { netBusy = false; }
}
const amRefresh = async () => { for (let i = 0; netBusy && i < 40; i++) await new Promise(r => setTimeout(r, 150)); await netTick(true).catch(() => {}); };
function netHas(k) { // qué amigos tienen esa carta, por nombre y legal en Estándar
  if (netMemo?.v !== netV || netMemo.n !== cards.length) { const m = new Map(); for (const a of amNet.am) for (const [c, s, q] of netF.get(a.id)?.has || []) if (byId.has(c) && !isJa(c) && rotOf(c) !== 'old') { const x = same(c), o = m.get(x) || new Map(); const y = o.get(a.id) || { id: a.id, q: 0, L: [] }; y.q += q; y.L.push([c, s, q]); o.set(a.id, y); m.set(x, o); } netMemo = { v: netV, n: cards.length, m }; } return [...netMemo.m.get(k)?.values() || []];
}
const needPals = need => { const m = new Map(); let n = 0; for (const o of need) { const l = netHas(o.k); n += Math.min(o.q, l.reduce((s, x) => s + x.q, 0)); for (const x of l) m.set(x.id, (m.get(x.id) || 0) + Math.min(o.q, x.q)); } return { n, by: [...m].sort((a, b) => b[1] - a[1]) }; }; // cartas que faltan y tienen mis amigos

/* ---------- pedidos ---------- */
const pedTitle = p => { const S = pedSide(p), n = amName(S.who), q = nCards(pedQ(S.me ? S.in : S.out)); return p.tipo === 'prestamo' ? S.me ? { pendiente: `Le pediste ${q} a ${n}`, aceptado: `${n} te prestó ${q}`, rechazado: `${n} no te las puede prestar ahora`, cancelado: `Cancelaste lo que pediste a ${n}`, devuelto: `Devolviste ${q} a ${n}` }[p.e] : { pendiente: `${n} te pide ${q} ${pedQ(S.out) === 1 ? 'prestada' : 'prestadas'}`, aceptado: `Le prestaste ${q} a ${n}`, rechazado: `No le prestaste a ${n}`, cancelado: `${n} canceló lo que pidió`, devuelto: `${n} te devolvió ${q}` }[p.e] : { pendiente: S.me ? `Le propusiste un cambio a ${n}` : `${n} te propone un cambio`, aceptado: `Cambio aceptado con ${n}`, rechazado: S.me ? `${n} no quiso el cambio` : `No aceptaste el cambio de ${n}`, cancelado: `Cambio cancelado con ${n}`, devuelto: '' }[p.e]; };
const pedPics = l => `<div class="pmi">${l.slice(0, 12).map(([c, s, q]) => byId.has(c) ? `<button data-a="card" data-c="${esc(c)}" aria-label="${esc(nameOf(c))}">${pic(c, 0, s.split('|')[1], s.split('|')[0])}${q > 1 ? `<b class="num">×${q}</b>` : ''}</button>` : '').join('')}${l.length > 12 ? `<span>y ${l.length - 12} más</span>` : ''}</div>`;
const pedVal = l => l.reduce((s, [c, st, q]) => s + (byId.has(c) ? stPrice(c, st) || 0 : 0) * q, 0);
function pedCard(p) {
  const S = pedSide(p), t = p.tipo === 'cambio', no = S.out.filter(([c, st, q]) => have(c, st) - lentQ(c, st) < q), inc = !S.me && p.e === 'pendiente', b = (e, x, c = '') => `<button class="${c}" data-a="amres" data-id="${esc(p.id)}" data-v="${e}">${x}</button>`;
  const act = inc ? `${no.length ? `<p class="dim">${no.length === 1 ? `Ya no tienes disponible ${esc(nameOf(no[0][0]))}.` : `Ya no tienes disponibles ${no.length} de esas cartas.`}</p>` : ''}<div class="two">${no.length ? '' : b('aceptado', t ? 'Aceptar cambio' : 'Prestar', 'pri')}${b('rechazado', 'Ahora no')}</div>` : p.e === 'pendiente' ? b('cancelado', 'Cancelar') : p.e === 'aceptado' && t ? pedMov(p) ? '<p class="win">Anotado en tus cartas</p>' : `<button class="pri" data-a="ammov" data-id="${esc(p.id)}">Ya lo hicimos: anotar</button>` : p.e === 'aceptado' && !S.me ? b('devuelto', 'Ya me las devolvió') : '';
  return `<div class="amp${inc ? ' new' : ''}"><h3>${esc(pedTitle(p))}</h3>${S.msg ? `<p>“${esc(S.msg)}”</p>` : ''}${t ? `<div class="ab2"><div><p>Recibes <b class="num">${money(pedVal(S.in))}</b></p>${pedPics(S.in)}</div><div><p>Entregas <b class="num">${money(pedVal(S.out))}</b></p>${pedPics(S.out)}</div></div>` : pedPics(S.me ? S.in : S.out)}${act}</div>`;
}
function netNews(row, ico0) {
  if (!amOn()) return; for (const p of amNet.ped) { const S = pedSide(p); if (!S.me && p.e === 'pendiente') row('data-a="pals"', ico0('two'), esc(pedTitle(p)), 'Toca para responder'); else if (p.e === 'aceptado' && p.tipo === 'cambio' && !pedMov(p)) row('data-a="pals"', ico0('two'), esc(pedTitle(p)), 'Cuando lo hagan, anótalo aquí'); }
}

/* ---------- mis amigos ---------- */
const AM_M = { all: 'Todas mis cartas', rep: 'Solo mis repetidas', no: 'Ninguna carta' };
const amForm = p => `<label>Tu nombre para tus amigos<input id="amn" maxlength="30" value="${esc(p?.n || '')}" placeholder="Ej.: Pancho" autocomplete="nickname"></label><label>Qué ven de tus cartas<select id="amm">${opts(AM_M, p?.m || 'all')}</select></label><label class="ck"><input id="amw" type="checkbox"${p && !p.w ? '' : ' checked'}> También lo que tengo en Busco</label><p class="dim">Ven qué cartas tienes y cuántas. No ven lo que pagaste, tus precios, tus ventas, tus mazos, tus partidas ni tu correo.</p><p id="ame" class="loss" role="alert"></p>`;
function amSaveForm() { const n = $('#amn').value.replace(/[<>]/g, '').trim(); if (!n) { $('#ame').textContent = 'Escribe tu nombre.'; $('#amn').focus(); return false; } setPref('amigos', { n, m: $('#amm').value, w: $('#amw').checked ? 1 : 0 }); return true; }
function drawAmis() {
  const p = amPref(); if (!p) return sheet(`${head('Amigos')}<p>Conéctate con tus amigos para ver qué cartas tienen, pedirles prestado y proponer cambios.</p>${amForm()}<button class="pri big1" data-a="amstart">Empezar</button><button data-a="palsold">Usar un enlace de cartas</button>`);
  const mine = amNet.ped.filter(x => { const S = pedSide(x); return !S.me && x.e === 'pendiente' || x.e === 'aceptado' && x.tipo === 'cambio' && !pedMov(x); }), wait = amNet.ped.filter(x => pedSide(x).me && x.e === 'pendiente'), lent = amNet.ped.filter(x => x.tipo === 'prestamo' && x.e === 'aceptado'), rest = amNet.ped.filter(x => !mine.includes(x) && !wait.includes(x) && !lent.includes(x)).slice(0, 8);
  sheet(`${head('Amigos')}${mine.length ? `<h2>Te toca responder</h2>${mine.map(pedCard).join('')}` : ''}
  ${amNet.am.length ? `<h2>Mis amigos</h2>${amNet.am.map(a => { const f = netF.get(a.id) || { has: [], want: [] }, X = crossPal(f), n = X.get.length, m = X.free.length + X.last.length; return `<button class="abr" data-a="amopen" data-id="${esc(a.id)}"><strong>${esc(a.n)}</strong><small class="num">${!f.has.length && !f.want.length ? 'Todavía no agrega cartas' : [n && `tiene ${n} que te ${n === 1 ? 'sirve' : 'sirven'}`, m && `busca ${m} ${m === 1 ? 'tuya' : 'tuyas'}`].filter(Boolean).join(' · ') || `Tiene ${nCards(f.has.reduce((s, x) => s + x[2], 0))}`}</small></button>`; }).join('')}` : '<p>Todavía no tienes amigos conectados. Envía tu enlace a quien ya tenga cuenta en la app.</p>'}
  <button class="${amNet.am.length ? '' : 'pri '}big1" data-a="aminv">Invitar a un amigo</button>
  ${lent.length ? `<h2>Préstamos</h2>${lent.map(pedCard).join('')}` : ''}${wait.length ? `<h2>Esperando respuesta</h2>${wait.map(pedCard).join('')}` : ''}${rest.length ? `<details><summary>Lo último</summary>${rest.map(x => `<p>${esc(pedTitle(x))}<br><small class="dim">${esc(fecha(String(x.upd).slice(0, 10)))}</small></p>`).join('')}</details>` : ''}
  <details><summary>Tengo un código</summary><label>Código de tu amigo<input id="amc" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX"></label><button data-a="amcode">Conectar</button></details>
  <details><summary>Mi nombre y lo que comparto</summary>${amForm(p)}<button class="pri" data-a="amsave">Guardar</button></details><button data-a="palsold">Usar un enlace de cartas</button>`);
}
async function amInvite() {
  cur = { k: 'aminv' }; const me = cur; sheet(`${head('Invitar a un amigo')}<p class="dim" role="status">Creando tu enlace…</p>`); const c = await amTry(async () => { await amPublish(); return amRpc('amigo_codigo'); }); if (cur !== me) return; if (!c) return ACT.pals();
  const u = `${location.origin}${location.pathname}#a=${c}`, q = qrcode(0, 'M'); q.addData(u); q.make(); cur.u = `Conectémonos en Mis cartas para ver qué cartas tenemos: ${u}\nSi ya tienes la app instalada, entra a Amigos y escribe este código: ${c}`;
  sheet(`${head('Invitar a un amigo')}<p>Envíale el enlace, o que escanee este código con su celular. Sirve para una persona y vence en 7 días.</p><div id="qr">${q.createSvgTag({ scalable: true, margin: 0 })}</div><p class="amk num">${esc(c)}</p><button class="pri big1" data-a="amshare">Enviar enlace</button><p class="dim">Tu amigo necesita una cuenta en la app. Al aceptar, los dos verán lo que cada uno eligió compartir.</p><button data-a="pals">Volver</button>`);
}
async function amAsk(code) { // me invitaron: quién es y qué voy a compartir
  code = code.trim().toUpperCase(); if (!amOn()) return; cur = { k: 'amask', code }; const me = cur; sheet(`${head('Conectar con un amigo')}<p class="dim" role="status">Buscando la invitación…</p>`);
  const d = await amTry(async () => await amRpc('amigo_ver', { codigo: code }) || 0); if (cur !== me) return; if (d === undefined) return close(); ls.set('amcod', ''); const n = String(d?.n || '').slice(0, 30);
  if (!d || d.yo || d.ya) return sheet(`${head('Conectar con un amigo')}<p>${!d ? 'Esa invitación no sirve, ya se usó o venció. Pídele otra a tu amigo.' : d.yo ? 'Esta invitación es tuya. Envíasela a un amigo.' : `Ya estás conectado con ${esc(n)}.`}</p><button class="pri big1" data-a="pals">Ver mis amigos</button>`);
  sheet(`${head(`${n} te invita a conectarse`)}<p>Los dos podrán ver las cartas del otro, pedir prestado y proponer cambios. Puedes quitarlo cuando quieras.</p>${amForm(amPref())}<button class="pri big1" data-a="amyes">Conectar con ${esc(n)}</button><button data-a="close">Ahora no</button>`);
}
const amWait = () => { const c = ls.get('amcod'); if (c && amOn() && cards.length) amAsk(c); };

/* ---------- las cartas de un amigo: se tocan para armar un pedido ---------- */
const selKey = x => `${x.c}~${x.s}`;
const amTile = (x, side) => { const on = cur[side].has(selKey(x)), [v, g] = x.s.split('|'); return `<button class="card amt${on ? ' on' : ''}"${tint(x.c)} data-a="amsel" data-v="${side}" data-c="${esc(x.c)}" data-st="${esc(x.s)}" data-n="${x.max || 1}" aria-pressed="${on}">${pic(x.c, 2, g || (isJa(x.c) ? 'ja' : 'es'), v)}<strong>${esc(nameOf(x.c))}</strong><b class="num">${money(x.p)}</b>${x.max > 1 ? `<small class="num">${side === 'in' ? 'tiene' : 'te sobran'} ${x.max}</small>` : ''}<em aria-hidden="true">✓</em></button>`; };
function amData() { // todo lo suyo y lo mío que se puede elegir
  const f = netF.get(cur.id) || { has: [], want: [] }, X = crossPal(f), mx = new Map(f.has.map(([c, s, q]) => [c + '~' + s, q])), th = l => l.map(x => ({ ...x, max: mx.get(selKey(x)) || 1 })), done = new Set(X.get.map(selKey)), free = l => l.map(x => ({ ...x, max: Math.max(1, have(x.c, x.s) - lentQ(x.c, x.s) - (l === X.free ? 1 : 0)) }));
  const rest = f.has.filter(([c, s]) => byId.has(c) && !done.has(c + '~' + s)).map(([c, s, q]) => ({ c, s, q, max: q, p: stPrice(c, s) })).sort((a, b) => (b.p || 0) - (a.p || 0)), my = new Set([...X.free, ...X.last].map(x => x.c)), dup = [...stock()].filter(([c, o]) => o.total > 1 && byId.has(c) && !my.has(c)).map(([c, o]) => { const [s, n] = Object.entries(o.st).sort((a, b) => b[1] - a[1])[0]; return { c, s, max: Math.min(o.total - 1, n - lentQ(c, s)), p: stPrice(c, s) }; }).filter(x => x.max > 0).sort((a, b) => (b.p || 0) - (a.p || 0));
  return { f, X, wish: th(X.wish), deck: th(X.deck), goal: th(X.goal), rest, free: free(X.free), last: free(X.last), dup };
}
const amGrid = (l, side) => `<div class="shelf amg">${l.map(x => amTile(x, side)).join('')}</div>`;
function amRest() { const w = norm(cur.q).split(/\s+/).filter(Boolean), l = cur.d.rest.filter(x => { const c = byId.get(x.c), t = norm(`${c.es} ${c.en} ${c.set.es}`); return w.every(y => t.includes(y)); }); return l.length ? amGrid(l.slice(0, cur.more), 'in') + (l.length > cur.more ? `<div class="tools"><button data-a="ammore">Ver más (${l.length - cur.more})</button></div>` : '') : `<p class="dim">${w.length ? 'Ninguna coincide.' : 'No tiene más cartas.'}</p>`; }
const amBar = () => { const n = [...cur.in.values()].reduce((s, x) => s + x.q, 0), m = [...cur.out.values()].reduce((s, x) => s + x.q, 0); return `<span class="num">${n || m ? [n && `Pides ${n}`, m && `Ofreces ${m}`].filter(Boolean).join(' · ') : 'Toca las cartas que quieres'}</span><button class="pri" data-a="amnext"${n ? '' : ' disabled'}>Continuar</button>`; };
function drawAmi() {
  const a = amBy(cur.id); if (!a) return ACT.pals(); const D = cur.d ||= amData(), { f, X } = D, E = evenPal(X.get, X.free), sec = (t, l, side, s = '') => l.length ? `<h2>${t} <span class="num dim">${l.length}</span></h2>${s ? `<p class="dim">${s}</p>` : ''}${amGrid(l.slice(0, 24), side)}` : '';
  sheet(`${head(a.n)}${!f.has.length && !f.want.length ? '<p class="note"><span>Todavía no agrega cartas, o eligió no mostrarlas.</span></p>' : ''}
  ${E ? `<div class="pale"><h2>Cambio parejo</h2><div class="ab2"><div><p>Recibes <b class="num">${money(E.si)}</b></p>${pedPics(E.in.map(x => [x.c, x.s, 1]))}</div><div><p>Entregas <b class="num">${money(E.so)}</b></p>${pedPics(E.out.map(x => [x.c, x.s, 1]))}</div></div><button class="pri big1" data-a="ameven">Usar este cambio</button></div>` : ''}
  ${sec('Tiene lo que buscas', D.wish, 'in')}${sec('Te sirve para tus mazos', D.deck, 'in')}${sec('Te falta para tus metas', D.goal, 'in')}
  ${sec('Busca y te sobra', D.free, 'out')}${sec('Busca, pero tienes pocas', D.last, 'out')}
  ${D.rest.length ? `<h2>${X.get.length ? 'Sus otras cartas' : 'Sus cartas'} <span class="num dim">${D.rest.length}</span></h2><input id="amq" type="search" value="${esc(cur.q)}" placeholder="Buscar entre sus cartas" aria-label="Buscar entre sus cartas" autocomplete="off"><div id="amrest">${amRest()}</div>` : ''}
  ${f.has.length && D.dup.length ? `<details${cur.dup ? ' open' : ''}><summary>Ofrecer de mis repetidas</summary>${amGrid(D.dup.slice(0, 60), 'out')}</details>` : ''}
  <div class="two"><button data-a="pals">Volver</button><button class="loss" data-a="amdel">Quitar de mis amigos</button></div>${f.has.length ? `<div class="gdb ambar">${amBar()}</div>` : ''}`);
}
function drawAmNext() {
  const a = amBy(cur.id), I = [...cur.in.values()], O = [...cur.out.values()], v = l => l.reduce((s, x) => s + (stPrice(x.c, x.s) || 0) * x.q, 0), row = (x, side) => `<div class="row">${pic(x.c, 0, x.s.split('|')[1], x.s.split('|')[0])}<div class="t">${esc(nameOf(x.c))}<small>${esc(stName(x.c, x.s))}</small></div><div class="step"><button data-a="amq" data-v="${side}" data-id="${esc(selKey(x))}" data-d="-1" aria-label="Quitar una">−</button><b class="num">${x.q}</b><button data-a="amq" data-v="${side}" data-id="${esc(selKey(x))}" data-d="1"${x.q >= x.max ? ' disabled' : ''} aria-label="Agregar una">+</button></div></div>`;
  sheet(`${head(O.length ? `Cambio con ${a?.n}` : `Pedir a ${a?.n}`)}<h2>Recibes${O.length ? ` <span class="num dim">${money(v(I))}</span>` : ''}</h2>${I.map(x => row(x, 'in')).join('')}${O.length ? `<h2>Entregas <span class="num dim">${money(v(O))}</span></h2>${O.map(x => row(x, 'out')).join('')}` : ''}<label>Mensaje (opcional)<input id="amt" maxlength="120" value="${esc(cur.msg || '')}" placeholder="Ej.: las necesito para el sábado" autocomplete="off"></label>
  <button class="pri big1" data-a="amsend">${O.length ? 'Proponer cambio' : 'Pedir prestadas'}</button><button data-a="amback">${O.length ? 'Seguir eligiendo' : 'Ofrecer algo a cambio'}</button><p class="dim">${O.length ? 'Los precios son de referencia. Nada se mueve en tus cartas hasta que lo anoten.' : 'Le llega a su app. Si acepta, el préstamo queda anotado para los dos.'}</p>`);
}
const amGo = f => { f(); $('#sheet').scrollTop = 0; };
const CONEC = {
  pals: async () => { if (!amOn()) return ACT.palsold(); cur = { k: 'amis' }; const me = cur; await netCache(); if (cur !== me) return; amGo(drawAmis); if (amPref()) { await amRefresh(); if (cur === me && !$('#body').contains(document.activeElement?.closest?.('input,select'))) reDraw(drawAmis); } },
  palsold: () => { cur = { k: 'pals' }; drawPals(); $('#sheet').scrollTop = 0; },
  amstart: async () => { if (!amSaveForm()) return; toast('Listo. Ahora invita a tus amigos'); ACT.pals(); }, amsave: () => { if (!amSaveForm()) return; toast('Guardado'); ACT.pals(); },
  aminv: amInvite, amshare: async () => { const text = cur.u; if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(text); toast('Enlace copiado. Pégalo en el chat de tu amigo'); } catch { toast('No pude copiarlo. Usa el código'); } }, amcode: () => { const c = $('#amc').value.match(/[A-Z0-9]{4}-?[A-Z0-9]{4}-?[A-Z0-9]{4}\s*$/i)?.[0].replace(/[-\s]/g, ''); if (!c) return toast('Escribe el código completo'); amAsk(c.replace(/^(.{4})(.{4})/, '$1-$2-')); },
  amyes: async (e, b) => { if (!amSaveForm()) return; const code = cur.code; b.disabled = true; const id = await amTry(async () => { await amPublish(); return amRpc('amigo_aceptar', { codigo: code }); }); if (id === undefined) { b.disabled = false; return; } if (!id) { toast('Esa invitación ya no sirve'); return ACT.pals(); } await amRefresh(); toast(`Conectado con ${amName(id)}`); amBy(id) ? ACT.amopen({ id }) : ACT.pals(); },
  amopen: e => { cur = { k: 'ami', id: e.id, in: new Map(), out: new Map(), q: '', more: 24 }; amGo(drawAmi); for (const x of cur.d?.X.get.slice(0, 40) || []) fetchPrice(x.c).catch(() => {}); },
  amsel: (e, b) => { const m = cur[e.v], k = `${e.c}~${e.st}`, on = !m.delete(k); if (on) m.set(k, { c: e.c, s: e.st, q: 1, max: +e.n }); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); $('.ambar').innerHTML = amBar(); },
  ammore: () => { cur.more += 48; $('#amrest').innerHTML = amRest(); }, ameven: () => { const E = evenPal(cur.d.X.get, cur.d.X.free); if (!E) return; for (const [s, l] of [['in', E.in], ['out', E.out]]) { cur[s] = new Map(l.map(x => [selKey(x), { c: x.c, s: x.s, q: 1, max: 1 }])); } amGo(drawAmNext); },
  amnext: () => { cur.top = $('#sheet').scrollTop; amGo(drawAmNext); }, amback: () => { cur.msg = $('#amt').value; cur.dup = true; drawAmi(); $('#sheet').scrollTop = cur.top || 0; },
  amq: e => { const m = cur[e.v], x = m.get(e.id); if (!x) return; cur.msg = $('#amt').value; x.q = Math.min(x.max, x.q + +e.d); if (x.q < 1) m.delete(e.id); if (!cur.in.size) return amGo(drawAmi); reDraw(drawAmNext); },
  amsend: async (e, b) => { const l = m => [...m.values()].map(x => [x.c, x.s, x.q]), me = cur, id = cur.id, t = cur.out.size ? 'cambio' : 'prestamo', d = { in: l(cur.in), out: l(cur.out), msg: $('#amt').value.trim() }; if (d.in.length + d.out.length > 60) return toast('Son muchas cartas para un solo pedido'); b.disabled = true; const r = await amTry(() => amRpc('pedir', { para: id, tipo: t, d })); if (!r) { b.disabled = false; return; } toast(`Enviado a ${amName(id)}`); if (cur === me) ACT.pals(); else amRefresh(); },
  amres: async (e, b) => { const p = amNet.ped.find(x => x.id === e.id); if (!p) return; b.disabled = true; const ok = await amTry(() => amRpc('responder', { pedido: p.id, estado: e.v })); if (ok === undefined) { b.disabled = false; return; } if (!ok) toast('Ese pedido ya cambió'); else { p.e = e.v; if (e.v === 'devuelto') { const l = loansOf(p.id).filter(r => !r.del); if (l.length) putAll(l.map(r => ({ ...r, del: 1 }))); } else await amLoans().catch(() => {}); toast({ aceptado: p.tipo === 'cambio' ? 'Cambio aceptado. Anótalo cuando lo hagan' : 'Préstamo anotado', rechazado: 'Respondido', cancelado: 'Cancelado', devuelto: 'De vuelta contigo' }[e.v]); } if (cur?.k === 'amis') reDraw(drawAmis); amRefresh(); },
  ammov: e => { const p = amNet.ped.find(x => x.id === e.id); if (!p) return; const S = pedSide(p), f = l => l.filter(x => byId.has(x[0])).map(([c, s, q]) => ({ c, ...unsk(s), q })); openMov({ id: 'ped:' + p.id, type: 'mov', kind: 'trade', in: f(S.in), out: f(S.out), note: `Con ${amName(S.who)}` }); },
  amdel: () => { const a = amBy(cur.id); cur = { k: 'amdel', id: a.id }; sheet(`${head(`¿Quitar a ${a.n}?`)}<p>Dejarán de ver las cartas del otro y se cancelan los pedidos sin responder. Para volver a conectarse necesitan otra invitación.</p><div class="two"><button data-a="amopen" data-id="${esc(a.id)}">Volver</button><button class="loss" data-a="amdelok">Quitar</button></div>`); },
  amdelok: async (e, b) => { b.disabled = true; const r = await amTry(() => amRpc('amigo_quitar', { quien: cur.id })); if (r === undefined) { b.disabled = false; return; } amNet.am = amNet.am.filter(x => x.id !== cur.id); netF.delete(cur.id); netV++; toast('Ya no están conectados'); ACT.pals(); },
  ptpal: e => { // desde Mazos para ti: pide a un amigo lo que falta
    const f = cur.f; if (!f) return; ACT.amopen({ id: e.id }); for (const o of f.need) { let left = o.q; for (const x of netHas(o.k).find(y => y.id === e.id)?.L || []) { const q = Math.min(left, x[2]); if (q > 0) { cur.in.set(x[0] + '~' + x[1], { c: x[0], s: x[1], q, max: x[2] }); left -= q; } } } cur.msg = `Para armar ${f.g.name}`; amGo(drawAmNext); },
};
document.addEventListener('input', e => { if (e.target.id === 'amq' && cur?.k === 'ami') { cur.q = e.target.value; cur.more = 24; $('#amrest').innerHTML = amRest(); } });
addEventListener('hashchange', () => { const m = NUBE && location.hash.match(/^#a=([\w-]{4,40})$/); if (m) { history.replaceState(null, '', location.pathname); ls.set('amcod', m[1]); if (amOn()) amWait(); else nbSheet('in'); } });
