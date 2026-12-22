// BRH Indonesia Service Worker — Offline Saved Reading, Immutable Media Cache & Breaking Web Push
const PAGE_CACHE = "brhid-reader-v3";
const MEDIA_CACHE = "brhid-media-v1";
const MAX_MEDIA_ENTRIES = 150;
const ACTIVE_CACHES = new Set([PAGE_CACHE, MEDIA_CACHE]);

self.addEventListener("install", () => {
  // Do NOT eagerly fetch multiple SSR routes on first visit; cache opportunistically.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => !ACTIVE_CACHES.has(k)).map((k) => caches.delete(k))),
    ),
  );
  self.clients.claim();
});

async function putMediaWithCap(cache, req, res) {
  await cache.put(req, res);
  const keys = await cache.keys();
  if (keys.length > MAX_MEDIA_ENTRIES) {
    const excess = keys.length - MAX_MEDIA_ENTRIES;
    await Promise.all(keys.slice(0, excess).map((k) => cache.delete(k)));
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/redaksi")) return;

  // Cache-First for immutable media & static brand/news assets (eliminates repeat edge/function traffic)
  const isImmutableMedia =
    url.pathname.startsWith("/api/media/uploads/") ||
    url.pathname.startsWith("/images/") ||
    url.pathname.startsWith("/brand/");

  if (isImmutableMedia) {
    // Allow explicit retry requests to bypass any stale/failed cache state
    if (url.searchParams.has("_retry")) {
      return;
    }
    event.respondWith(
      caches.open(MEDIA_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((res) => {
            if (res.ok && res.status === 200) {
              void putMediaWithCap(cache, req, res.clone()).catch(() => {});
            }
            return res;
          });
        }),
      ),
    );
    return;
  }

  if (url.pathname.startsWith("/api/")) return;

  // Network-first for full document navigations with cache fallback for offline reading
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && (url.pathname.startsWith("/berita/") || url.pathname === "/" || url.pathname === "/tersimpan")) {
            const clone = res.clone();
            caches.open(PAGE_CACHE).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match("/tersimpan"))),
    );
  }
});

self.addEventListener("push", (event) => {
  let payload = { title: "BRH Indonesia — Kilas", body: "Berita terbaru baru saja terbit.", url: "/" };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {}
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icon.png",
      badge: "/icon.png",
      data: { url: payload.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/";
  event.waitUntil(self.clients.openWindow(targetUrl));
});
