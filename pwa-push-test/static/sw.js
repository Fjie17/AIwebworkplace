const BASE = "/pwa-test";
const CACHE_NAME = "daily-push-test-v2";
const SHELL = [`${BASE}/`, `${BASE}/static/index.html`, `${BASE}/static/styles.css`, `${BASE}/static/app.js`, `${BASE}/static/icon-192.png`];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(Promise.all([
    self.clients.claim(),
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
  ]));
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
  if (new URL(event.request.url).pathname.startsWith(`${BASE}/api/`)) return;
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() => caches.match(`${BASE}/`)));
  } else {
    event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
  }
});

self.addEventListener("push", (event) => {
  let message = {};
  try { message = event.data ? event.data.json() : {}; } catch (_) { /* use fallback */ }
  event.waitUntil(self.registration.showNotification(message.title || "晚报测试", {
    body: message.body || "你收到一条测试消息。",
    icon: `${BASE}/static/icon-192.png`,
    badge: `${BASE}/static/icon-192.png`,
    tag: "daily-push-test",
    data: { url: message.url || `${BASE}/post/demo` },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || `${BASE}/post/demo`, self.location.origin);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(`${BASE}/`)) return;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
    for (const windowClient of windows) {
      if (new URL(windowClient.url).pathname.startsWith(`${BASE}/`) && "navigate" in windowClient) {
        await windowClient.navigate(url.href);
        return windowClient.focus();
      }
    }
    return self.clients.openWindow(url.href);
  }));
});
