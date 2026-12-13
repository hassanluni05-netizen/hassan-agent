// Offline support. App files: network first. Pinned CDN libraries: cache first.
const CACHE = 'hassan-v2';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'agents.js', 'lib.js', 'store.js', 'llm.js', 'llm-worker.js', 'cpu.js', 'research.js', 'files.js', 'orb.js', 'sandbox.html', 'manifest.json', 'icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('hassan-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET') return;
  const own = url.origin === location.origin, cdn = url.hostname === 'cdn.jsdelivr.net';
  if (!own && !cdn) return;
  const net = () => fetch(request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(request, copy)); } return r; });
  e.respondWith(cdn ? caches.match(request).then(hit => hit || net()) : net().catch(() => caches.match(request, { ignoreSearch: true })));
});
