const CACHE = "expense-manager-app-v2";

async function cacheShell() {
  const cache = await caches.open(CACHE);
  const responses = await Promise.all(["/", "/add"].map((path) => fetch(path, { cache: "no-store" })));
  await Promise.all(responses.map((response, index) => cache.put(["/", "/add"][index], response.clone())));
  const response = responses[0];
  const html = await response.text();
  const assets = [...new Set([...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map((match) => match[1])
    .filter((path) => path.startsWith("/_next/static/")))];
  await Promise.allSettled(assets.map(async (path) => {
    const asset = await fetch(path);
    if (asset.ok) await cache.put(path, asset);
  }));
}

self.addEventListener("install", (event) => {
  event.waitUntil(cacheShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("expense-manager-app-") && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(async (response) => {
      if (response.ok) (await caches.open(CACHE)).put(url.pathname, response.clone());
      return response;
    }).catch(async () => (await caches.match(url.pathname)) ?? (await caches.match("/")) ?? Response.error()));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(request).then((cached) => cached ?? fetch(request).then(async (response) => {
      if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
      return response;
    })));
  }
});
