const CACHE = "outfynd-public-v1";
const SHELL = ["/offline.html", "/brand/icon.svg", "/brand/wordmark.svg", "/brand/dm-sans-regular.ttf", "/brand/dm-sans-bold.ttf"];
self.addEventListener("install", event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/_next/")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("/offline.html")));
    return;
  }
  if (!url.pathname.startsWith("/images/") && !url.pathname.startsWith("/brand/")) return;
  event.respondWith(caches.match(request).then(hit => hit || fetch(request).then(async response => {
    if (response.ok) { const cache = await caches.open(CACHE); await cache.put(request, response.clone()); const keys = await cache.keys(); if(keys.length > 90) for(const key of keys.filter(key=>!SHELL.some(path=>new URL(key.url).pathname===path)).slice(0,keys.length-90)) await cache.delete(key); }
    return response;
  })));
});
