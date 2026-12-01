// The web app is no longer a PWA (the mobile app replaced it). Browsers that installed it still run
// the old service worker, which would keep serving the old app from its cache. They fetch this file
// as the update: it empties the cache, removes itself and reloads the open pages.
// Keep it until old installs are gone; deleting it would strand them.
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.map((name) => caches.delete(name)));
      await self.registration.unregister();
      const pages = await self.clients.matchAll({ type: "window" });
      await Promise.all(pages.map((page) => page.navigate(page.url)));
    })(),
  );
});
