// Birre Calde service worker.
// Only the static offline shell is cached. Group data and navigation responses
// are never stored on the device.

const CACHE_NAME = "birre-shell-v1";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll([OFFLINE_URL, "/manifest.webmanifest", "/icon-192.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;

  event.respondWith(
    fetch(request).catch(async () => {
      const shell = await caches.match(OFFLINE_URL);
      return shell ?? Response.error();
    }),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

// Web Push: payloads come from our sender and are encrypted by the push service,
// but still validate them before showing a notification.
self.addEventListener("push", (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      return;
    }
  }

  const title =
    typeof payload.title === "string" && payload.title.length > 0 && payload.title.length <= 120
      ? payload.title
      : "Birre Calde";
  const body = typeof payload.body === "string" ? payload.body.slice(0, 300) : "";
  const url =
    typeof payload.url === "string" && /^\/(?!\/)/.test(payload.url) ? payload.url : "/";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: typeof payload.tag === "string" ? payload.tag : "birre",
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url;
  const target = new URL(typeof url === "string" && /^\/(?!\/)/.test(url) ? url : "/", self.location.origin);
  event.waitUntil(self.clients.openWindow(target.href));
});
