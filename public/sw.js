// GeoNerds service worker — offline support for flaky mobile networks.
const CACHE = "geonerds-v3";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Never cache API responses (scores, auth).
  if (url.pathname.startsWith("/api/")) return;

  // Network-first for page navigations, falling back to cache / home shell.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match("/")))
    );
    return;
  }

  // Everything else that is not a static asset (above all Next's page data) must
  // come from the network: a cached copy would point at files of an older release.
  if (!/^\/(_next\/static|covers|flags|flags-true|flags1x1|geo|golf|balloon|images|media)\//.test(url.pathname) && !/\.(svg|png|ico|webp|woff2)$/.test(url.pathname)) return;

  // Build files carry a content hash and never change: serve them straight from cache.
  const immutable = url.pathname.startsWith("/_next/static/");

  // Stale-while-revalidate for the other assets (flags, geo data, images).
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached && immutable) return cached;
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
