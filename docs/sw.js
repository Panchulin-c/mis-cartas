// Guarda la app y las imágenes vistas para abrir sin conexión.
const V = 'app-52', IMG = 'img-1', SHELL = ['./', 'style.css', 'app.js', 'buscador.js', 'tresd.js', 'portada.js', 'orden.js', 'carpetas.js', 'compartir.js', 'cambio.js', 'precios.js', 'sobres.js', 'tcglive.js', 'analisis.js', 'metas.js', 'manos.js', 'plan.js', 'ficha.js', 'mazoarte.js', 'guardar.js', 'mejorar.js', 'entrenar.js', 'logros.js', 'botones.js', 'leerqr.js', 'etiquetas.js', 'pdf.js', 'versiones.js', 'diatorneo.js', 'voz.js', 'dex.js', 'inventario.js', 'inicio.js', 'raros.js', 'presupuesto.js', 'antes.js', 'ligas.js', 'competir.js', 'reprecio.js', 'vivo.js', 'gestos.js', 'vitrina.js', 'favorito.js', 'practica.js', 'temas.js', 'graduadas.js', 'amigos.js', 'rotacion.js', 'llevar.js', 'juntos.js', 'anual.js', 'escaner.js', 'varias.js', 'qrcode.js', 'icon.svg', 'icon.png', 'manifest.json', 'catalog.json', 'liga.json', 'staff.json', 'logos.json', 'precios.json', 'etapas.json', 'pre.json', 'meta.json', 'listas.json', 'calendario.json', 'ligas.json', 'rotacion.json', 'mapa.json', 'imagenes.json'];
const Q = '?v=' + V.slice(4), code = f => /\.(js|css)$/.test(f); // los archivos de la app llevan la versión: nunca cambian con el mismo número
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(f => new Request(code(f) ? f + Q : f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('app-') && k !== V).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.host === 'assets.tcgdex.net') e.respondWith(caches.open(IMG).then(async c => {
    const hit = await c.match(e.request.url); if (hit) return hit;
    const r = await fetch(e.request.url, { mode: 'cors' }).catch(() => fetch(e.request)); if (r.ok) c.put(e.request.url, r.clone()); return r;
  }));
  else if (u.origin === location.origin && code(u.pathname) && u.search === Q) e.respondWith(caches.open(V).then(async c => { // directo de la memoria, sin esperar a internet
    const hit = await c.match(e.request.url); if (hit) return hit; const r = await fetch(e.request); if (r.ok) c.put(e.request.url, r.clone()); return r;
  }));
  else if (u.origin === location.origin) {
    const net = (e.request.mode === 'navigate' ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request, { cache: 'no-cache' })).then(async r => { if (r.ok) { const k = r.clone(); (await caches.open(V)).put(u.pathname, k); } return r; }), old = () => caches.match(u.pathname, { ignoreSearch: true });
    e.respondWith(e.request.mode === 'navigate' ? Promise.race([net, new Promise(r => setTimeout(r, 1500)).then(async () => await old() || net)]).catch(old) : net.catch(old)); // con mala señal abre lo guardado
  }
});
