import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/cloudhike-browser-client", () => ({ cloudhike: mocks }));
vi.mock("@/lib/management.functions", () => ({ sendRecordEmail: vi.fn() }));
import { EntryService, WorkspaceService } from "@/lib/pharmacy-service";
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
it("offers only the selected branch's SKUs and receiving branch in stock forms", async () => {
  vi.spyOn(WorkspaceService, "getStaff").mockResolvedValue([]);
  mocks.from.mockImplementation((table: string) => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      order: () => chain,
      range: async () => ({
        data:
          table === "branches"
            ? [
                { id: "hq", code: "001", name: "HQ" },
                { id: "city", code: "002", name: "City" },
              ]
            : [],
        error: null,
      }),
    };
    return chain;
  });
  mocks.rpc.mockImplementation(
    async (_name: string, args: { _branches: string[]; _catalogue: boolean }) => {
      expect(args._catalogue).toBe(false);
      return {
        data:
          args._branches[0] === "hq"
            ? [{ id: "a", sku: "PH-374148", name: "AGYCIN" }]
            : args._branches[0] === "city"
              ? [{ id: "b", sku: "374148", name: "AGYCIN" }]
              : [],
        error: null,
      };
    },
  );
  const hq = await EntryService.references("business", "batches", "hq");
  expect(hq["product_sku"]).toEqual([{ value: "PH-374148", label: "AGYCIN (PH-374148)" }]);
  expect(hq["branch_code"]).toEqual([{ value: "001", label: "HQ (001)" }]);
  const city = await EntryService.references("business", "batches", "city");
  expect(city["product_sku"]).toEqual([{ value: "374148", label: "AGYCIN (374148)" }]);
  expect(city["branch_code"]).toEqual([{ value: "002", label: "City (002)" }]);
  expect((await EntryService.references("business", "batches", ""))["product_sku"]).toEqual([]);
});
