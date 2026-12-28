// Cache only static assets. Tokens, API responses and user exports never enter Cache Storage.
const cacheName = "naswatch-shell-da53de2d4a333667";
const files = [
  "/",
  "/ui.css",
  "/ui.js",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
];
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(files))),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("naswatch-shell-") && k !== cacheName)
            .map((k) => caches.delete(k)),
        ),
      ),
  ),
);
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (
    e.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.search ||
    !files.includes(url.pathname) ||
    e.request.headers.has("authorization")
  )
    return;
  e.respondWith(
    caches
      .open(cacheName)
      .then(
        async (cache) => (await cache.match(e.request)) || fetch(e.request),
      ),
  );
});
