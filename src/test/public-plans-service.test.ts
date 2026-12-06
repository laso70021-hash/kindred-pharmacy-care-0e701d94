import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/lib/cloudhike-browser-client", () => ({ cloudhike: { from: mocks.from } }));
vi.mock("@/lib/management.functions", () => ({ sendRecordEmail: vi.fn() }));
import { PharmacyService } from "@/lib/pharmacy-service";
const row = {
  id: "plan",
  slug: "starter",
  name: "Starter",
  price_tzs_monthly: "10000",
  price_tzs_annual: "100000",
  features: ["POS"],
  max_branches: 1,
  max_employees: 3,
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
it("maps the public catalogue without accessing the protected dashboard client", async () => {
  const fetch = vi.fn(async () => Response.json({ data: [row], error: null }));
  vi.stubGlobal("fetch", fetch);
  const plans = await PharmacyService.getPlans({ publicOnly: true });
  expect(plans).toMatchObject([
    { slug: "starter", price_tzs_monthly: 10000, price_tzs_annual: 100000, features: ["POS"] },
  ]);
  expect(fetch).toHaveBeenCalledWith(
    "/api/public/plans",
    expect.objectContaining({ cache: "no-store" }),
  );
  expect(mocks.from).not.toHaveBeenCalled();
});
it("rejects failed public reads instead of returning an empty successful catalogue", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({ data: null, error: { message: "Unavailable" } }, { status: 503 }),
    ),
  );
  await expect(PharmacyService.getPlans({ publicOnly: true })).rejects.toThrow(
    "Plans could not be loaded",
  );
});
it("preserves the authenticated catalogue path for administrative callers", async () => {
  const order = vi.fn(async () => ({ data: [row], error: null }));
  mocks.from.mockReturnValue({ select: () => ({ order }) });
  expect(await PharmacyService.getPlans()).toHaveLength(1);
  expect(mocks.from).toHaveBeenCalledWith("subscription_plans");
});
