/* Service Worker – F1 Telemetrie
   - App (HTML, Icons, Chart.js): Netz zuerst, damit Updates sofort ankommen; offline aus dem Speicher.
   - API-Daten (OpenF1, Jolpica): Netz zuerst, offline der zuletzt geladene Stand.
   - Große Telemetrie-Abfragen (car_data, location) werden nicht gespeichert. */
const VERSION = 'v1';
const APP_CACHE = `f1-app-${VERSION}`;
const DATA_CACHE = `f1-data-${VERSION}`;
const MAX_DATA_ENTRIES = 150;

const APP_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP_CACHE).then(c => Promise.allSettled(APP_FILES.map(u => c.add(u)))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== APP_CACHE && k !== DATA_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trim(cache){
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_DATA_ENTRIES; i++) await cache.delete(keys[i]);
}

async function networkFirst(req, cacheName, store){
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (store && (res.ok || res.type === 'opaque')) {
      cache.put(req, res.clone()).then(() => cacheName === DATA_CACHE && trim(cache));
    }
    return res;
  } catch (err) {
    const hit = await cache.match(req, {ignoreVary: true});
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.hostname === 'api.openf1.org' || url.hostname === 'api.jolpi.ca') {
    const heavy = /\/(car_data|location)\b/.test(url.pathname);
    e.respondWith(networkFirst(req, DATA_CACHE, !heavy));
    return;
  }
  if (url.origin === self.location.origin || url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(networkFirst(req, APP_CACHE, true));
  }
});
