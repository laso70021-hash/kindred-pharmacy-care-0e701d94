import { describe, expect, it } from "vitest";
import { SMART_COLUMNS, smartRequest, validateSmartRows } from "@/lib/smart-import";
const row = {
  name: "Product",
  sku: "PRODUCT",
  unit_of_measurement: "tablet",
  min_stock_level: "0",
  is_active: "true",
  is_prescription_required: "false",
  cost_price: "0",
  selling_price: "500",
  quantity: "0",
  branch_code: "FORGED",
};
describe("Smart Import validation contract", () => {
  it("has exactly the official 21 inventory columns and rejects arbitrary properties", () => {
    expect(SMART_COLUMNS).toHaveLength(21);
    expect(() =>
      smartRequest.parse({
        pharmacyId: "00000000-0000-4000-8000-000000000001",
        branchId: "00000000-0000-4000-8000-000000000002",
        rows: [{ ...row, pharmacy_id: "another" }],
      }),
    ).toThrow();
  });
  it("derives the branch from verified scope and preserves zero and false values", () => {
    const checked = validateSmartRows([row], [], {}, "MAIN");
    expect(checked.issues).toEqual([]);
    expect(checked.rows[0]).toMatchObject({
      branch_code: "MAIN",
      cost_price: "0",
      is_prescription_required: "false",
    });
    expect(row.branch_code).toBe("FORGED");
  });
  it("never converts missing values to zero or rounds stock quantities", () => {
    const checked = validateSmartRows(
      [
        {
          ...row,
          quantity: "1.5",
          selling_price: "",
          cost_price: "",
          is_prescription_required: "",
        },
      ],
      [],
      {},
      "MAIN",
    );
    expect(checked.rows[0]).toMatchObject({ quantity: "1.5", selling_price: "", cost_price: "" });
    expect(checked.issues.map((issue) => issue.column)).toEqual(
      expect.arrayContaining([
        "quantity",
        "selling_price",
        "cost_price",
        "is_prescription_required",
      ]),
    );
  });
  it("blocks duplicate identifiers and incomplete physical receipts", () => {
    expect(
      validateSmartRows([{ ...row, quantity: "5" }], [row], {}, "MAIN").issues.map(
        (issue) => issue.column,
      ),
    ).toEqual(expect.arrayContaining(["sku", "batch_number", "expiry_date"]));
  });
  it("keeps source receipt values in catalogue preview but posts no stock and retains follow-up notes", () => {
    const source = { ...row, quantity: "5", batch_number: "ACTUAL", expiry_date: "" };
    const checked = validateSmartRows([source], [], {}, "MAIN", "catalogue");
    expect(checked.issues).toEqual([]);
    expect(checked.rows[0]).toMatchObject({
      quantity: "5",
      batch_number: "ACTUAL",
      expiry_date: "",
    });
    expect(checked.postingRows[0]).toMatchObject({
      quantity: "0",
      batch_number: "",
      expiry_date: "",
    });
    expect(checked.postingRows[0]?.["description"]).toContain(
      "Source quantity: 5; batch: ACTUAL; expiry: unknown",
    );
    expect(source.quantity).toBe("5");
    expect(
      validateSmartRows(
        [{ ...source, is_prescription_required: "" }],
        [],
        {},
        "MAIN",
        "catalogue",
      ).issues.map((issue) => issue.column),
    ).toContain("is_prescription_required");
  });
});
