import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  scope: vi.fn(),
  plan: vi.fn(),
  complete: vi.fn(),
  read: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let parse = (value: unknown) => value;
    const chain = {
      middleware: () => chain,
      inputValidator: (validator: typeof parse) => {
        parse = validator;
        return chain;
      },
      handler: (handler: (arg: unknown) => unknown) => (arg: { data: unknown }) =>
        handler({ ...arg, data: parse(arg.data) }),
    };
    return chain;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/covlo-scope.server", () => ({ requireCovloScope: mocks.scope }));
vi.mock("@/lib/plan-access.server", () => ({ requirePlanFeature: mocks.plan }));
vi.mock("@/lib/tmda-reference.server", () => ({
  completeTmdaMedicineDetails: mocks.complete,
  getTmdaReference: mocks.read,
}));
import { enrichTmdaImport, searchTmdaMedicines } from "@/lib/tmda-reference.functions";
const enrich = enrichTmdaImport as unknown as (input: unknown) => Promise<unknown>;
const search = searchTmdaMedicines as unknown as (input: unknown) => Promise<unknown>;
const scope = {
  pharmacyId: "00000000-0000-4000-8000-000000000001",
  branchId: "00000000-0000-4000-8000-000000000002",
};
const context = { userId: "verified-user", supabase: {} };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.scope.mockResolvedValue({ canImport: true });
  mocks.plan.mockResolvedValue({});
});
it("enforces user, tenant, branch and subscription before reference enrichment", async () => {
  const result = await enrich({ data: { ...scope, rows: [{ name: "Original" }] }, context });
  expect(mocks.scope).toHaveBeenCalledWith(
    context.supabase,
    context.userId,
    scope.pharmacyId,
    scope.branchId,
  );
  expect(mocks.plan).toHaveBeenCalled();
  expect(mocks.complete).toHaveBeenCalled();
  expect(result).toMatchObject({ rows: [{ name: "Original" }] });
});
it("does not read references or enrich drafts for a denied scope", async () => {
  mocks.scope.mockResolvedValue({ canImport: false });
  await expect(
    enrich({ data: { ...scope, rows: [{ name: "Original" }] }, context }),
  ).rejects.toThrow("permission denied");
  await expect(search({ data: scope, context })).rejects.toThrow("permission");
  expect(mocks.read).not.toHaveBeenCalled();
  expect(mocks.complete).not.toHaveBeenCalled();
});
