// Offline-Speicher für den MIDI-Player
const V = "midi-v14";
const SF = "buehne-sf";
const CORE = ["./", "index.html", "app.js", "spessasynth_processor.min.js", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png",
  "fonts/atkinson-hyperlegible-latin-400-normal.woff2", "fonts/atkinson-hyperlegible-latin-700-normal.woff2",
  "fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2", "fonts/barlow-semi-condensed-latin-300-normal.woff2", "fonts/barlow-semi-condensed-latin-400-normal.woff2", "fonts/barlow-semi-condensed-latin-500-normal.woff2",
  "fonts/barlow-semi-condensed-latin-600-normal.woff2", "fonts/barlow-semi-condensed-latin-700-normal.woff2"];

// Safari mag keine umgeleiteten Antworten aus dem Speicher: sauber neu verpacken
async function clean(r) {
  if (!r || !r.redirected) return r;
  const body = await r.blob();
  return new Response(body, { status: r.status, statusText: r.statusText, headers: r.headers });
}
async function fill(c) {
  for (const url of CORE) {
    const r = await fetch(url, { cache: "reload" });
    if (!r.ok) throw new Error(url + " " + r.status);
    await c.put(url, await clean(r));
  }
}
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then(fill).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== SF).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Im Hintergrund aktualisieren – beim nächsten Öffnen ist die neue Version da
function refresh(req, key) {
  return fetch(req, { cache: "no-cache" }).then(async r => { if (r.ok) { const c = await caches.open(V); await c.put(key || req, await clean(r.clone())); } return r; });
}
self.addEventListener("fetch", (e) => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.includes("/sf/")) {
    e.respondWith(caches.open(SF).then(async c => (await c.match(req)) || fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; })));
    return;
  }
  if (req.mode === "navigate") {
    // Seite immer sofort aus dem Speicher – auch ohne Internet
    e.respondWith((async () => {
      const hit = await caches.match("index.html", { ignoreSearch: true });
      if (hit) { e.waitUntil(refresh(req, "index.html").catch(() => { })); return hit; }
      return clean(await fetch(req));
    })());
    return;
  }
  e.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) { e.waitUntil(refresh(req).catch(() => { })); return hit; }
    try { return await refresh(req); } catch { return new Response("", { status: 504 }); }
  })());
});
