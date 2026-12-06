import { afterEach, expect, it, vi } from "vitest";
const vitals = vi.hoisted(() => ({
  onLCP: vi.fn(),
  onINP: vi.fn(),
  onCLS: vi.fn(),
  onTTFB: vi.fn(),
  onFCP: vi.fn(),
}));
vi.mock("web-vitals", () => vitals);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  history.replaceState(null, "", "/");
});
it("keeps document vitals attributed to entry route while API timing follows SPA navigation", async () => {
  vi.resetModules();
  vi.stubEnv("VITE_PERFORMANCE_SAMPLE_RATE", "1");
  const beacon = vi.fn();
  vi.stubGlobal("navigator", { sendBeacon: beacon });
  history.replaceState(null, "", "/auth?token=example");
  const { startPerformanceMonitoring, reportPerformance } =
    await import("@/lib/performance-browser");
  await startPerformanceMonitoring();
  history.replaceState(null, "", "/pharmacy?id=example");
  vitals.onLCP.mock.calls[0]![0]({ name: "LCP", value: 1200, id: "v6-1-1" });
  reportPerformance("API", 25);
  const text = (blob: Blob) =>
    new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(blob);
    });
  const lcp = JSON.parse(await text(beacon.mock.calls[0]![1]));
  const api = JSON.parse(await text(beacon.mock.calls[1]![1]));
  expect(lcp.route).toBe("/auth");
  expect(api.route).toBe("/pharmacy");
  expect(JSON.stringify([lcp, api])).not.toContain("example");
});
