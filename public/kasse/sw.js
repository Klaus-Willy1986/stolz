// Offline-Cache für die st.o.lz Kasse. Bei Änderungen an einer der Dateien VERSION erhöhen.
const VERSION = 'stolz-kasse-v5';
const FILES = ['./', './index.html', './app.css', './core.js', './cloud.js', './views.js', './sheets.js', './actions.js', './app.js',
  './lib/qrcode.js', './lib/jsQR.js', './manifest.webmanifest', './icon.svg',
  './fotos/lieblingsplatz.jpg', './fotos/lichterkrippe.jpg', './fotos/eichelkoerbchen.jpg', './fotos/kuerbis.jpg', './fotos/haekeltablett.jpg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Supabase-Anfragen nie aus dem Cache bedienen. Eigene Dateien: Cache zuerst, im Hintergrund aktualisieren.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(hit => {
    const net = fetch(e.request).then(r => { if (r.ok) caches.open(VERSION).then(c => c.put(e.request, r.clone())); return r; }).catch(() => hit);
    return hit || net;
  }));
});
