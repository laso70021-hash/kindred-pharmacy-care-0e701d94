import { describe, expect, it } from "vitest";
import { ENTRY_MODELS, validateEntries } from "@/lib/entry-model";
import { normalizeImportValue } from "@/lib/import-normalize";
import { validateSmartRows } from "@/lib/smart-import";
const unit = ENTRY_MODELS.products.fields.find((field) => field.key === "unit_of_measurement")!;
const row = {
  name: "Source product",
  sku: "SOURCE",
  unit_of_measurement: "BOX",
  cost_price: "15",
  selling_price: "20",
  quantity: "0",
  is_active: "true",
  is_prescription_required: "false",
  category_name: "Cardiovascular",
};
describe("source unit and category recognition", () => {
  it.each([
    ["BOX", "box"],
    ["Outer", "outer"],
    ["BOT", "bottle"],
    ["Pc", "piece"],
    ["tabs", "tablet"],
    ["CAPS", "capsule"],
  ])("normalizes %s without converting quantity or price", (source, expected) => {
    const result = validateSmartRows(
      [{ ...row, unit_of_measurement: source }],
      [],
      { category_name: [] },
      "MAIN",
    );
    expect(result.issues).toEqual([]);
    expect(result.postingRows[0]).toMatchObject({
      unit_of_measurement: expected,
      quantity: "0",
      cost_price: "15",
      selling_price: "20",
      category_name: "Cardiovascular",
    });
    expect(result.newCategories).toEqual(["Cardiovascular"]);
  });
  it("keeps unknown units invalid and missing units required", () => {
    expect(normalizeImportValue(unit, "mystery")).toBe("mystery");
    for (const value of ["mystery", ""])
      expect(
        validateEntries("products", [{ ...row, unit_of_measurement: value }]).some(
          (issue) => issue.column === "unit_of_measurement",
        ),
      ).toBe(true);
  });
  it("reuses existing category names and deduplicates new ones without AI reclassification", () => {
    const result = validateSmartRows(
      [
        row,
        { ...row, sku: "SECOND", category_name: " cardiovascular " },
        { ...row, sku: "THIRD", category_name: "Gastrointestinal" },
      ],
      [],
      { category_name: [{ value: "Gastrointestinal", label: "Gastrointestinal" }] },
      "MAIN",
    );
    expect(result.issues).toEqual([]);
    expect(result.newCategories).toEqual(["Cardiovascular"]);
  });
  it("still rejects ambiguous references and invalid financial or stock values", () => {
    const result = validateSmartRows(
      [{ ...row, cost_price: "-2", quantity: "1.5" }],
      [],
      {
        category_name: [
          { value: "Cardiovascular", label: "First" },
          { value: "Cardiovascular", label: "Second" },
        ],
      },
      "MAIN",
    );
    expect(result.issues.map((issue) => issue.column)).toEqual(
      expect.arrayContaining(["category_name", "cost_price", "quantity"]),
    );
  });
});
