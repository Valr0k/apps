/* Modo sin conexión de Indumentaria: guarda la página y sus scripts para que abra sin internet.
 * Siempre intenta primero la red (así se ve la última versión) y, si no hay, usa lo guardado.
 * No toca los pedidos al servidor (POST a Apps Script): esos los maneja la página con su cola.
 */
const CACHE = "vestuario-v2";
const BASE = ["./", "index.html", "catalogo.html", "../escaner.js", "../importar.js", "../tiendanube.js", "../arca-cliente.js", "../drive-cliente.js"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname.endsWith("script.google.com") || url.hostname.endsWith("googleusercontent.com") || url.hostname.endsWith("googleapis.com") || url.hostname === "accounts.google.com") return;
  e.respondWith(
    fetch(req).then(res => {
      if (res && (res.ok || res.type === "opaque")) { const copia = res.clone(); caches.open(CACHE).then(c => c.put(req, copia)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: req.mode === "navigate" }).then(r => r || (req.mode === "navigate" ? caches.match("index.html") : Response.error())))
  );
});
