import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/cloudhike-browser-client", () => ({
  cloudhike: { rpc: mocks.rpc, from: mocks.from },
}));
vi.mock("@/lib/management.functions", () => ({ sendRecordEmail: vi.fn() }));
import { EntryService } from "@/lib/pharmacy-service";
import { blankEntry, validateEntries } from "@/lib/entry-model";
beforeEach(() => vi.clearAllMocks());
it("loads branch manager choices without requiring inventory or staff directory queries", async () => {
  mocks.rpc.mockResolvedValue({
    data: [{ value: "manager-user", label: "Assigned manager" }],
    error: null,
  });
  const refs = await EntryService.references("business", "branches");
  expect(mocks.rpc).toHaveBeenCalledWith("branch_manager_choices", { _pharmacy: "business" });
  expect(mocks.from).not.toHaveBeenCalled();
  expect(
    validateEntries(
      "branches",
      [{ ...blankEntry("branches"), name: "Warehouse", code: "MAIN", manager_id: "manager-user" }],
      [],
      refs,
    ),
  ).toEqual([]);
  expect(
    validateEntries(
      "branches",
      [{ ...blankEntry("branches"), name: "Warehouse", code: "MAIN", manager_id: "" }],
      [],
      refs,
    ),
  ).toEqual([]);
  expect(
    validateEntries(
      "branches",
      [{ ...blankEntry("branches"), name: "Warehouse", code: "MAIN", manager_id: "other-tenant" }],
      [],
      refs,
    ),
  ).toEqual([expect.objectContaining({ column: "manager_id" })]);
});
it("surfaces lookup failures instead of treating failed queries as missing managers", async () => {
  mocks.rpc.mockResolvedValue({
    data: null,
    error: { message: "Branch management access required" },
  });
  await expect(EntryService.references("business", "branches")).rejects.toThrow(
    "Branch management access required",
  );
});
it("uses the scoped branch transaction when saving an assigned manager", async () => {
  mocks.rpc.mockResolvedValue({ data: "branch", error: null });
  await expect(
    EntryService.save("business", "branches", { manager_id: "manager-user" }, "branch"),
  ).resolves.toBe("branch");
  expect(mocks.rpc).toHaveBeenCalledWith("save_branch_details", {
    _pharmacy: "business",
    _row: { manager_id: "manager-user" },
    _id: "branch",
  });
});
