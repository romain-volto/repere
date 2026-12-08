// Service worker : l'appli s'ouvre instantanément et s'affiche sans réseau. Ses propres fichiers sont gardés
// dans l'appareil sous une version calculée d'après leur contenu (scripts/construire.mjs).
// Les autres origines (tuiles de carte, Supabase, recherche d'adresse) ne passent jamais par ici.
const CACHE = 'repere-RMAfgJ9yY8He';
const FICHIERS = ['./', './style.css', './manifest.webmanifest',
  './js/garde.js', './js/app.js', './js/base.js', './js/config.js', './js/geo.js', './js/niveaux.js', './js/missions.js', './js/style-carte.js', './js/carte.js',
  './js/depot.js', './js/depot-demo.js', './js/depot-supabase.js', './js/hors-ligne.js', './js/vues/accueil.js', './js/vues/fiche.js', './js/vues/reussite.js', './js/vues/creation.js', './js/recherche.js', './js/photo.js', './js/vues/preuve.js', './js/vues/journal.js', './js/vues/profil.js',
  './vendor/maplibre-gl.js', './vendor/maplibre-gl-worker.js', './vendor/maplibre-gl.css', './vendor/supabase.js',
  './icones/icone-180.png', './icones/icone-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('repere-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const page = e.request.mode === 'navigate';
    const local = await cache.match(page ? './' : e.request, { ignoreSearch: true });
    if (local) return local;
    try {
      const r = await fetch(e.request);
      if (r.ok && r.type === 'basic') cache.put(e.request, r.clone());
      return r;
    } catch {
      return (page && await cache.match('./')) || Response.error();
    }
  })());
});
