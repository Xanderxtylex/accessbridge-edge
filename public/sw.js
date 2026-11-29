/* AccessBridge Edge service worker: offline app shell + Web Share Target.
 * - Same-origin GET only. Cross-origin requests (Google, Firebase) are never cached or touched.
 * - Pages: network first, cached copy when offline. Static assets (/_next/static, /icons, /ocr, /samples): cache first.
 * - POST /share-target (Android share sheet): the shared file/text is kept in a local cache for the page to pick up.
 *   Nothing is uploaded anywhere.
 */
const VERSION = "ab-edge-v3";
const SHELL = `${VERSION}-shell`;
const ASSETS = `${VERSION}-assets`;
const SHARED = "ab-edge-shared";
const PRECACHE = ["/", "/app", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("ab-edge-v") && !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isAsset = (url) => /^\/(_next\/static|icons|ocr|samples|pdfjs)\//.test(url.pathname) || url.pathname === "/favicon.ico";

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.method === "POST" && url.pathname === "/share-target") {
    event.respondWith(receiveShare(req));
    return;
  }
  if (req.method !== "GET") return;
  if (url.pathname.startsWith("/dev/")) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            // Cached under its own path ("/" landing, "/app" workspace, "/how-we-check").
            caches.open(SHELL).then((c) => c.put(url.pathname, copy));
          }
          return res;
        })
        .catch(() =>
          caches
            .match(url.pathname, { cacheName: SHELL })
            .then((r) => r || caches.match("/app", { cacheName: SHELL }))
            .then((r) => r || Response.error()),
        ),
    );
    return;
  }
  if (isAsset(url)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(ASSETS).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});

async function receiveShare(req) {
  try {
    const form = await req.formData();
    const cache = await caches.open(SHARED);
    await Promise.all((await cache.keys()).map((k) => cache.delete(k)));
    const file = form.get("file");
    const text = [form.get("title"), form.get("text"), form.get("url")].filter((x) => typeof x === "string" && x.trim()).join("\n");
    if (file && typeof file !== "string" && file.size > 0) {
      await cache.put("/shared/file", new Response(file, { headers: { "content-type": file.type || "application/octet-stream", "x-name": encodeURIComponent(file.name || "shared") } }));
    } else if (text) {
      await cache.put("/shared/text", new Response(text, { headers: { "content-type": "text/plain;charset=utf-8" } }));
    }
  } catch {
    /* the page shows that nothing was received */
  }
  return Response.redirect("/app?shared=1", 303);
}
