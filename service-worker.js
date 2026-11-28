const CACHE = "gestor-banca-v2.0.0";
const ARQUIVOS = ["./", "./index.html", "./style.css", "./calc.js", "./app.js", "./manifest.json", "./icon-192.png",
  "./vendor/react.production.min.js", "./vendor/react-dom.production.min.js"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS))); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("message", (e) => { if (e.data === "skipWaiting") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.url.includes("awesomeapi.com.br") || r.method !== "GET") return;
  e.respondWith(fetch(r).then((res) => { const cl = res.clone(); caches.open(CACHE).then((c) => c.put(r, cl)).catch(() => {}); return res; }).catch(() => caches.match(r)));
});
