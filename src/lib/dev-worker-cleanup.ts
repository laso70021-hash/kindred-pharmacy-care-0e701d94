/** Development-only recovery from a previously installed PWA caching Vite source modules.
 * Never clears offline transaction stores, auth storage, or production workers.
 */
export const devWorkerCleanup = `
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(async registrations => {
    let removed = false;
    for (const registration of registrations) {
      const worker = registration.active || registration.waiting || registration.installing;
      if (worker && ['/sw.js', '/dev-sw.js'].includes(new URL(worker.scriptURL).pathname)) {
        removed = (await registration.unregister()) || removed;
      }
    }
    if (removed) {
      const keys = await caches.keys();
      await Promise.all(keys.filter(key => key.startsWith('afyadawa-') || key.startsWith('workbox-')).map(key => caches.delete(key)));
      if (navigator.serviceWorker.controller) location.reload();
    }
  }).catch(() => {});
}`;
