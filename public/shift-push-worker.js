/* Dedicated push scope; this worker never intercepts application requests. */
const account = (value, write = false) =>
  new Promise((resolve, reject) => {
    const open = indexedDB.open("afyadawa-shift-push-account", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("state");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result,
        tx = db.transaction("state", write ? "readwrite" : "readonly");
      const request = write
        ? tx.objectStore("state").put(value, "userId")
        : tx.objectStore("state").get("userId");
      tx.oncomplete = () => {
        db.close();
        resolve(write ? value : request.result);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("message", (event) => {
  if (event.data?.type !== "SHIFT_PUSH_ACCOUNT") return;
  try {
    if (new URL(event.source.url).origin !== self.location.origin) return;
  } catch {
    return;
  }
  const userId = typeof event.data.userId === "string" ? event.data.userId : null;
  event.waitUntil(account(userId, true));
});
self.addEventListener("push", (event) =>
  event.waitUntil(
    (async () => {
      try {
        const payload = event.data?.json();
        if (!payload || !payload.userId || (await account()) !== payload.userId) return;
        const target = new URL(payload.url, self.location.origin);
        if (target.pathname !== "/pharmacy") return;
        const url = new URL(target.pathname + target.search + target.hash, self.location.origin)
          .href;
        await self.registration.showNotification(String(payload.title).slice(0, 120), {
          body: String(payload.body).slice(0, 500),
          tag: String(payload.tag).slice(0, 120),
          renotify: false,
          icon: "/brand/app-icon.svg",
          data: { url },
        });
      } catch {
        /* Invalid payload or unknown account must not display another user's shift. */
      }
    })(),
  ),
);
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const url = new URL(event.notification.data?.url || "/pharmacy", self.location.origin);
      if (url.origin !== self.location.origin || url.pathname !== "/pharmacy") return;
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const current = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (current) {
        await current.navigate(url.href);
        await current.focus();
      } else await self.clients.openWindow(url.href);
    })(),
  );
});
