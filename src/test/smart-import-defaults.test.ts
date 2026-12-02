import { describe, expect, it } from "vitest";
import { planCellCompletion } from "@/lib/smart-cell-completion";
import {
  formatImportDate,
  normalizeSmartImportDate,
  smartImportDefaultDate,
  threeYearsAfter,
} from "@/lib/smart-import-defaults";
import { validateSmartRows } from "@/lib/smart-import";
import type { EntryRow } from "@/lib/entry-model";
import type { TmdaCatalogue } from "@/lib/tmda-reference";
const catalogue: TmdaCatalogue = {
  version: 1,
  medicines: [],
  publications: [],
  registryTotal: 0,
  retrievedAt: "",
  coverageNote: "",
};
const complete = (row: EntryRow) =>
  planCellCompletion([row], { rows: [row], evidence: [] }, [], {}, catalogue, "PAM-STZ", {
    businessName: "Current Business",
    today: "2026-12-02",
  });
const valid = {
  name: "Source product",
  sku: "SOURCE",
  cost_price: "0",
  selling_price: "0",
  quantity: "1",
  unit_of_measurement: "box",
  min_stock_level: "0",
  is_active: "true",
  is_prescription_required: "true",
};
describe("Missing-cell business defaults", () => {
  it("copies the whole source name, uses branch/year, adds three years and uses the scoped business", () => {
    const result = complete(valid);
    expect(result.rows[0]).toMatchObject({
      generic_name: "Source product",
      brand_name: "Source product",
      batch_number: "PAM-STZ-26",
      expiry_date: "2029-12-02",
      supplier_name: "Current Business",
      cost_price: "0",
      selling_price: "0",
    });
    expect(result.evidence.filter((item) => item.field !== "branch_code")).toHaveLength(5);
    expect(
      result.evidence.every(
        (item) => item.source.includes("default") || item.field === "branch_code",
      ),
    ).toBe(true);
    expect(formatImportDate(result.rows[0]!["expiry_date"]!)).toBe("12/02/2029");
  });
  it("preserves all nonempty supplied cells including zero and invalid dates for review", () => {
    const row = {
      ...valid,
      generic_name: "Actual ingredient",
      brand_name: "Actual brand",
      batch_number: "0",
      expiry_date: "not a date",
      supplier_name: "Source supplier",
      quantity: "0",
    };
    expect(complete(row).rows[0]).toMatchObject(row);
    expect(complete(row).evidence.map((item) => item.field)).toEqual(["branch_code"]);
    expect(
      complete({ name: "Source product", generic_name: " ", brand_name: "\t" }).rows[0],
    ).toMatchObject({ generic_name: "Source product", brand_name: "Source product" });
  });
  it("does not manufacture product names or suppliers when scoped information is missing", () => {
    const result = planCellCompletion([{}], { rows: [{}], evidence: [] }, [], {}, catalogue, "", {
      businessName: "",
      today: "2026-12-02",
    });
    expect(result.rows[0]?.["generic_name"]).toBeFalsy();
    expect(result.rows[0]?.["brand_name"]).toBeFalsy();
    expect(result.rows[0]?.["supplier_name"]).toBeFalsy();
    expect(result.rows[0]?.["batch_number"]).toBeFalsy();
  });
  it("clamps leap days and follows the business timezone across year boundaries", () => {
    expect(threeYearsAfter("2028-02-29")).toBe("2031-02-28");
    expect(smartImportDefaultDate(new Date("2026-12-31T22:30:00Z"))).toBe("2027-01-01");
  });
  it("parses the explicitly requested US format without changing global date conventions", () => {
    expect(normalizeSmartImportDate("01/12/2029")).toBe("2029-01-12");
    expect(normalizeSmartImportDate("12/02/2029")).toBe("2029-12-02");
    expect(normalizeSmartImportDate("02/30/2029")).toBe("02/30/2029");
    expect(normalizeSmartImportDate("13/02/2029")).toBe("13/02/2029");
    expect(normalizeSmartImportDate("2029/1/12")).toBe("2029-01-12");
  });
  it("keeps a self-source name in notes without fabricating a supplier reference", () => {
    const row = complete(valid).rows[0]!;
    const result = validateSmartRows(
      [row],
      [],
      { supplier_name: [] },
      "PAM-STZ",
      "receive",
      "Current Business",
    );
    expect(result.issues).toEqual([]);
    expect(result.rows[0]?.["supplier_name"]).toBe("Current Business");
    expect(result.postingRows[0]?.["supplier_name"]).toBe("");
    expect(result.postingRows[0]?.["description"]).toContain(
      "Business stock source (configured default): Current Business",
    );
    const linked = validateSmartRows(
      [row],
      [],
      { supplier_name: [{ value: "Current Business", label: "Current Business" }] },
      "PAM-STZ",
      "receive",
      "Current Business",
    );
    expect(linked.postingRows[0]?.["supplier_name"]).toBe("Current Business");
    const unrelated = validateSmartRows(
      [{ ...row, supplier_name: "Another business" }],
      [],
      { supplier_name: [] },
      "PAM-STZ",
      "receive",
      "Current Business",
    );
    expect(unrelated.issues.some((issue) => issue.column === "supplier_name")).toBe(true);
  });
});
