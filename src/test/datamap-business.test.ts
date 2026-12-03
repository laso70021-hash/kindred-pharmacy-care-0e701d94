import { describe, it, expect } from "vitest";
import {
  businessDocumentAnalysis,
  combineBusinessSections,
  validateBusinessAnalysis,
  verifyBusinessMappings,
  businessDocumentCsv,
  DOCUMENT_PROCESSING_LABELS,
  type BusinessDocumentAnalysis,
} from "@/lib/datamap-business";
const section = (overrides: Partial<BusinessDocumentAnalysis> = {}): BusinessDocumentAnalysis => ({
  document_type: "sales_report",
  purpose: "Sales performance",
  summary: "Period evidence",
  reporting_period: { starts_on: "2026-11-01", ends_on: "2026-11-30" },
  branch_name: null,
  currency: "TZS",
  revenue: 100,
  order_count: 2,
  revenue_basis: "net_sales_excluding_tax",
  records: [
    { section: "Sales channels", fields: [{ key: "Channel", value: "Cash" }], source_refs: ["p1"] },
  ],
  mappings: [],
  warnings: [],
  accounted_sources: ["p1"],
  ...overrides,
});
describe("universal business document extraction", () => {
  it("never accepts an invented destination column as a verified database mapping", () => {
    const result = verifyBusinessMappings(
      section({
        mappings: [
          {
            source_key: "Revenue",
            target_table: "datamap_business_reports",
            target_column: "invented_revenue",
            reason: "Proposed",
          },
        ],
      }),
      { datamap_business_reports: [{ name: "payload", type: "jsonb", nullable: false }] },
    );
    expect(result.mappings[0]?.target_column).toBeNull();
  });
  it("does not add repeated page totals or duplicate order-count headings", () => {
    const combined = combineBusinessSections([
      section(),
      section({ records: [], accounted_sources: ["p2"] }),
    ]);
    expect(combined.revenue).toBe(100);
    expect(combined.order_count).toBe(2);
    expect(combined.accounted_sources).toEqual(["p1", "p2"]);
  });
  it("retains conflicting section totals without inventing a document total", () => {
    const combined = combineBusinessSections([
      section(),
      section({ revenue: 200, order_count: 3 }),
    ]);
    expect(combined.revenue).toBeNull();
    expect(combined.order_count).toBeNull();
    expect(combined.warnings.join(" ")).toMatch(/disagree/);
  });
  it("keeps missing report dates unknown and rejects impossible dates", () => {
    expect(
      businessDocumentAnalysis.parse(
        section({ reporting_period: { starts_on: null, ends_on: null } }),
      ).reporting_period.starts_on,
    ).toBeNull();
    expect(() =>
      businessDocumentAnalysis.parse(
        section({ reporting_period: { starts_on: "2026-02-30", ends_on: "2026-03-01" } }),
      ),
    ).toThrow();
  });
  it("accounts for every source and rejects references from another document", () => {
    expect(() => validateBusinessAnalysis(section(), new Set(["p1", "p2"]))).toThrow(/omitted/);
    expect(() => validateBusinessAnalysis(section(), new Set(["different"]))).toThrow(
      /another document/,
    );
  });
  it("supports non-inventory business documents and exports values as safe CSV", () => {
    const analysis = section({
      document_type: "employee_document",
      revenue: null,
      records: [
        { section: "Staff", fields: [{ key: "Name", value: "=SUM(A1)" }], source_refs: ["p1"] },
      ],
    });
    expect(businessDocumentAnalysis.parse(analysis).document_type).toBe("employee_document");
    expect(businessDocumentCsv(analysis)).toContain("'=SUM(A1)");
    expect(Object.values(DOCUMENT_PROCESSING_LABELS)).toContain("Destination recommended");
  });
});
