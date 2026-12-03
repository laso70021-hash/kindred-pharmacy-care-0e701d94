import { describe, expect, it } from "vitest";
import { mapSmartTable, readSmartTable } from "@/lib/smart-import-table";
import * as XLSX from "xlsx";
import { reviewSmartProposals } from "@/lib/smart-import";
import { productProposalSchema } from "@/lib/covlo-documents";
describe("Smart Import native tables and uncertain source details", () => {
  it("routes sales and valuation worksheets to classification, never direct stock mapping", () => {
    expect(
      mapSmartTable([
        ["name", "sku", "quantity", "cost_price", "Units sold"],
        ["A", "A", 12, 20, 12],
      ]),
    ).toBeNull();
    expect(
      mapSmartTable([["Stock valuation"], ["name", "sku", "quantity"], ["A", "A", 5]]),
    ).toBeNull();
  });
  it("reads multiple actual Excel worksheets while preserving source prices and explicit false", async () => {
    const book = XLSX.utils.book_new();
    for (const name of ["First", "Second"])
      XLSX.utils.book_append_sheet(
        book,
        XLSX.utils.aoa_to_sheet([
          ["name", "sku", "cost_price", "quantity", "is_prescription_required"],
          [name, name.toUpperCase(), 0, 2, false],
        ]),
        name,
      );
    const bytes = XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const file = new File([bytes], "inventory.xlsx");
    Object.defineProperty(file, "arrayBuffer", { value: async () => bytes });
    expect(await readSmartTable(file)).toEqual([
      {
        name: "First",
        sku: "FIRST",
        cost_price: "0",
        quantity: "2",
        is_prescription_required: "false",
      },
      {
        name: "Second",
        sku: "SECOND",
        cost_price: "0",
        quantity: "2",
        is_prescription_required: "false",
      },
    ]);
  });
  it("keeps canonical brand/generic columns distinct and parses booleans and zero without AI", () => {
    expect(
      mapSmartTable([
        [
          "name",
          "brand_name",
          "generic_name",
          "cost_price",
          "quantity",
          "is_prescription_required",
        ],
        ["Product", "Brand", "Generic", "0", 0, false],
      ]),
    ).toEqual([
      {
        name: "Product",
        brand_name: "Brand",
        generic_name: "Generic",
        cost_price: "0",
        quantity: "0",
        is_prescription_required: "false",
      },
    ]);
  });
  it("retains unknown expiry precision and falls back for ambiguous layouts", () => {
    expect(
      mapSmartTable([
        ["name", "sku", "expiry_date"],
        ["Product", "P", "11/2027"],
      ])?.[0]?.["expiry_date"],
    ).toBe("11/2027");
    expect(
      mapSmartTable([
        ["name", "quantity", "qty"],
        ["Product", 1, 2],
      ]),
    ).toBeNull();
  });
  it("does not convert ambiguous medicine suffixes or inferred ingredients into verified attributes", () => {
    const source = productProposalSchema.parse({
      existing_product_id: null,
      source_name: "Medicine 80H (30s)",
      name: "Medicine",
      sku: null,
      generic_name: "Guessed ingredient",
      brand_name: null,
      dosage_form: null,
      strength: "80H",
      unit_of_measurement: "box",
      packaging: "Box of 30 tablets",
      category_name: null,
      quantity: 2,
      cost_price: 100,
      selling_price: null,
      batch_number: null,
      expiry_date: null,
      source_refs: ["p1"],
      suggested_fields: ["generic_name", "strength", "packaging"],
      issues: [],
    });
    const result = reviewSmartProposals([source])[0]!;
    expect(result).toMatchObject({
      strength: null,
      generic_name: null,
      packaging: null,
      quantity: 2,
      cost_price: 100,
    });
    expect(result.issues.join(" ")).toContain("80H");
    expect(source.strength).toBe("80H");
  });
});
