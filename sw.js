// Service Worker: يجعل الموقع قابلاً للتثبيت ويفتح هيكله بلا إنترنت.
// بيانات Firestore لا تُخزَّن هنا (لها تخزينها الخاص)، وبلاط الخريطة لا يُخزَّن.
const VERSION = "daleel-v3";
const SHELL = ["./", "index.html", "about.html", "admin.html", "pharmacist.html", "pharmacy-register.html", "styles.css",
  "shared.js", "firebase-init.js", "index.js", "admin.js", "pharmacist.js", "pharmacy-register.js",
  "logo-daleel-germana.png", "icon-192.png", "manifest.webmanifest",
  "assets/pharmacy-3d.webp", "assets/night-pharmacy-3d.webp", "assets/delivery-3d.webp",
  "assets/map-3d.webp", "assets/emergency-3d.webp", "assets/location-3d.webp", "icon-512.png", "apple-touch-icon.png"];
const CDN = ["unpkg.com", "fonts.googleapis.com", "fonts.gstatic.com", "www.gstatic.com"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function networkFirst(req) {
  try {
    const res = await fetch(req);
    if (res.ok) (await caches.open(VERSION)).put(req, res.clone());
    return res;
  } catch {
    return (await caches.match(req)) || (req.mode === "navigate" ? caches.match("index.html") : Response.error());
  }
}

async function cacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") (await caches.open(VERSION)).put(req, res.clone());
  return res;
}

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  if (url.origin === location.origin) return e.respondWith(networkFirst(req)); // ملفاتنا: الأحدث أولاً
  if (CDN.includes(url.hostname)) return e.respondWith(cacheFirst(req));        // مكتبات ثابتة بإصدارات محددة
  // غير ذلك (Firestore، المصادقة، بلاط الخريطة): مباشرة من الشبكة
});
