/** Applying an update reloads the page, so decide when that cannot lose work. */
export const UPDATE_CHECK_MS = 15 * 60_000;
const RELOAD_KEY = "afyadawa:auto-update-at";
const RELOAD_GAP_MS = 5 * 60_000;

/** One automatic reload per gap: a worker that keeps waiting must not loop the page. */
export function claimAutomaticUpdate(now = Date.now(), storage: Storage = sessionStorage) {
  try {
    const last = Number(storage.getItem(RELOAD_KEY) ?? 0);
    if (last && now - last < RELOAD_GAP_MS) return false;
    storage.setItem(RELOAD_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

/** Ask the server for a newer version regularly and whenever the tab is reopened. */
export function watchForUpdates(registration: Pick<ServiceWorkerRegistration, "update">) {
  let last = Date.now();
  const check = () => {
    if (!navigator.onLine || document.visibilityState === "hidden") return;
    if (Date.now() - last < 60_000) return;
    last = Date.now();
    void Promise.resolve(registration.update()).catch(() => {});
  };
  const timer = window.setInterval(check, UPDATE_CHECK_MS);
  document.addEventListener("visibilitychange", check);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", check);
  };
}
