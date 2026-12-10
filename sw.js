/* GestionImmo — fonctionnement hors ligne : l'application est mise en cache, OneDrive reste en ligne. */
const CACHE = 'gestionimmo-v14';
const FICHIERS = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'logique.js', 'donnees.js', 'onedrive.js', 'noyau.js',
  'ecrans-biens.js', 'ecrans-locations.js', 'ecrans-contrat.js', 'ecrans-caution.js', 'complements.js', 'signatures.js', 'dossier.js', 'reglages.js', 'bricolage-600.woff2', 'bricolage-700.woff2',
  'icone-192.png', 'icone-512.png', 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'];
// cache: 'reload' : télécharge les fichiers à neuf, sans reprendre une copie gardée par le navigateur
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Microsoft (connexion, OneDrive) : toujours en direct
  if (!(u.origin === location.origin || u.hostname === 'cdnjs.cloudflare.com')) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: e.request.mode === 'navigate' }).then(enCache => {
    const reseau = fetch(e.request).then(r => {
      if (r.ok) { const copie = r.clone(); caches.open(CACHE).then(c => c.put(e.request.mode === 'navigate' ? './' : e.request, copie)); }
      return r;
    }).catch(() => enCache);
    return enCache || reseau;
  }));
});
