import { expect, it, vi } from "vitest";
import { cacheWorkspaceShell } from "@/lib/offline-shell";
it("warms only a workspace HTML document and never clears device data", async () => {
  const put = vi.fn(),
    open = vi.fn(async () => ({ put }));
  const request = vi.fn(
    async () =>
      new Response("<html>Current app</html>", { headers: { "content-type": "text/html" } }),
  );
  await cacheWorkspaceShell(
    "https://app.example/pharmacy?id=tenant",
    request as typeof fetch,
    { open } as unknown as CacheStorage,
  );
  expect(request).toHaveBeenCalledWith("https://app.example/pharmacy", {
    cache: "no-store",
    credentials: "same-origin",
    redirect: "error",
  });
  expect(open).toHaveBeenCalledWith("afyadawa-shell-v2");
  expect(put.mock.calls[0]![0]).toBe("https://app.example/pharmacy");
});
it("never saves auth pages, errors or API responses as offline workspace HTML", async () => {
  const open = vi.fn(),
    request = vi.fn(async () => Response.json({ error: "Unavailable" }, { status: 503 }));
  await cacheWorkspaceShell(
    "https://app.example/auth",
    request as typeof fetch,
    { open } as unknown as CacheStorage,
  );
  expect(request).not.toHaveBeenCalled();
  await cacheWorkspaceShell(
    "https://app.example/pharmacy",
    request as typeof fetch,
    { open } as unknown as CacheStorage,
  );
  expect(open).not.toHaveBeenCalled();
});
