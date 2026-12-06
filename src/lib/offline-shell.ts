/** Warm a current workspace document without touching offline transaction stores. */
export async function cacheWorkspaceShell(
  href: string,
  fetcher: typeof fetch = fetch,
  storage: CacheStorage = caches,
) {
  const url = new URL(href);
  if (!["/pharmacy", "/admin", "/account"].includes(url.pathname)) return;
  url.search = "";
  url.hash = "";
  const response = await fetcher(url.href, {
    cache: "no-store",
    credentials: "same-origin",
    redirect: "error",
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) return;
  const cache = await storage.open("afyadawa-shell-v2");
  await cache.put(url.href, response);
}
