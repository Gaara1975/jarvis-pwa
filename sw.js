const CACHE = 'jarvis-lux-20261224';
const ASSETS = [
  "./",
  "./index.html",
  "./app.css?v=20261224lux",
  "./app.js?v=20261224lux",
  "./manifest.json",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./fonts/CormorantGaramond-Regular.otf",
  "./fonts/CormorantGaramond-Medium.otf",
  "./fonts/CormorantGaramond-Italic.otf",
  "./fonts/Inter-Regular.otf",
  "./fonts/Inter-Medium.otf"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone();
      if (res.ok && new URL(req.url).origin === self.location.origin) {
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match("./index.html")))
  );
});
