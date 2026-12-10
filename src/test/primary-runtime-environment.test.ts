import { afterEach, expect, it, vi } from "vitest";
import { isProductionNodeRuntime } from "@/lib/primary-database-options";
afterEach(() => vi.unstubAllEnvs());
it("continues to reject development database mode in a production runtime", () => {
  vi.stubEnv("NODE_ENV", "production");
  expect(isProductionNodeRuntime()).toBe(true);
});
it("reads the current runtime setting rather than a build-time value", () => {
  vi.stubEnv("NODE_ENV", "development");
  expect(isProductionNodeRuntime()).toBe(false);
  vi.stubEnv("NODE_ENV", "production");
  expect(isProductionNodeRuntime()).toBe(true);
});
