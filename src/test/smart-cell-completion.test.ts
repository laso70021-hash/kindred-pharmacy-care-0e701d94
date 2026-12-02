import { describe, expect, it } from "vitest";
import { ENTRY_MODELS } from "@/lib/entry-model";
import { autofillInventoryRows, createInventorySkuAllocator } from "@/lib/inventory-import";
import {
  planCellCompletion,
  editCompletionRow,
  claimCompletions,
} from "@/lib/smart-cell-completion";
import type { TmdaCatalogue } from "@/lib/tmda-reference";
import snapshot from "@/data/tmda-medicines.json";
const catalogue: TmdaCatalogue = {
  version: 1,
  retrievedAt: "2026-12-02T00:00:00Z",
  medicines: [],
  publications: [],
  registryTotal: 0,
  coverageNote: "",
};

describe("Evidence-backed cells", () => {
  it("uses a current TMDA therapeutic group only when the business has that exact category", () => {
    const medicine = snapshot.medicines.find(
      (item) =>
        item.therapeuticGroup &&
        !/veterinary/i.test(item.classification) &&
        /^registered(?:\/|$)/i.test(item.registrationStatus) &&
        item.registrationValidUntil >= "2026-12-02",
    )!;
    expect(medicine).toBeDefined();
    const reference: TmdaCatalogue = { ...catalogue, medicines: [medicine] };
    const rows = [{ name: medicine.brand }];
    const refs = {
      category_name: [{ value: medicine.therapeuticGroup, label: medicine.therapeuticGroup }],
    };
    const result = planCellCompletion(rows, { rows, evidence: [] }, [], refs, reference, "MAIN");
    expect(result.rows[0]?.["category_name"]).toBe(medicine.therapeuticGroup);
    expect(result.hints[0]?.["category_name"]?.kind).toBe("filled");
    expect(
      planCellCompletion(rows, { rows, evidence: [] }, [], {}, reference, "MAIN").rows[0]?.[
        "category_name"
      ],
    ).toBeFalsy();
  });
  it("fills written strength and form, preserves zero and leaves batch facts unavailable", () => {
    const originals = [
      {
        name: "Amoxicillin 500 mg capsules",
        cost_price: "0",
        quantity: "0",
        generic_name: "User supplied name",
      },
    ];
    const proposed = autofillInventoryRows(originals, [], {}, createInventorySkuAllocator([]));
    const result = planCellCompletion(originals, proposed, [], {}, catalogue, "MAIN");
    expect(result.rows[0]).toMatchObject({
      strength: "500 mg",
      dosage_form: "Capsule",
      generic_name: "User supplied name",
      cost_price: "0",
      quantity: "0",
    });
    expect(result.hints[0]?.["packaging"]?.reason).toBe("Pack size unavailable");
    expect(result.hints[0]?.["expiry_date"]?.reason).toBe("Batch expiry unavailable");
    for (const field of ENTRY_MODELS.products.fields)
      expect(result.hints[0]?.[field.key]).toBeDefined();
    expect(result.rows[0]?.["expiry_date"]).toBeFalsy();
  });
  it("keeps uncertain AI suggestions out of actual values and import rows", () => {
    const result = planCellCompletion(
      [{ name: "Unresolved product" }],
      {
        rows: [
          { name: "Unresolved product", category_name: "Antibiotics", expiry_date: "2030-01-01" },
        ],
        evidence: [
          {
            row: 2,
            field: "category_name",
            original: "",
            value: "Antibiotics",
            source: "AI selection from authorized categories; review required",
          },
          {
            row: 2,
            field: "expiry_date",
            original: "",
            value: "2030-01-01",
            source: "TMDA exact medicine record",
          },
        ],
      },
      [],
      { category_name: [{ value: "Antibiotics", label: "Antibiotics" }] },
      catalogue,
      "MAIN",
    );
    expect(result.hints[0]?.["category_name"]).toMatchObject({
      kind: "suggested",
      candidates: ["Antibiotics"],
    });
    expect(result.rows[0]).not.toHaveProperty("category_name");
    expect(result.rows[0]).not.toHaveProperty("expiry_date");
    expect(result.evidence.map((item) => item.field)).toEqual(["branch_code"]);
  });
  it("requires the entire row identity to agree with an inventory match", () => {
    const products = [
      { id: "p1", name: "Different medicine", sku: "SAME", generic_name: "Wrong ingredient" },
    ];
    const result = planCellCompletion(
      [{ name: "New medicine", sku: "SAME" }],
      {
        rows: [
          {
            name: "New medicine",
            sku: "SAME",
            generic_name: "Wrong ingredient",
            description: "Contaminated summary",
          },
        ],
        evidence: [
          {
            row: 2,
            field: "generic_name",
            original: "",
            value: "Wrong ingredient",
            source: "Inventory p1",
          },
          {
            row: 2,
            field: "description",
            original: "",
            value: "Contaminated summary",
            source: "Summary of document and verified inventory fields only",
          },
        ],
      },
      products,
      {},
      catalogue,
      "MAIN",
    );
    expect(result.rows[0]?.["generic_name"]).toBeFalsy();
    expect(result.rows[0]?.["description"]).toBeFalsy();
    expect(result.hints[0]?.["generic_name"]?.kind).toBe("suggested");
  });
  it("invalidates only automatic dependent cells and promotes manual edits to protected values", () => {
    const owned = claimCompletions({}, [
      { row: 2, field: "strength", original: "", value: "500 mg", source: "verified" },
      { row: 2, field: "generic_name", original: "", value: "Old ingredient", source: "verified" },
    ]);
    const row = {
      name: "Old product",
      strength: "500 mg",
      generic_name: "Old ingredient",
      dosage_form: "User form",
      cost_price: "0",
      quantity: "0",
      expiry_date: "2028-01-01",
    };
    const edited = editCompletionRow(row, 0, "name", "New product", owned);
    expect(edited.row).toMatchObject({
      name: "New product",
      strength: "",
      generic_name: "",
      dosage_form: "User form",
      cost_price: "0",
      quantity: "0",
      expiry_date: "2028-01-01",
    });
    const manual = editCompletionRow(row, 0, "strength", "500 mg", owned);
    expect(
      editCompletionRow(manual.row, 0, "name", "New product", manual.owned).row["strength"],
    ).toBe("500 mg");
  });
});
