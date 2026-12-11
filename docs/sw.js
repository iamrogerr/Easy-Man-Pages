const CACHE_NAME = "man-tldr-v3";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./data/index.json",
  "./data/stats.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigation requests fall back to cached index.html
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match("./index.html"))
    );
    return;
  }

  // Network-first for app shell (HTML/CSS/JS) so updates arrive immediately,
  // cache-first for static data chunks and icons.
  const isAppShell =
    url.pathname.endsWith("/") ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".webmanifest");

  if (isAppShell) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});

async function cacheAllChunks(client, shardCount = 64) {
  const cache = await caches.open(CACHE_NAME);
  const shards = Array.from({ length: shardCount }, (_, i) =>
    `./data/chunks/${i.toString(16).padStart(2, "0")}.json`
  );

  let done = 0;
  const batchSize = 6;
  for (let i = 0; i < shards.length; i += batchSize) {
    const batch = shards.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (url) => {
        const existing = await cache.match(url);
        if (!existing) {
          const res = await fetch(url);
          if (res.ok) await cache.put(url, res);
        }
        done += 1;
      })
    );
    client?.postMessage({ type: "OFFLINE_PROGRESS", done, total: shards.length });
  }
  client?.postMessage({ type: "OFFLINE_READY", total: shards.length });
}

self.addEventListener("message", (event) => {
  if (event.data?.type === "CACHE_ALL_CHUNKS") {
    const shardCount = Number(event.data.shards) || 64;
    event.waitUntil(cacheAllChunks(event.source, shardCount));
  }
});
