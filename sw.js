/* JrBQ web service worker. OWNER: SuiteIntellect.
 * scripts/postbuild.mjs stamps 98a3e36e68 with a content hash and writes
 * precache.json ({build, files}: the app shell, study pages excluded).
 * App shell and navigations: network first, cache fallback (a new deploy shows at once).
 * Hashed assets, icons, fonts, data: cache first. Study pages: cache first in a
 * separate cache that survives deploys (shared with "Save all pages for offline"). */
// Bump CACHE_EPOCH (digits) when the caching rules change; postbuild adds the content hash.
const CACHE_EPOCH = "2";
const VERSION = `${CACHE_EPOCH}-98a3e36e68`;
const OWN_PREFIX = "jrbq-"; // every cache this app creates starts with jrbq-
const SHELL = `jrbq-shell-${VERSION}`;
const STUDY = "jrbq-study-v1"; // keep in sync with src/ui/pwa.ts cacheFiles()

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    let files = ["./", "./manifest.webmanifest"];
    try {
      const r = await fetch("./precache.json", { cache: "no-store" });
      if (r.ok) { const j = await r.json(); if (Array.isArray(j.files)) files = j.files.map((f) => (f.startsWith("./") ? f : "./" + f)); }
    } catch { /* dev server: no precache.json */ }
    await Promise.all(files.map((u) => cache.add(new Request(u, { cache: "reload" })).catch(() => undefined)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Only this app's own old caches. sreekonabot.github.io also hosts the Quiz Platform web app
    // (qpweb-*), whose offline caches must survive.
    await Promise.all(keys.filter((k) => k.startsWith(OWN_PREFIX) && k !== SHELL && k !== STUDY).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function networkFirst(req, fallbackUrl) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req, { ignoreSearch: true }))
      || (fallbackUrl && (await cache.match(fallbackUrl)))
      || Response.error();
  }
}

async function cacheFirst(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // relays, STUN/TURN go straight to the network
  if (req.mode === "navigate") { event.respondWith(networkFirst(req, "./")); return; }
  if (/\/study\/[^/]+\.webp$/.test(url.pathname)) { event.respondWith(cacheFirst(req, STUDY)); return; }
  if (/(\.webmanifest|\/study\/manifest\.json|\/precache\.json)$/.test(url.pathname)) { event.respondWith(networkFirst(req)); return; }
  if (/\/(assets|icons|fonts|data)\//.test(url.pathname)) { event.respondWith(cacheFirst(req, SHELL)); return; }
});
