// Macht Solo-Runden und den Tisch mit echten Karten offline spielbar.
// Programmdateien kommen immer frisch aus dem Netz, Bilder, Schriften und Stimme aus dem Speicher.
const CACHE = "tombola-1";
const CORE = ["./", "style.css", "config.js", "manifest.webmanifest", "vendor/peerjs.min.js", "vendor/preact-htm.js", "vendor/qrcode.js",
  ...["app", "audio", "basket", "game", "host", "i18n", "lang/en", "lang/it", "net", "party", "scene", "smorfia", "ui"].map((f) => `js/${f}.js`),
  "assets/icons.svg", "assets/voice/offsets.json", ...["shrikhand", "alfa", "figtree"].map((f) => `assets/fonts/${f}.woff2`)];
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE))); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("tombola-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), hit = () => cache.match(e.request, { ignoreSearch: true });
    const net = async () => { const r = await fetch(e.request); if (r.status === 200) cache.put(e.request, r.clone()); return r; };
    if (/\/assets\/(voice\/\w+\.mp3|fonts\/)/.test(e.request.url)) return (await hit()) ?? net();
    return net().catch(async () => (await hit()) ?? Response.error());
  })());
});
