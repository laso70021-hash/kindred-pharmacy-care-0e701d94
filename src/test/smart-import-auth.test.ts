import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ repo: vi.fn(), rpc: vi.fn(), authorize: vi.fn() }));
vi.mock("@/lib/document-permissions.server", () => ({ requireDocumentAction: mocks.authorize }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let parse = (value: unknown) => value;
    const chain = {
      middleware: () => chain,
      inputValidator: (validator: (value: unknown) => unknown) => {
        parse = validator;
        return chain;
      },
      handler:
        (handler: (arg: unknown) => unknown) => async (arg: { data: unknown; context: unknown }) =>
          handler({ ...arg, data: parse(arg.data) }),
    };
    return chain;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/pharmacy-service.server", () => ({ smartImportRepository: mocks.repo }));
import { commitSmartImport } from "@/lib/smart-import.functions";
const commit = commitSmartImport as unknown as (args: unknown) => Promise<unknown>;
const row = {
  name: "Product",
  sku: "PRODUCT",
  unit_of_measurement: "tablet",
  min_stock_level: "0",
  is_prescription_required: "false",
  is_active: "true",
  cost_price: "0",
  selling_price: "500",
  quantity: "0",
  branch_code: "FORGED",
};
const data = {
  pharmacyId: "00000000-0000-4000-8000-000000000001",
  branchId: "00000000-0000-4000-8000-000000000002",
  rows: [row],
  confirmed: true,
  fileName: "source.pdf",
};
const context = { userId: "user1", supabase: { rpc: mocks.rpc } };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.authorize.mockResolvedValue({ allowed: true });
  mocks.repo.mockResolvedValue({
    products: [],
    references: {},
    branchCode: "MAIN",
    access: { canReceive: true },
  });
  mocks.rpc.mockResolvedValue({ data: { status: "completed", successful_count: 1 }, error: null });
});
describe("Smart Import commit boundary", () => {
  it("rejects a missing document import permission before any inventory write", async () => {
    mocks.authorize.mockRejectedValueOnce(new Error("Missing permission: documents.import"));
    await expect(commit({ data, context })).rejects.toThrow("documents.import");
    expect(mocks.repo).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("only omits receipts in explicitly selected catalogue mode and preserves source facts in notes", async () => {
    const source = { ...row, quantity: "5", batch_number: "REAL", expiry_date: "" };
    await expect(commit({ data: { ...data, rows: [source] }, context })).rejects.toThrow(
      "validation checks",
    );
    expect(mocks.rpc).not.toHaveBeenCalled();
    await commit({ data: { ...data, mode: "catalogue", rows: [source] }, context });
    expect(mocks.rpc.mock.calls[0]?.[1]._rows[0]).toMatchObject({
      quantity: "0",
      batch_number: "",
      expiry_date: "",
    });
    expect(mocks.rpc.mock.calls[0]?.[1]._rows[0].description).toContain("batch: REAL");
  });
  it("denies unauthorized scope before any inventory write", async () => {
    mocks.repo.mockRejectedValue(new Error("Permission denied"));
    await expect(commit({ data, context })).rejects.toThrow("Permission denied");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("requires explicit approval and blocks invalid values before writing", async () => {
    await expect(commit({ data: { ...data, confirmed: false }, context })).rejects.toThrow();
    await expect(
      commit({ data: { ...data, rows: [{ ...row, quantity: "2" }] }, context }),
    ).rejects.toThrow("validation checks");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("uses the verified branch and a repeatable fingerprint through the existing transaction", async () => {
    await commit({ data, context });
    await commit({ data, context });
    expect(mocks.rpc.mock.calls[0]?.[0]).toBe("import_business_rows");
    const first = mocks.rpc.mock.calls[0]?.[1],
      second = mocks.rpc.mock.calls[1]?.[1];
    expect(first._fingerprint).toBe(second._fingerprint);
    expect(first._rows[0].branch_code).toBe("MAIN");
  });
  it("refuses stock receipts without receipt permission", async () => {
    mocks.repo.mockResolvedValue({
      products: [],
      references: {},
      branchCode: "MAIN",
      access: { canReceive: false },
    });
    await expect(
      commit({
        data: {
          ...data,
          rows: [{ ...row, quantity: "1", batch_number: "B1", expiry_date: "2030-01-01" }],
        },
        context,
      }),
    ).rejects.toThrow("Stock receipt permission");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
