'use strict';
/* Cuentas y sincronización con Supabase. Se usa en Vercel; en GitHub Pages la app sigue guardando en el repositorio privado. Se carga antes que app.js.
   Cada registro es una fila con dueño (tabla registros). seq crece con cada cambio: se trae solo lo posterior al último visto.
   La clave de abajo es pública por diseño: lo que protege los datos son los permisos por fila de la base. */
const NUBE = !/(^|\.)github\.io$/.test(location.hostname), NB_LOCAL = location.hostname === 'localhost'; // en localhost habla con el servidor de prueba
const NB_URL = NB_LOCAL ? location.origin + '/nb' : 'https://rwfadsqpunjphhieotdb.supabase.co', NB_KEY = 'sb_publishable_Cz2uuXnfr5x5qZEhebyEcg_NXixuxKW';
let tmNone = false, nb = null, nbSeq = null, nbMode = 'in', [, nbKind, nbInv] = NUBE && location.hash.match(/^#([ira])=([\w-]{4,40})$/) || ['', '', '']; if (nbInv) history.replaceState(null, '', location.pathname); const nbGoIn = NUBE && location.hash === '#entrar'; if (nbGoIn) history.replaceState(null, '', location.pathname); if (nbKind === 'a') { try { localStorage.setItem('amcod', nbInv); } catch {} nbInv = ''; } // invitación de un amigo: se usa al entrar
const nbRead = () => { try { const s = JSON.parse(ls.get('nube')); return s?.r && s.id ? s : null; } catch { return null; } };
function nbStart() { nb = nbRead(); return nb ? 'nube' : ''; } // valor de key: conectado o no
const nbSave = d => { nb = { a: d.access_token, r: d.refresh_token, exp: Date.now() + (d.expires_in || 3600) * 1000, id: d.user.id, mail: d.user.email }; ls.set('nube', JSON.stringify(nb)); };
const nbFetch = (p, o = {}) => fetch(`${NB_URL}/${p}`, { cache: 'no-store', ...o, headers: { apikey: NB_KEY, 'content-type': 'application/json', ...o.headers }, signal: AbortSignal.timeout(20000) });
const nbClosed = () => { nb = null; key = ''; ls.set('nube', ''); ls.set('nbout', '1'); softRender(); return fail('Tu sesión se cerró. Entra de nuevo.'); };
async function nbToken(bad) { // una sola ventana renueva a la vez; las demás usan lo que quedó guardado
  const ok = s => s && s.a !== bad && s.exp - Date.now() > 60e3; if (ok(nb)) return nb.a;
  const go = async () => {
    const s = nbRead(); if (!s) throw nbClosed(); if (ok(s)) { nb = s; return s.a; }
    const r = await nbFetch('auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: s.r }) });
    if ([400, 401, 403].includes(r.status)) throw nbClosed(); if (!r.ok) throw new Error(r.status);
    nbSave(await r.json()); return nb.a;
  };
  return navigator.locks ? navigator.locks.request('nube', go) : go();
}
async function nbApi(p, o = {}) {
  let a = await nbToken(), r = await nbFetch(p, { ...o, headers: { authorization: 'Bearer ' + a } });
  if (r.status === 401) { a = await nbToken(a); r = await nbFetch(p, { ...o, headers: { authorization: 'Bearer ' + a } }); }
  if (r.status === 429) throw fail('Demasiados intentos seguidos. Se reintentará solo.');
  return r;
}
async function nbPull() {
  if (nbSeq === null) { const k = await kvGet('nbseq'); nbSeq = k?.id === nb?.id ? k.n : 0; }
  let news = false, moved = false;
  for (;;) {
    const r = await nbApi(`rest/v1/registros?select=d,seq&seq=gt.${nbSeq}&order=seq&limit=1000`); if (!r.ok) throw new Error(r.status);
    const l = await r.json(); for (const { d: x, seq } of l) {
      nbSeq = seq; moved = true; if (!x || typeof x.id !== 'string' || typeof x.type !== 'string' || !Number.isFinite(x.t)) continue;
      const mine = recs.get(x.id); if (!mine || x.t > mine.t) { store({ ...x, dirty: 0 }); news = true; }
    }
    if (l.length < 1000) break;
  }
  if (moved) kvSet('nbseq', { id: nb.id, n: nbSeq });
  if (news) { stockMemo = null; softRender(); setTimeout(() => loadPrices(), 300); }
}
async function nbSend(l) {
  const r = await nbApi('rest/v1/rpc/guardar', { method: 'POST', body: JSON.stringify({ items: l.map(({ dirty, rev, ...x }) => x) }) });
  if (r.status === 400 || r.status === 413) { if (l.length > 1) { const m = l.length >> 1; let bad = null; for (const h of [l.slice(0, m), l.slice(m)]) try { await nbSend(h); } catch (e) { if (!e.known || !key) throw e; bad = e; } if (bad) throw bad; return; } throw fail('Un cambio no se pudo guardar en tu cuenta. Sigue guardado en este equipo.'); }
  if (!r.ok) throw new Error(r.status);
  for (const { id, t } of l) { const x = recs.get(id); if (x?.t === t) store({ ...x, dirty: 0 }); }
}
async function nbPush() {
  const l = [...recs.values()].filter(x => x.dirty); let bad = null;
  for (let i = 0; i < l.length; i += 400) try { await nbSend(l.slice(i, i + 400)); } catch (e) { if (!e.known || !key) throw e; bad = e; }
  if (bad) throw bad;
}
async function nbTm() {
  if (!key || Date.now() - tmAt < 25000) return; tmAt = Date.now();
  try {
    const r = await nbApi('rest/v1/tcgmatch?select=d,at' + (tmTag ? '&at=gt.' + encodeURIComponent(tmTag) : '')); if (!r.ok) return; const [x] = await r.json(); if (!x?.d?.cards) { tmNone = !tmTag; return; } tmNone = false;
    tm = x.d; tmTag = x.at; kvSet('tm', tm); softRender(); if (cur?.k === 'card' && !/^(mp|wmax)$/.test(document.activeElement?.id)) drawCard();
  } catch {}
}

/* ---------- entrar, crear cuenta y salir ---------- */
const nbNote = () => ls.get('nbout') === '1' ? 'Tu sesión se cerró. Lo que marques se guarda en este equipo.' : 'Por ahora se guarda solo en este equipo.';
const NB_T = { in: ['Entrar', 'Usa la misma cuenta en el computador y el celular para ver las mismas cartas.', 'Entrando…'], up: ['Crear cuenta', 'Necesitas un código de invitación. Los demás no ven tus cartas, salvo los amigos con que tú te conectes.', 'Creando…'], re: ['Recuperar contraseña', 'Pide un código a la persona que te invitó y elige una contraseña nueva. Tus cartas siguen en tu cuenta.', 'Cambiando…'] };
function nbSheet(m) {
  nbMode = m || nbMode; cur = { k: 'nube' }; const up = nbMode === 'up', re = nbMode === 're', mail = $('#nbm')?.value || ls.get('nbmail') || '', [t, p] = NB_T[nbMode], code = nbInv && (nbKind === 'r') === re ? nbInv : '';
  sheet(`${head(t)}<p>${p}</p>${ls.get('amcod') ? '<div class="note"><span>Un amigo te invitó a conectarse. Entra con tu cuenta y sigue desde ahí.</span></div>' : ''}
  <form id="nbf" class="nbf" novalidate><label>Correo<input id="nbm" type="email" name="email" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(mail)}"></label>
  <label>Contraseña${re ? ' nueva' : ''}<input id="nbp" type="password" name="password" autocomplete="${up || re ? 'new-password' : 'current-password'}">${up || re ? '<small class="dim">Mínimo 10 caracteres.</small>' : ''}</label>
  ${up || re ? `<label>Código ${re ? 'para recuperar' : 'de invitación'}<input id="nbc" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(code)}"></label>` : ''}
  <p id="nbe" class="loss" role="alert" hidden></p><button class="pri big1" type="submit">${re ? 'Cambiar y entrar' : t}</button></form>
  ${up ? '<p class="dim">Quien administra la app guarda tu correo y tus datos en su base, hace copias de respaldo y técnicamente podría verlos. Tu contraseña no la ve nadie.</p>' : ''}
  <button data-a="nbmode" data-v="${up || re ? 'in' : 'up'}">${up ? 'Ya tengo cuenta' : re ? 'Volver a entrar' : 'Tengo una invitación'}</button>${up || re ? '' : '<button data-a="nbmode" data-v="re">Olvidé mi contraseña</button>'}`);
}
const nbSay = t => { const e = $('#nbe'); if (e) { e.textContent = t; e.hidden = !t; } };
const nbWhy = (s, d) => { const c = d?.error_code || '', m = String(d?.msg || d?.message || d?.error_description || ''); return c === 'invalid_credentials' ? 'El correo o la contraseña no coinciden.' : c === 'email_not_confirmed' ? 'Falta confirmar tu correo. Revisa el mensaje que te llegó.' : /user_already_exists|email_exists/.test(c) ? 'Ese correo ya tiene cuenta. Toca “Ya tengo cuenta”.' : c === 'weak_password' ? 'Esa contraseña es muy fácil. Usa una más larga.' : c === 'same_password' ? 'Es la misma contraseña de ahora.' : /email_address/.test(c) ? 'Revisa el correo: no parece válido.' : s === 429 || /rate_limit/.test(c) ? 'Demasiados intentos. Espera unos minutos.' : /invitacion|saving new user/i.test(m) ? 'El código de invitación no sirve o ya se usó.' : 'No se pudo. Intenta de nuevo en un momento.'; };
const nbWipe = () => new Promise(ok => { recs.clear(); if (!idb) return ok(); const t = idb.transaction(['recs', 'kv'], 'readwrite'); t.objectStore('recs').clear(); t.objectStore('kv').delete('nbseq'); t.objectStore('kv').delete('tm'); t.objectStore('kv').delete('net'); t.oncomplete = t.onerror = t.onabort = () => ok(); });
async function nbEnter(d) { // d: sesión nueva
  const own = ls.get('nbown'), id = d.user.id, other = own && own !== id;
  if (other && [...recs.values()].some(r => r.dirty)) { nbSay('Este equipo tiene cambios de otra cuenta sin enviar. Entra primero con esa cuenta.'); return; }
  if (other) { await nbWipe(); ls.set('snap', ''); } else if (!own) for (const r of [...recs.values()]) if (!r.dirty) store({ ...r, dirty: 1 }); // lo que ya había en el equipo pasa a la cuenta
  nbSave(d); ls.set('nbown', id); ls.set('nbmail', d.user.email); ls.set('nbout', ''); if (other) { location.reload(); return; }
  key = 'nube'; tmNone = false; nbSeq = null; tmTag = ''; tmAt = 0; wait = 0; problem = ''; nbInv = '';
  close(); render(); toast('Entraste. Trayendo tus cartas'); await sync(); render(); if (online) toast('Todo sincronizado'); amWait();
}
let nbBusy = false;
async function nbGo() {
  if (nbBusy) return; const up = nbMode === 'up', re = nbMode === 're', email = $('#nbm').value.trim().toLowerCase(), password = $('#nbp').value, codigo = $('#nbc')?.value.trim().toUpperCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return nbSay('Escribe tu correo completo.'); if (!password) return nbSay('Escribe tu contraseña.');
  if ((up || re) && password.length < 10) return nbSay('La contraseña necesita al menos 10 caracteres.'); if ((up || re) && !codigo) return nbSay(re ? 'Escribe el código que te dieron.' : 'Escribe tu código de invitación.');
  nbBusy = true; nbSay(''); const b = $('#nbf [type=submit]'), t = b.textContent; b.disabled = true; b.textContent = NB_T[nbMode][2];
  try {
    if (re) {
      const r = await nbFetch('rest/v1/rpc/recuperar', { method: 'POST', body: JSON.stringify({ correo: email, codigo, clave: password }) }), d = await r.json().catch(() => null);
      if (!r.ok || d !== true) { nbSay(r.status === 400 ? 'Esa contraseña no sirve. Usa entre 10 y 70 caracteres.' : r.ok ? 'El código no sirve, ya se usó o no es de ese correo.' : 'No se pudo. Intenta de nuevo en un momento.'); nbBusy = false; b.disabled = false; b.textContent = t; return; }
      ls.set('nbmail', email); nbInv = ''; nbMode = 'in'; // el código ya se gastó: si falla lo que sigue, basta con entrar
    }
    const r = await nbFetch(up ? 'auth/v1/signup' : 'auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify(up ? { email, password, data: { codigo } } : { email, password }) }), d = await r.json().catch(() => null);
    if (!r.ok) { if (re) nbSheet('in'); nbSay(re ? 'Contraseña cambiada. Entra con la nueva.' : nbWhy(r.status, d)); } else if (d?.access_token) await nbEnter(d);
    else { ls.set('nbmail', email); nbSheet('in'); nbSay('Cuenta creada. Confirma el correo que te llegó y después entra aquí.'); }
  } catch { if (re && nbMode === 'in') nbSheet('in'); nbSay(re && nbMode === 'in' ? 'Contraseña cambiada. Entra con la nueva.' : 'Sin conexión. Revisa tu internet e intenta de nuevo.'); }
  nbBusy = false; if (b.isConnected) { b.disabled = false; b.textContent = t; }
}
document.addEventListener('submit', e => { if (e.target.id === 'nbf') { e.preventDefault(); nbGo(); } else if (e.target.id === 'nbw') { e.preventDefault(); nbPass(); } });
addEventListener('storage', e => { if (NUBE && e.key === 'nube' && (nbRead()?.id || '') !== (nb?.id || '')) location.reload(); else if (NUBE && e.key === 'nube') nb = nbRead(); });
function nbPair() { // aquí el QR es solo la dirección: no lleva ningún permiso
  const q = qrcode(0, 'M'), u = location.origin + location.pathname; q.addData(u); q.make();
  $('#pair').innerHTML = `<div style="display:grid;gap:10px"><h2 style="margin:0">Tu cuenta</h2><p>${esc(nb?.mail || '')}</p><details><summary>Abrir en otro equipo</summary><p>Escanea el código y entra con tu correo y contraseña.</p><div id="qr">${q.createSvgTag({ scalable: true, margin: 0 })}</div></details>${iosWeb() ? '<button data-a="install">Agregar la app a mi inicio</button>' : ''}</div>`;
}
function nbInstall() { cur = { k: 'inst' }; sheet(`${head('Déjala en tu inicio')}<ol><li>Toca <b>Compartir</b> en la barra de Safari.</li><li>Elige <b>Agregar a inicio</b> y confirma.</li><li>Abre la app desde tu inicio y entra con tu correo y contraseña.</li></ol><button class="pri big1" data-a="close">Listo</button>`); }
function nbPassSheet() { cur = { k: 'nbw' }; sheet(`${head('Cambiar contraseña')}<form id="nbw" class="nbf" novalidate><input type="email" name="email" autocomplete="username" value="${esc(nb?.mail || '')}" hidden><label>Contraseña nueva<input id="nbp" type="password" autocomplete="new-password"><small class="dim">Mínimo 10 caracteres.</small></label><p id="nbe" class="loss" role="alert" hidden></p><button class="pri big1" type="submit">Cambiar contraseña</button></form>`); }
async function nbPass() {
  const password = $('#nbp').value; if (password.length < 10) return nbSay('La contraseña necesita al menos 10 caracteres.');
  try { const r = await nbApi('auth/v1/user', { method: 'PUT', body: JSON.stringify({ password }) }); if (!r.ok) return nbSay(nbWhy(r.status, await r.json().catch(() => null))); close(); toast('Contraseña cambiada'); } catch (e) { nbSay(e.known ? e.message : 'Sin conexión. Intenta de nuevo.'); }
}
async function nbLeave() {
  if ([...recs.values()].some(r => r.dirty)) { await sync(); if ([...recs.values()].some(r => r.dirty)) return toast('Hay cambios sin enviar. Conéctate a internet y vuelve a intentarlo.'); }
  await avLeave().catch(() => {}); try { await nbApi('auth/v1/logout?scope=local', { method: 'POST' }); } catch {}
  nb = null; key = ''; ls.set('nube', ''); await nbWipe(); ls.set('nbown', ''); ls.set('snap', ''); ls.set('amh', ''); ls.set('amcod', ''); location.reload(); // en la cuenta queda todo; en este equipo, nada
}
const NUBE_ = { nbmode: e => nbSheet(e.v), nbpass: nbPassSheet, nbleave: nbLeave };
