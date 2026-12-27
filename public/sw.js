/*
 * JuraCD's offline helper (a "service worker"), as JuraCAD's:
 *  - the page itself is fetched fresh when online, and the saved copy is used offline;
 *  - the app's other files have a unique name per version, so the saved copy is used straight away.
 * Album covers and the library aren't kept here (they're in the browser's database).
 */
const CACHE = "juracd-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(["./", "./manifest.webmanifest", "./favicon.svg", "./icon-192.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      // Kevin's other apps share this address, so only ever tidy up JuraCD's own copies.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("juracd-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put("./", copy));
          }
          return res;
        })
        .catch(() => caches.open(CACHE).then((c) => c.match("./")).then((r) => r || Response.error())),
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE).then((c) =>
      c.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) c.put(req, res.clone());
            return res;
          }),
      ),
    ),
  );
});
