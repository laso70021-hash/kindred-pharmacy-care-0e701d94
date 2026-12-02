import { beforeEach, expect, it, vi } from "vitest";
import { salesSource } from "./fixtures/product-sales";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), middleware: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let parse = (input: unknown) => input;
    const chain = {
      middleware: mocks.middleware.mockImplementation(() => chain),
      inputValidator: (validator: typeof parse) => {
        parse = validator;
        return chain;
      },
      handler: (handler: (input: unknown) => unknown) => async (input: { data: unknown }) =>
        handler({ data: parse(input.data), context: { supabase: { rpc: mocks.rpc } } }),
    };
    return chain;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
import { loadProductSales } from "@/lib/product-sales.functions";
const load = loadProductSales as unknown as (input: unknown) => Promise<unknown>;
const input = {
  pharmacyId: "00000000-0000-4000-8000-000000000001",
  branchId: "00000000-0000-4000-8000-000000000002",
  date: "2026-12-02",
  period: "daily",
  shiftId: null,
};
beforeEach(() => {
  mocks.rpc.mockReset();
  mocks.rpc.mockImplementation(async (name: string) => ({
    data: name === "reporting_source" ? salesSource() : true,
    error: null,
  }));
});

it("uses the authenticated read-only source with the selected tenant, branch and calendar dates", async () => {
  await load({ data: input });
  expect(mocks.middleware).toHaveBeenCalled();
  expect(mocks.rpc).toHaveBeenCalledWith("reporting_source", {
    _pharmacy: input.pharmacyId,
    _filters: { starts_on: input.date, ends_on: input.date, branch_id: input.branchId },
    _kind: "analytics",
  });
});
it("refuses a denied source instead of using broader queries", async () => {
  mocks.rpc.mockResolvedValue({ data: null, error: { message: "Business access denied" } });
  await expect(load({ data: input })).rejects.toThrow("Business access denied");
  expect(mocks.rpc).toHaveBeenCalledTimes(1);
});
it("requires sales history and selling-price permission in every returned branch", async () => {
  mocks.rpc.mockImplementation(async (name: string, args: Record<string, unknown>) => ({
    data: name === "reporting_source" ? salesSource() : args["_permission"] !== "prices.selling",
    error: null,
  }));
  await expect(load({ data: input })).rejects.toThrow("Sales access denied");
});
it("rejects unscoped shifts, invalid calendar dates and extra tenant fields", async () => {
  await expect(
    load({ data: { ...input, shiftId: "00000000-0000-4000-8000-000000000003" } }),
  ).rejects.toThrow("Shift is outside");
  mocks.rpc.mockClear();
  await expect(load({ data: { ...input, date: "2026-02-31" } })).rejects.toThrow();
  await expect(load({ data: { ...input, role: "admin" } })).rejects.toThrow();
  await expect(load({ data: { ...input, top: 7 } })).rejects.toThrow();
  expect(mocks.rpc).not.toHaveBeenCalled();
});

it("allows sales viewing but denies a new export when export permission is revoked", async () => {
  mocks.rpc.mockImplementation(async (name: string, args: Record<string, unknown>) => ({
    data: name === "reporting_source" ? salesSource() : args["_permission"] !== "reports.export",
    error: null,
  }));
  expect(await load({ data: input })).toMatchObject({ canExport: false });
  await expect(load({ data: { ...input, export: true } })).rejects.toThrow(
    "Sales export access denied",
  );
});

it("refuses data for a different tenant even if an upstream response is malformed", async () => {
  const source = salesSource();
  source.business.id = "00000000-0000-4000-8000-000000000099";
  mocks.rpc.mockResolvedValue({ data: source, error: null });
  await expect(load({ data: input })).rejects.toThrow("Authorized pharmacy sales");
});

it("loads the prior period with the same scope and cutoff, and fails closed on access changes", async () => {
  await load({ data: { ...input, compare: true } });
  expect(mocks.rpc).toHaveBeenCalledWith(
    "reporting_source",
    expect.objectContaining({
      _filters: { starts_on: "2026-12-01", ends_on: "2026-12-01", branch_id: input.branchId },
      _as_of: salesSource().as_of,
    }),
  );
  let calls = 0;
  mocks.rpc.mockImplementation(async (name: string) => {
    if (name !== "reporting_source") return { data: true, error: null };
    const source = salesSource();
    if (++calls === 2) source.scope.branch_ids = [];
    return { data: source, error: null };
  });
  await expect(load({ data: { ...input, compare: true } })).rejects.toThrow(
    "Reporting access changed",
  );
});
it("does not replace failed comparison queries with zero sales", async () => {
  let calls = 0;
  mocks.rpc.mockImplementation(async (name: string) =>
    name === "reporting_source" && ++calls === 2
      ? { data: null, error: { message: "Previous period unavailable" } }
      : { data: name === "reporting_source" ? salesSource() : true, error: null },
  );
  await expect(load({ data: { ...input, compare: true } })).rejects.toThrow(
    "Previous period unavailable",
  );
});
it("rejects employee identifiers outside the authorized sources", async () => {
  await expect(
    load({ data: { ...input, compare: true, employeeId: "00000000-0000-4000-8000-000000000099" } }),
  ).rejects.toThrow("Employee is outside");
});
