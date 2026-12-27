"use strict";
const CACHE = "palimpsest-8e-v3-jess";
const SCOPE = self.registration.scope;
const ASSETS = ["./", "./index.html", "./style.css?v=8e", "./sonic-matter.js?v=8d", "./app.js?v=8d", "./pwa.js", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png"].map(p => new URL(p,SCOPE).href);
const allowed = new Set(ASSETS);
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k=>k.startsWith("palimpsest-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  if (!request.url.startsWith(SCOPE)) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(new URL("./",SCOPE).href)));
  } else if (allowed.has(request.url)) {
    event.respondWith(caches.match(request).then(response => response || fetch(request)));
  }
});
