import { afterEach, beforeEach, expect, it, vi } from "vitest";
const clear = () => {
  document
    .querySelectorAll('script[src^="https://api.mapbox.com/mapbox-gl-js/"]')
    .forEach((s) => s.remove());
  document.getElementById("afyadawa-mapbox-css")?.remove();
  Reflect.deleteProperty(window, "mapboxgl");
};
beforeEach(() => {
  vi.resetModules();
  clear();
});
afterEach(clear);
it("loads the official versioned SDK once for simultaneous maps", async () => {
  const { loadMapbox } = await import("@/lib/mapbox-loader");
  const first = loadMapbox(),
    second = loadMapbox();
  expect(second).toBe(first);
  const scripts = document.querySelectorAll('script[src^="https://api.mapbox.com/mapbox-gl-js/"]');
  expect(scripts).toHaveLength(1);
  expect(document.getElementById("afyadawa-mapbox-css")).toBeInTheDocument();
  const sdk = { Map: class {} };
  Object.assign(window, { mapboxgl: sdk });
  scripts[0]!.dispatchEvent(new Event("load"));
  expect(await first).toBe(sdk);
});
it("allows retry after a failed SDK download", async () => {
  const { loadMapbox } = await import("@/lib/mapbox-loader");
  const first = loadMapbox(),
    failed = expect(first).rejects.toThrow("Mapbox map library is unavailable");
  document
    .querySelector('script[src^="https://api.mapbox.com/mapbox-gl-js/"]')!
    .dispatchEvent(new Event("error"));
  await failed;
  const retry = loadMapbox(),
    sdk = { Map: class {} };
  Object.assign(window, { mapboxgl: sdk });
  document
    .querySelector('script[src^="https://api.mapbox.com/mapbox-gl-js/"]')!
    .dispatchEvent(new Event("load"));
  expect(await retry).toBe(sdk);
});
