import { expect, it } from "vitest";
import {
  BULK_KEYS,
  emptyBulkValues,
  mapBulkColumns,
  mappedBulkRow,
  bulkRowErrors,
  learnedMarkup,
  learnedQuantity,
  suggestedSellingPrice,
  pasteBulkCells,
  privateColumn,
  safeCsvValue,
  type BulkRow,
} from "@/lib/bulk-import";
const row = (id: string, cost: string, selling: string, quantity = ""): BulkRow => ({
  id,
  job_id: "job",
  sheet_name: "Stock",
  row_index: 0,
  values_json: {
    ...emptyBulkValues("MAIN"),
    name: "Stock item",
    category_name: "Category",
    cost_price: cost,
    selling_price: selling,
    quantity,
  },
  meta_json: {
    selling_price: { source: "user", original: null, confidence: 1 },
    quantity: { source: "user", original: null, confidence: 1 },
  },
  revision: 1,
  mode: "new",
  existing_product_id: null,
  status: "review",
  errors_json: {},
});
it("uses the exact official template and leaves ambiguous prices unmapped", () => {
  expect(BULK_KEYS).toHaveLength(21);
  expect(mapBulkColumns(["Bidhaa", "Qty", "Buying price", "Price"]).map((m) => m.target)).toEqual([
    "name",
    "quantity",
    "cost_price",
    null,
  ]);
});
it("normalizes source values without inventing missing numbers or stock evidence", () => {
  const result = mappedBulkRow(
    ["Medicine", "2,000", "TSh 1,200"],
    mapBulkColumns(["name", "qty", "cost"]),
    "MAIN",
    "sheet:1",
  );
  expect(result.values).toMatchObject({
    quantity: "2000",
    cost_price: "1200",
    selling_price: "",
    expiry_date: "",
    batch_number: "",
    barcode: "",
    branch_code: "MAIN",
  });
});
it("permits product-only import without expiry or batch but rejects an invalid supplied date", () => {
  const current = row("1", "100", "160", "3");
  expect(bulkRowErrors(current, ["Category"], "MAIN")).toEqual({});
  current.values_json.expiry_date = "2027-02-30";
  expect(bulkRowErrors(current, ["Category"], "MAIN").expiry_date).toBeTruthy();
});
it("keeps required zero amounts and rejects negative and fractional stock", () => {
  expect(bulkRowErrors(row("1", "0", "0", "0"), ["Category"], "MAIN")).toEqual({});
  expect(bulkRowErrors(row("1", "1", "2", "-1"), ["Category"], "MAIN").quantity).toBeTruthy();
  expect(bulkRowErrors(row("1", "1", "2", "1.5"), ["Category"], "MAIN").quantity).toBeTruthy();
});
it("learns only from three manually entered prices and rejects inconsistent markups", () => {
  const rows = [row("1", "100", "160"), row("2", "200", "320"), row("3", "300", "480")];
  expect(learnedMarkup(rows)).toBeCloseTo(0.6);
  rows[2]!.meta_json.selling_price!.source = "ai";
  expect(learnedMarkup(rows)).toBeNull();
  rows[2]!.meta_json.selling_price!.source = "user";
  rows[2]!.values_json.selling_price = "3000";
  expect(learnedMarkup(rows)).toBeNull();
});
it("rounds learned prices at each price band and requires a repeated quantity", () => {
  expect(suggestedSellingPrice(101, 0.6)).toBe(160);
  expect(suggestedSellingPrice(1000, 0.63)).toBe(1650);
  expect(suggestedSellingPrice(6000, 0.6)).toBe(9600);
  expect(
    learnedQuantity([row("1", "", "", "10"), row("2", "", "", "20"), row("3", "", "", "10")]),
  ).toBe("10");
  expect(
    learnedQuantity([row("1", "", "", "10"), row("2", "", "", "20"), row("3", "", "", "30")]),
  ).toBeNull();
});
it("keeps Excel paste data and provenance and adds rows without fabricating IDs", () => {
  const current = row("1", "", "", "");
  const result = pasteBulkCells([current], 0, ["name", "quantity"], 0, "First\t10\nSecond\t20");
  expect(result.rows[0]!.values_json).toMatchObject({ name: "First", quantity: "10" });
  expect(result.rows[0]!.meta_json.quantity?.source).toBe("user_bulk");
  expect(result.extra[0]).toMatchObject({ name: "Second", quantity: "20" });
});
it("separates patient/contact columns and protects exported CSV cells", () => {
  expect(privateColumn("Patient name")).toBe(true);
  expect(privateColumn("Mobile number")).toBe(true);
  expect(privateColumn("Product name")).toBe(false);
  expect(safeCsvValue('=HYPERLINK("evil")')).toMatch(/^'/);
});
