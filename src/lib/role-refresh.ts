const eventName = 'afyadawa:access-changed';
const storageKey = 'afyadawa:access-refresh';
export const ROLE_REFRESH_INTERVAL_MS = 3000;

/** A wake-up hint only. AuthProvider always rechecks authenticated server facts. */
export function notifyRoleChange() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(eventName));
  try { localStorage.setItem(storageKey, crypto.randomUUID()); } catch { /* Polling covers unavailable device storage. */ }
}

export function onRoleChange(refresh: () => void) {
  const storage = (event: StorageEvent) => { if (event.key === storageKey) refresh(); };
  window.addEventListener(eventName, refresh);
  window.addEventListener('storage', storage);
  return () => {
    window.removeEventListener(eventName, refresh);
    window.removeEventListener('storage', storage);
  };
}
