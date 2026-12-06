import { expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ runtime: vi.fn(), query: vi.fn(), begin: vi.fn() }));
vi.mock("@/lib/primary-runtime.server", () => ({ primaryRuntime: mocks.runtime }));
import { handlePublicPlans } from "@/lib/public-plans.server";
it("serves only the active public catalogue in an anonymous read-only transaction without a session", async () => {
  mocks.query
    .mockReset()
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ slug: "starter", name: "Starter" }]);
  mocks.begin.mockImplementation(async (mode, fn) => {
    expect(mode).toBe("read only");
    return fn(mocks.query);
  });
  const authenticate = vi.fn();
  mocks.runtime.mockReturnValue({
    isActive: async () => true,
    db: { begin: mocks.begin },
    sessions: { authenticate },
  });
  const response = await handlePublicPlans(
    new Request("https://app.example.invalid/api/public/plans?table=profiles"),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toMatchObject({ data: [{ slug: "starter" }], error: null });
  expect(authenticate).not.toHaveBeenCalled();
  expect(mocks.query.mock.calls[0]?.[0].join("?")).toContain("'anon'");
  const sql = mocks.query.mock.calls[1]?.[0].join("?");
  expect(sql).toContain("where is_active=true");
  expect(sql).not.toContain("select *");
  expect(sql).not.toContain("profiles");
  expect(sql).not.toContain("covlo_monthly_token_limit");
});
it("returns a retryable error without leaking database details", async () => {
  mocks.runtime.mockImplementation(() => {
    throw Error("private database details");
  });
  const response = await handlePublicPlans(
    new Request("https://app.example.invalid/api/public/plans"),
  );
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("private database");
});
