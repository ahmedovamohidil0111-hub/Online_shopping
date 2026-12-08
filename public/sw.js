/* SHOPIFY — service worker (ilova sifatida o'rnatish va internet uzilganda sahifani ochish uchun).
   - HTML, CSS, JS: avval tarmoqdan (yangilanishlar darhol ko'rinadi), tarmoq bo'lmasa — keshdan.
   - Rasmlar: avval keshdan (tez ochiladi), bo'lmasa — tarmoqdan olib keshga yoziladi.
   - /api/... so'rovlari keshlanmaydi (narx, ombor, buyurtmalar doim yangi bo'lishi kerak). */
const VERSION = 'shopify-v1';
const SHELL = ['/', '/index.html', '/style.css', '/app.js', '/search.js', '/favicon.svg', '/manifest.webmanifest'];
const IMAGE_CACHE = `${VERSION}-images`;
const MAX_IMAGES = 120;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request) {
  const cache = await caches.open(VERSION);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === 'navigate') return (await cache.match('/index.html')) || Response.error();
    throw error;
  }
}

async function trimCache(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_IMAGES; i += 1) await cache.delete(keys[i]);
}

async function cacheFirst(request) {
  const cache = await caches.open(IMAGE_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    cache.put(request, response.clone()).then(() => trimCache(cache));
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.destination === 'image' || /\.(jpe?g|png|webp|gif|svg)$/i.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }
  event.respondWith(networkFirst(request));
});
