import { beforeEach, expect, it, vi } from "vitest";
import { resolve, join } from "node:path";
const fs = vi.hoisted(() => ({
  readFile: vi.fn(),
  readdir: vi.fn(),
  access: vi.fn(),
}));
vi.mock("node:fs/promises", () => ({ ...fs, default: fs }));
const workbox = vi.hoisted(() => ({ generateSW: vi.fn() }));
vi.mock("workbox-build", () => ({ ...workbox, default: workbox }));
import { publishPwa } from "../../scripts/finalize-pwa.mjs";
beforeEach(() => {
  vi.clearAllMocks();
  fs.readFile.mockResolvedValue(
    'precacheAndRoute([{url:"assets/app.js",revision:null},{url:"offline.html",revision:"1"}])',
  );
  fs.readdir.mockResolvedValue(["assets", "offline.html"]);
  workbox.generateSW.mockResolvedValue({ filePaths: ["sw.js", "workbox-test.js"] });
  fs.access.mockResolvedValue(undefined);
});
it("publishes generated worker files in Vercel static output after packaging", async () => {
  const result = await publishPwa("destination");
  expect(result).toEqual({ files: 2, precacheAssets: 2 });
  expect(workbox.generateSW).toHaveBeenCalledWith(
    expect.objectContaining({
      globDirectory: "destination",
      swDest: join("destination", "sw.js"),
      navigateFallback: null,
    }),
  );
  expect(workbox.generateSW.mock.calls[0]![0].additionalManifestEntries).toBeUndefined();
  expect(workbox.generateSW.mock.calls[0]![0].runtimeCaching[0].handler).toBe("NetworkFirst");
  expect(fs.access).toHaveBeenCalledWith(resolve("destination", "assets/app.js"));
});
it("rejects a precache manifest that would publish broken module URLs", async () => {
  fs.access.mockRejectedValue(new Error("Missing asset"));
  await expect(publishPwa("destination")).rejects.toThrow("Missing asset");
});
it("refuses cache-first SSR documents that could pin an old dashboard", async () => {
  fs.readFile.mockResolvedValue('precacheAndRoute([{url:"/pharmacy",revision:"old"}])');
  await expect(publishPwa("destination")).rejects.toThrow(
    "SSR workspace documents must use NetworkFirst",
  );
});
