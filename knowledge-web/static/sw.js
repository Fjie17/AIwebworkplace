const BASE = "/knowledge";
const CACHE = "knowledge-web-shell-v1";
const SHELL = [
  `${BASE}/`, `${BASE}/static/styles.css`, `${BASE}/static/app.js`,
  `${BASE}/static/components/dom.js`, `${BASE}/static/components/shell.js`,
  `${BASE}/static/components/cards.js`, `${BASE}/static/components/perspectives.js`,
  `${BASE}/static/components/audio-player.js`, `${BASE}/static/icon-192.png`,
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(Promise.all([
    self.clients.claim(),
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))),
  ]));
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(`${BASE}/`)) return;
  // Content is always fetched fresh. Do not silently show an old report as today's report.
  if (url.pathname.startsWith(`${BASE}/api/`)) return;
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() => caches.match(`${BASE}/`)));
    return;
  }
  event.respondWith(fetch(event.request).then((response) => {
    if (response.ok && url.pathname.startsWith(`${BASE}/static/`)) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(event.request, copy));
    }
    return response;
  }).catch(() => caches.match(event.request)));
});
