import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeInventoryDate } from "@/lib/inventory-date";
import { validateSmartRows } from "@/lib/smart-import";
afterEach(() => vi.useRealTimers());
describe("Explicit inventory expiry dates", () => {
  it.each([
    ["2027/1/12", "2027-01-12"],
    ["2028.2.29", "2028-02-29"],
    ["2027-1-2", "2027-01-02"],
  ])("normalizes %s without changing its calendar day", (value, expected) => {
    expect(normalizeInventoryDate(value)).toBe(expected);
  });
  it.each(["01/12/2027", "2027-02", "2027/2/29", "2027/2/30", "0000/1/1", "", "unknown"])(
    "never guesses or rolls over %s",
    (value) => {
      expect(normalizeInventoryDate(value)).toBe(value);
    },
  );
  it("normalizes before server validation/commit, records the original and still rejects expired stock", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
    const row = {
      name: "Actual product",
      sku: "ACTUAL",
      unit_of_measurement: "box",
      cost_price: "1",
      selling_price: "2",
      min_stock_level: "0",
      is_active: "true",
      is_prescription_required: "true",
      quantity: "1",
      batch_number: "VERIFIED",
      expiry_date: "2027/1/12",
    };
    const result = validateSmartRows([row], [], {}, "MAIN");
    expect(result.issues).toEqual([]);
    expect(result.postingRows[0]?.["expiry_date"]).toBe("2027-01-12");
    expect(result.normalizations[0]).toMatchObject({ original: "2027/1/12", value: "2027-01-12" });
    expect(row.expiry_date).toBe("2027/1/12");
    const expired = validateSmartRows([{ ...row, expiry_date: "2026/1/12" }], [], {}, "MAIN");
    expect(expired.issues).toContainEqual(
      expect.objectContaining({
        column: "expiry_date",
        reason: expect.stringContaining("expired"),
      }),
    );
    expect(expired.issues.some((issue) => issue.reason.includes("YYYY-MM-DD"))).toBe(false);
  });
});
