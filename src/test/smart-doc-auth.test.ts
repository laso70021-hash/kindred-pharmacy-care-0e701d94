import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ scope: vi.fn(), plan: vi.fn(), extract: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let parse = (input: unknown) => input;
    const chain = {
      middleware: () => chain,
      inputValidator: (validator: typeof parse) => {
        parse = validator;
        return chain;
      },
      handler: (handler: (args: unknown) => unknown) => (args: { data: unknown }) =>
        handler({ ...args, data: parse(args.data) }),
    };
    return chain;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/covlo-scope.server", () => ({ requireCovloScope: mocks.scope }));
vi.mock("@/lib/plan-access.server", () => ({ requirePlanFeature: mocks.plan }));
vi.mock("@/lib/smart-doc.server", () => ({ extractMinexa: mocks.extract }));
import { extractSmartDoc } from "@/lib/smart-doc.functions";
const extract = extractSmartDoc as unknown as (args: unknown) => Promise<unknown>;
const data = {
  pharmacyId: "00000000-0000-4000-8000-000000000001",
  branchId: "00000000-0000-4000-8000-000000000002",
  scraperId: 7,
  urls: ["https://catalogue.example/products"],
};
const context = { supabase: {}, userId: "authenticated-user" };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.scope.mockResolvedValue({ canImport: true });
  mocks.plan.mockResolvedValue({});
  mocks.extract.mockResolvedValue({ rows: [] });
});
it("checks business, branch, user permission and subscription before contacting Minexa", async () => {
  await extract({ data, context });
  expect(mocks.scope).toHaveBeenCalledWith(
    context.supabase,
    context.userId,
    data.pharmacyId,
    data.branchId,
  );
  expect(mocks.plan).toHaveBeenCalledWith(context.supabase, data.pharmacyId, "import_ai");
  expect(mocks.extract).toHaveBeenCalledWith(data);
});
it("refuses a denied branch or expired plan without making a provider call", async () => {
  mocks.scope.mockResolvedValue({ canImport: false });
  await expect(extract({ data, context })).rejects.toThrow("permission denied");
  expect(mocks.extract).not.toHaveBeenCalled();
  mocks.scope.mockResolvedValue({ canImport: true });
  mocks.plan.mockRejectedValue(new Error("Plan expired"));
  await expect(extract({ data, context })).rejects.toThrow("Plan expired");
  expect(mocks.extract).not.toHaveBeenCalled();
});
