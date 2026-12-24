// Guarda la app y las imágenes vistas para abrir sin conexión.
const V = 'app-42', IMG = 'img-1', SHELL = ['./', 'style.css', 'app.js', 'buscador.js', 'tresd.js', 'portada.js', 'carpetas.js', 'compartir.js', 'cambio.js', 'precios.js', 'sobres.js', 'tcglive.js', 'analisis.js', 'metas.js', 'manos.js', 'plan.js', 'ficha.js', 'mazoarte.js', 'guardar.js', 'mejorar.js', 'entrenar.js', 'logros.js', 'botones.js', 'leerqr.js', 'etiquetas.js', 'pdf.js', 'versiones.js', 'diatorneo.js', 'voz.js', 'dex.js', 'inventario.js', 'anual.js', 'escaner.js', 'varias.js', 'qrcode.js', 'icon.svg', 'icon.png', 'manifest.json', 'catalog.json', 'liga.json', 'staff.json', 'logos.json', 'precios.json', 'etapas.json', 'pre.json', 'meta.json', 'listas.json', 'calendario.json'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(SHELL))); });
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.host === 'assets.tcgdex.net') e.respondWith(caches.open(IMG).then(async c => {
    const hit = await c.match(e.request.url); if (hit) return hit;
    const r = await fetch(e.request.url, { mode: 'cors' }).catch(() => fetch(e.request)); if (r.ok) c.put(e.request.url, r.clone()); return r;
  }));
  else if (u.origin === location.origin) e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(V).then(c => c.put(u.pathname, k)); } return r; }).catch(() => caches.match(u.pathname)));
});
