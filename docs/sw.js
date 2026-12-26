// Guarda la app y las imágenes vistas para abrir sin conexión.
const V = 'app-61', IMG = 'img-1', SHELL = ['./', 'style.css', 'pro.css', 'app.js', 'buscador.js', 'tresd.js', 'portada.js', 'orden.js', 'carpetas.js', 'compartir.js', 'cambio.js', 'precios.js', 'sobres.js', 'tcglive.js', 'analisis.js', 'metas.js', 'manos.js', 'plan.js', 'ficha.js', 'mazoarte.js', 'guardar.js', 'mejorar.js', 'entrenar.js', 'logros.js', 'botones.js', 'leerqr.js', 'etiquetas.js', 'pdf.js', 'versiones.js', 'diatorneo.js', 'voz.js', 'dex.js', 'inventario.js', 'inicio.js', 'raros.js', 'presupuesto.js', 'antes.js', 'ligas.js', 'competir.js', 'reprecio.js', 'vivo.js', 'gestos.js', 'vitrina.js', 'favorito.js', 'practica.js', 'temas.js', 'graduadas.js', 'amigos.js', 'rotacion.js', 'llevar.js', 'juntos.js', 'parati.js', 'anual.js', 'nube.js', 'conectados.js', 'ligamigos.js', 'avisos.js', 'pro.js', 'escaner.js', 'varias.js', 'qrcode.js', 'icon.svg', 'icon.png', 'manifest.json', 'catalog.json', 'liga.json', 'staff.json', 'logos.json', 'precios.json', 'etapas.json', 'pre.json', 'meta.json', 'listas.json', 'calendario.json', 'ligas.json', 'rotacion.json', 'mapa.json', 'imagenes.json'];
const VN = +V.slice(4), code = f => /\.(js|css)$/.test(f), BASE = new URL('./', location.href).pathname; // los archivos de la app llevan la versión: nunca cambian con el mismo número
/* sumas.json trae la huella de cada archivo (ver sumas.mjs). Lo que ya está guardado con la misma huella no se vuelve a bajar. */
let sm = null, smAt = 0;
const sums = (ms = 15e3) => { if (!sm || Date.now() - smAt > ms) { smAt = Date.now(); const p = sm = fetch('sumas.json?t=' + smAt, { cache: 'no-store', signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null).then(x => { if (!x?.f && sm === p) smAt = Date.now() - 10e3; return x?.f ? x : null; }); } return sm; };
const hash = async r => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer()))].slice(0, 5).map(b => b.toString(16).padStart(2, '0')).join('');
const appCaches = async () => Promise.all((await caches.keys()).filter(k => k.startsWith('app-')).map(k => caches.open(k)));
async function kept(f, v) { // copia guardada idéntica a la publicada; v: versión de la app que la pide, solo para código
  let s = await sums(); if (v && s && s.v !== v) s = await sums(2e3); const want = s?.f[f]; if (!want || v && s.v !== v) return null;
  for (const c of await appCaches()) for (const r of await c.matchAll(BASE + f, { ignoreSearch: true })) if (await hash(r) === want) return r;
  return null;
}
async function install() {
  const c = await caches.open(V), shell = new Set(SHELL);
  await Promise.all(SHELL.map(async f => {
    const url = code(f) ? `${f}?v=${VN}` : f; if (code(f) && await c.match(url)) return;
    const r = f !== './' && await kept(f, code(f) ? VN : 0) || await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(f + ' ' + r.status); await c.put(url, r);
  }));
  const s = await sums(); if (s) for (const o of await appCaches()) for (const q of await o.keys()) { // logos y datos que se bajan al usarlos: pasan a la versión nueva si siguen iguales
    const f = new URL(q.url).pathname.slice(BASE.length); if (!s.f[f] || shell.has(f) || code(f) || await c.match(f)) continue; const r = await o.match(q); if (r && await hash(r) === s.f[f]) await c.put(f, r);
  }
}
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(install()); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('app-') && k !== V).map(k => caches.delete(k)))).then(() => clients.claim())));
const stored = async u => await caches.match(u.href) || caches.match(u.pathname, { ignoreSearch: true });
async function getCode(u, n) { // directo de la memoria; si la página ya es de una versión más nueva, baja solo lo distinto
  const name = 'app-' + n, hit = await caches.match(u.href, { cacheName: name }); if (hit) return hit;
  try { const r = await kept(u.pathname.slice(BASE.length), n) || await fetch(u.href, { cache: 'no-cache' }); if (r.ok && n >= VN) await (await caches.open(name)).put(u.href, r.clone()); return r; }
  catch (e) { const o = await stored(u); if (o) return o; throw e; }
}
async function getFile(u) { // datos: lo guardado si sigue igual; si no, internet; sin conexión, lo que haya
  const pic = /\.(webp|png|svg|jpe?g)$/.test(u.pathname) && await stored(u); if (pic) return pic;
  const same = await kept(decodeURIComponent(u.pathname.slice(BASE.length))); if (same) return same;
  try { const r = await fetch(u.href, { cache: 'no-cache' }); if (r.ok) await (await caches.open(V)).put(u.pathname, r.clone()); return r; }
  catch (e) { const o = await stored(u); if (o) return o; throw e; }
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), n = +(u.search.match(/^\?v=(\d+)$/)?.[1] || 0);
  if (e.request.method !== 'GET') return;
  if (u.host === 'assets.tcgdex.net') e.respondWith(caches.open(IMG).then(async c => {
    const hit = await c.match(e.request.url); if (hit) return hit;
    const r = await fetch(e.request.url, { mode: 'cors' }).catch(() => fetch(e.request)); if (r.ok) c.put(e.request.url, r.clone()); return r;
  }));
  else if (u.origin !== location.origin || !u.pathname.startsWith(BASE)) return;
  else if (e.request.mode === 'navigate') {
    const net = fetch(e.request.url, { cache: 'no-cache' }).then(async r => { if (r.ok) { const k = r.clone(); (await caches.open(V)).put(u.pathname, k); } return r; }), old = () => caches.match(u.pathname, { ignoreSearch: true });
    e.respondWith(Promise.race([net, new Promise(r => setTimeout(r, 1500)).then(async () => await old() || net)]).catch(old)); // con mala señal abre lo guardado
  }
  else if (u.pathname === BASE + 'sw.js' || u.pathname === BASE + 'sumas.json') return;
  else e.respondWith(code(u.pathname) && n ? getCode(u, n) : getFile(u));
});
/* Avisos: llegan cifrados desde el servidor { t, b, u: a dónde lleva, g: grupo } */
self.addEventListener('push', e => { let d = {}; try { d = e.data.json(); } catch {} const s = (x, n) => typeof x === 'string' ? x.slice(0, n) : '';
  e.waitUntil(self.registration.showNotification(s(d.t, 100) || 'Mis cartas', { body: s(d.b, 200) || 'Tienes algo nuevo.', icon: 'icon.png', tag: s(d.g, 80) || undefined, renotify: !!s(d.g, 80), lang: 'es', data: { u: s(d.u, 160) } })); });
self.addEventListener('notificationclick', e => { e.notification.close(); const u = e.notification.data?.u || '';
  e.waitUntil((async () => { const c = (await clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => new URL(c.url).pathname === BASE); if (c) try { await c.focus(); c.postMessage({ av: u }); return; } catch {} await clients.openWindow(BASE + (u ? '#n=' + encodeURIComponent(u) : '')); })()); });
