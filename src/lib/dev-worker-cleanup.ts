/** Development only. Preserve auth and offline transaction stores. */
export async function cleanupDevWorker(
  nav: Pick<Navigator, "serviceWorker"> = navigator,
  cacheStore: CacheStorage = caches,
  page: Pick<Location, "reload"> = location,
) {
  if (!("serviceWorker" in nav)) return;
  try {
    let removed = false;
    for (const registration of await nav.serviceWorker.getRegistrations()) {
      const worker = registration.active || registration.waiting || registration.installing;
      if (worker && ["/sw.js", "/dev-sw.js"].includes(new URL(worker.scriptURL).pathname)) {
        removed = (await registration.unregister()) || removed;
      }
    }
    if (removed) {
      const keys = await cacheStore.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("afyadawa-") || key.startsWith("workbox-"))
          .map((key) => cacheStore.delete(key)),
      );
      if (nav.serviceWorker.controller) page.reload();
    }
  } catch {
    /* Retry on the next development load. */
  }
}
