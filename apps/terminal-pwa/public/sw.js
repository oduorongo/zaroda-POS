// ZARODA POS Terminal - service worker.
//
// Deliberately simple: this only caches the app shell (the Next.js static
// assets) so the terminal's UI itself loads with no connectivity. It never
// caches API responses - those go through IndexedDB (lib/db.ts) and the
// sync engine (lib/sync.ts) instead, which is a correctness-aware cache
// (idempotent, ledger-based) rather than a browser HTTP cache that has no
// idea a sale must never be silently duplicated or served stale.

const CACHE_NAME = "zaroda-pos-shell-v2";
const APP_SHELL = ["/", "/setup", "/login", "/pos", "/manifest.json"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {
      // A route failing to precache (e.g. first deploy, no server reachable
      // yet) shouldn't block install - the fetch handler below still falls
      // back to network for anything not yet cached.
    }),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Never touch API calls - see file header. Let them hit the network (or
  // fail) exactly as the app's own fetch() calls expect.
  if (event.request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }

  // Build files (/_next/static) never change once deployed, so the saved copy is fine. Pages and their data are fetched
  // fresh whenever the till is online, so a new version shows at once; the saved copy is only for when it is offline.
  const immutable = url.pathname.startsWith("/_next/static/") || /\.(png|svg|ico|woff2?)$/.test(url.pathname);
  const save = (response) => {
    if (response.ok) {
      const clone = response.clone();
      caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
    }
    return response;
  };

  event.respondWith(
    immutable
      ? caches.match(event.request).then((cached) => cached ?? fetch(event.request).then(save))
      : fetch(event.request)
          .then(save)
          .catch(() => caches.match(event.request).then((cached) => cached ?? caches.match(url.pathname)).then((cached) => cached ?? Response.error())),
  );
});
