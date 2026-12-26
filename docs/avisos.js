'use strict';
/* Avisos al celular aunque la app esté cerrada. Solo con cuenta (Vercel). Se carga antes que app.js.
   Cada equipo se anota por separado; lo que se eligió queda en este equipo (avpref). Los manda la función avisos/ de Supabase. */
const AV_K = { amigos: ['Pedidos y cambios', 'Cuando te piden cartas, te proponen un cambio o te responden'], liga: ['Liga de amigos', 'Invitaciones y partidas que anotan contigo'], torneos: ['Mañana hay torneo', 'La tarde anterior a los torneos que agendaste'], precios: ['Cartas que buscas', 'Cuando una llega al precio máximo que pusiste'] };
const avHas = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window, avPref = () => { const v = ls.get('avpref'); return v ? v.split(',').filter(k => AV_K[k]) : null; }, avOn = () => amOn() && avHas() && Notification.permission === 'granted' && !!avPref();
const avReady = ms => Promise.race([navigator.serviceWorker.ready, new Promise((_, n) => setTimeout(() => n(fail('La app todavía se está instalando en este equipo. Intenta en un momento.')), ms))]), avSub = async () => avHas() ? (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() || null : null;
let avKey = '', avBusy = false; const avB64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const avSend = (s, l) => { const k = s.toJSON().keys; return amRpc('avisos_poner', { e: s.endpoint, p: k.p256dh, a: k.auth, pref: l }); };
async function avJoin(l) { // anota este equipo; si estaba con otra clave, la renueva
  const reg = await avReady(10000); avKey ||= await amRpc('avisos_clave') || ''; if (!avKey) throw fail('Los avisos no están disponibles ahora. Intenta más tarde.');
  let s = await reg.pushManager.getSubscription(); if (s?.options?.applicationServerKey && avB64(s.options.applicationServerKey) !== avKey) { await s.unsubscribe(); s = null; }
  s ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(avKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)) }); await avSend(s, l); ls.set('avpref', l.join(',')); ls.set('avat', `${nb.id}|${s.endpoint}|${today()}`); return s;
}
async function avCheck() { // el teléfono a veces cambia la dirección: se revisa al abrir, una vez al día
  if (avBusy || !avOn()) return; avBusy = true; try { const s = await avSub(); if (!s || ls.get('avat') !== `${nb.id}|${s.endpoint}|${today()}`) await avJoin(avPref()); } catch {} finally { avBusy = false; }
}
async function avLeave() { // al salir de la cuenta o apagarlos, este equipo deja de recibir
  const s = await avSub().catch(() => null); if (s) { let err; try { await amRpc('avisos_quitar', { e: s.endpoint }); } catch (e) { err = e; } const off = await s.unsubscribe().catch(() => false); if (err && !off) throw err; } ls.set('avpref', ''); ls.set('avat', '');
}
function drawAv() {
  const on = avOn(), l = avPref() || Object.keys(AV_K), den = avHas() && Notification.permission === 'denied', phone = iosWeb();
  const list = `<div class="avl">${Object.entries(AV_K).map(([k, [t, s]]) => `<label class="ck"><input type="checkbox" class="avk" value="${k}"${l.includes(k) ? ' checked' : ''}><span><b>${t}</b><small>${s}</small></span></label>`).join('')}</div>`;
  sheet(`${head('Avisos')}${phone ? `<p>En iPhone los avisos funcionan con la app en tu inicio.</p><ol><li>Toca <b>Compartir</b> en la barra de Safari.</li><li>Elige <b>Agregar a inicio</b> y confirma.</li><li>Abre la app desde tu inicio, entra a tu cuenta y vuelve a <b>Avisos</b>.</li></ol>` : !avHas() ? '<p>Este navegador no permite avisos. En iPhone necesitas iOS 16.4 o más nuevo; en computador y Android funciona con Chrome.</p>'
    : den ? '<p>Los avisos están bloqueados en este equipo.</p><p class="dim">En iPhone: Ajustes → Notificaciones → Mis cartas → Permitir. En Android y computador: ajustes del sitio en el navegador → Notificaciones → Permitir. Después vuelve aquí.</p>'
    : on ? `<p class="avs">${ic('bell')}<b>Activados en este equipo</b></p>${list}<button class="pri big1" data-a="avtest">Mandarme uno de prueba</button><button class="loss" data-a="avoff">Desactivar en este equipo</button>`
    : `<p>Entérate aunque la app esté cerrada. Elige qué te avisamos:</p>${list}<button class="pri big1" data-a="avgo">Activar avisos</button><p class="dim">Tu equipo te pedirá permiso. Se activan por separado en cada equipo.</p>`}`);
}
// lugares a los que puede llevar un aviso
function avGo(u) {
  if (typeof u !== 'string' || u.length > 160) return; if (!amOn()) return nbSheet('in'); const i = u.indexOf(':'), k = i < 0 ? u : u.slice(0, i), v = i < 0 ? '' : u.slice(i + 1);
  if (k === 'pals') ACT.pals(); else if (k === 'lam') ACT.lam(); else if (k === 'avisos') ACT.avisos(); else if (k === 'wish') { close(); ACT.go({ v: 'cards:wish' }); } else if (k === 'dia' && recs.get(v) && !recs.get(v).del) ACT.dia({ id: v }); else if (k === 'card' && byId.has(v)) ACT.card({ c: v });
  else if (k === 'liga' && laId(v)) (async () => { await netCache(); if (!laBy(v)) await amRefresh(); laBy(v) ? ACT.laopen({ id: v }) : ACT.lam(); })();
}
let avTo = ''; const avRead = () => { const m = NUBE && location.hash.match(/^#n=([^#]{1,300})$/); if (!m) return; history.replaceState(null, '', location.pathname); try { avTo = decodeURIComponent(m[1]); } catch {} };
avRead(); const avOpen = () => { if (avTo && cards.length) { const u = avTo; avTo = ''; avGo(u); } };
addEventListener('hashchange', () => { avRead(); avOpen(); }); navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.av && NUBE) { avTo = String(e.data.av); avOpen(); netTick(true).catch(() => {}); } });
document.addEventListener('change', async e => { if (!e.target.classList?.contains('avk') || cur?.k !== 'av' || !avOn()) return; const l = [...document.querySelectorAll('.avk:checked')].map(x => x.value), me = cur; try { await avJoin(l); toast('Guardado'); } catch (x) { toast(x.known ? x.message : 'Sin conexión. Intenta de nuevo.'); if (cur === me) reDraw(drawAv); } });
const avRow = () => amOn() && avHas() && !avOn() && !iosWeb() && Notification.permission === 'default' ? '<button class="abr" data-a="avisos"><strong>Activa los avisos</strong><small>Entérate de esto aunque la app esté cerrada</small></button>' : '';
const AVIS = {
  avisos: () => { if (!NUBE) return toast('Los avisos están en la app nueva, donde cada uno tiene su cuenta'); if (!amOn()) return nbSheet('in'); cur = { k: 'av' }; drawAv(); $('#sheet').scrollTop = 0; if (avHas() && !avKey) amRpc('avisos_clave').then(k => { avKey = k || ''; }).catch(() => {}); },
  avgo: async (e, b) => { const l = [...document.querySelectorAll('.avk:checked')].map(x => x.value), me = cur; if (!l.length) return toast('Elige al menos uno'); b.disabled = true; b.textContent = 'Activando, puede tardar un poco…';
    try { const p = await Notification.requestPermission(); if (p === 'granted') { const s = await avJoin(l); toast('Avisos activados'); amRpc('avisos_probar', { e: s.endpoint }).catch(() => {}); } else if (p !== 'denied') toast('Falta que aceptes el permiso'); } catch (x) { toast(x.known ? x.message : navigator.onLine === false ? 'Sin conexión. Intenta de nuevo.' : 'No se pudieron activar en este equipo. Intenta de nuevo.'); } if (cur === me) drawAv(); },
  avtest: async (e, b) => { b.disabled = true; const ok = await amTry(async () => { const s = await avJoin(avPref()); return amRpc('avisos_probar', { e: s.endpoint }); }); if (ok) toast('Enviado. Llega en unos segundos'); setTimeout(() => { b.disabled = false; }, 5000); },
  avoff: async (e, b) => { b.disabled = true; const me = cur, ok = await amTry(async () => { await avLeave(); return true; }); if (ok) toast('Avisos desactivados en este equipo'); if (cur === me) drawAv(); },
};
