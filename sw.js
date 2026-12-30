// Le réseau d'abord : une mise à jour du dépôt est prise tout de suite.
// Le cache prend le relais quand il n'y a pas de réseau.
const CACHE = 'raccord-2';
const FICHIERS = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'firebase-config.js',
  'js/app.js', 'js/base.js', 'js/ecran.js', 'js/etat.js', 'js/geometrie.js', 'js/lecteur-qr.js', 'js/mur.js', 'js/outils.js', 'js/plan.js', 'js/regie.js', 'js/scanner.js', 'js/scenes.js',
  'lib/bricolage.woff2', 'lib/firebase-app.js', 'lib/firebase-auth.js', 'lib/firebase-database.js', 'lib/qrcode.js', 'lib/zxing-lecteur.js', 'lib/zxing_reader.wasm',
  'icons/icone-180.png', 'icons/icone-192.png', 'icons/icone-512.png'];

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('raccord-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range') || u.pathname.includes('/medias/')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const r = await fetch(e.request, { cache: 'no-cache' });
      if (r.ok) cache.put(e.request, r.clone());
      return r;
    } catch (err) {
      const c = await cache.match(e.request, { ignoreSearch: true });
      if (c) return c; throw err;
    }
  })());
});
