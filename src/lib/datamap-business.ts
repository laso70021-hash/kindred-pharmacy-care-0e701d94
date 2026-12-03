import { z } from "zod";
import { Temporal } from "@js-temporal/polyfill";

export const BUSINESS_DOCUMENT_TYPES = [
  "sales_report",
  "stock_valuation",
  "financial_report",
  "inventory",
  "purchase_order",
  "invoice",
  "expense",
  "prescription",
  "employee_document",
  "other",
] as const;
export const DOCUMENT_PROCESSING_LABELS = {
  uploaded: "Uploaded",
  analyzing: "Analyzing",
  classified: "Successfully classified",
  review: "Ready for review",
  missing_information: "Missing required information",
  duplicate: "Duplicate detected",
  destination_recommended: "Destination recommended",
  permission_restricted: "Permission restricted",
  saved: "Saved successfully",
  unsupported: "Unsupported document",
  failed: "Processing failed",
} as const;
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    try {
      Temporal.PlainDate.from(value);
      return true;
    } catch {
      return false;
    }
  })
  .nullable();
const number = z.number().finite().min(-1e15).max(1e15).nullable();
export const businessDocumentAnalysis = z
  .object({
    document_type: z.enum(BUSINESS_DOCUMENT_TYPES),
    purpose: z.string().max(1500),
    summary: z.string().max(4000),
    reporting_period: z.object({ starts_on: date, ends_on: date }).strict(),
    branch_name: z.string().max(300).nullable(),
    currency: z.string().max(20).nullable(),
    revenue: number,
    order_count: z.number().int().min(0).max(1e9).nullable(),
    revenue_basis: z.enum([
      "net_sales_excluding_tax",
      "total_including_tax",
      "gross_sales",
      "unknown",
    ]),
    records: z
      .array(
        z
          .object({
            section: z.string().max(200),
            fields: z
              .array(
                z
                  .object({
                    key: z.string().min(1).max(120),
                    value: z.string().max(10000).nullable(),
                  })
                  .strict(),
              )
              .max(100),
            source_refs: z.array(z.string().max(150)).min(1).max(100),
          })
          .strict(),
      )
      .max(5000),
    mappings: z
      .array(
        z
          .object({
            source_key: z.string().max(120),
            target_table: z
              .enum([
                "products",
                "inventory_batches",
                "purchase_orders",
                "expenses",
                "prescriptions",
                "business_documents",
                "datamap_business_reports",
                "pharmacy_memberships",
              ])
              .nullable(),
            target_column: z.string().max(120).nullable(),
            reason: z.string().max(500),
          })
          .strict(),
      )
      .max(500)
      .default([]),
    warnings: z.array(z.string().max(500)).max(50),
    accounted_sources: z.array(z.string().max(150)).max(20000),
  })
  .strict();
export type BusinessDocumentAnalysis = z.infer<typeof businessDocumentAnalysis>;
export type BusinessDocumentStatus = keyof typeof DOCUMENT_PROCESSING_LABELS;
export type BusinessSchema = Record<string, { name: string; type: string; nullable: boolean }[]>;
export interface BusinessInspection {
  duplicate: { id: string; file_name: string } | null;
  overlaps: { id: string; file_name: string; starts_on: string; ends_on: string }[];
  overlapCount: number;
  destination: { label: string; tab: string; table: string };
  schema: BusinessSchema;
  reason: string | null;
  comparison: null | {
    recordedRevenue: number;
    reportedRevenue: number | null;
    revenueDifference: number | null;
    recordedTransactions: number;
    reportedOrders: number | null;
    orderDifference: number | null;
    timezone: string;
    asOf: string;
    employees: { id: string | null; name: string; sales: number; transactions: number }[];
  };
}

export const BUSINESS_DESTINATIONS = {
  sales_report: {
    label: "Sales Performance Reports",
    tab: "sales-reports/overview",
    table: "datamap_business_reports",
  },
  stock_valuation: {
    label: "Inventory valuation reports",
    tab: "inventory",
    table: "datamap_business_reports",
  },
  financial_report: {
    label: "Financial reports",
    tab: "sales-reports/profit-loss",
    table: "datamap_business_reports",
  },
  inventory: { label: "Inventory — review before import", tab: "inventory", table: "products" },
  purchase_order: {
    label: "Purchase orders — review before creating an order",
    tab: "orders",
    table: "purchase_orders",
  },
  invoice: { label: "Documents", tab: "documents", table: "business_documents" },
  expense: { label: "Expenses — review before posting", tab: "expenses", table: "expenses" },
  prescription: { label: "Prescription document review", tab: "smart-doc", table: "prescriptions" },
  employee_document: { label: "Staff documents", tab: "staff", table: "pharmacy_memberships" },
  other: { label: "Business documents", tab: "documents", table: "datamap_business_reports" },
} as const;

export function validateBusinessAnalysis(value: unknown, refs: Set<string>) {
  const analysis = businessDocumentAnalysis.parse(value);
  const used = new Set([
    ...analysis.accounted_sources,
    ...analysis.records.flatMap((row) => row.source_refs),
  ]);
  if ([...used].some((ref) => !refs.has(ref)))
    throw new Error("The analysis references another document section");
  if ([...refs].some((ref) => !used.has(ref)))
    throw new Error("The analysis omitted source rows; review the section again");
  if (
    analysis.reporting_period.starts_on &&
    analysis.reporting_period.ends_on &&
    analysis.reporting_period.starts_on > analysis.reporting_period.ends_on
  )
    throw new Error("The extracted reporting period ends before it starts");
  return analysis;
}

/** Section totals remain separate until reviewed: repeating PDF headers must not add revenue. */
export function combineBusinessSections(
  sections: BusinessDocumentAnalysis[],
): BusinessDocumentAnalysis {
  if (!sections.length) throw new Error("Analyze at least one document section");
  const first = sections[0]!;
  const unique = <T>(values: T[]) => [
    ...new Set(values.filter((v) => v !== null && v !== undefined)),
  ];
  const revenues = unique(sections.map((s) => s.revenue));
  const counts = unique(sections.map((s) => s.order_count));
  const starts = unique(sections.map((s) => s.reporting_period.starts_on));
  const ends = unique(sections.map((s) => s.reporting_period.ends_on));
  const conflict = revenues.length > 1 || counts.length > 1 || starts.length > 1 || ends.length > 1;
  const report =
    sections.find((s) => s.document_type === "sales_report") ??
    sections.find((s) => s.document_type === "financial_report") ??
    first;
  return {
    ...report,
    summary: sections
      .map((s) => s.summary)
      .join("\n")
      .slice(0, 4000),
    revenue: revenues.length === 1 ? revenues[0]! : null,
    order_count: counts.length === 1 ? counts[0]! : null,
    reporting_period: {
      starts_on: starts.length === 1 ? starts[0]! : null,
      ends_on: ends.length === 1 ? ends[0]! : null,
    },
    records: sections.flatMap((s) => s.records),
    accounted_sources: unique(sections.flatMap((s) => s.accounted_sources)),
    mappings: [
      ...new Map(
        sections
          .flatMap((s) => s.mappings ?? [])
          .map((mapping) => [
            JSON.stringify([mapping.source_key, mapping.target_table, mapping.target_column]),
            mapping,
          ]),
      ).values(),
    ],
    warnings: [
      ...new Set([
        ...sections.flatMap((s) => s.warnings),
        ...(conflict
          ? [
              "Section totals or periods disagree. Review the source; no totals were added or inferred.",
            ]
          : []),
      ]),
    ].slice(0, 50),
  };
}

export function verifyBusinessMappings(
  analysis: BusinessDocumentAnalysis,
  schema: BusinessSchema,
): BusinessDocumentAnalysis {
  const aggregate = ["sales_report", "financial_report", "stock_valuation"].includes(
    analysis.document_type,
  );
  return {
    ...analysis,
    mappings: analysis.mappings.map((mapping) =>
      mapping.target_table &&
      mapping.target_column &&
      (!aggregate || mapping.target_table === "datamap_business_reports") &&
      schema[mapping.target_table]?.some((column) => column.name === mapping.target_column)
        ? mapping
        : {
            ...mapping,
            target_table: null,
            target_column: null,
            reason:
              `No safe verified destination column. Aggregate report values remain in the historical document; they cannot become operational rows. ${mapping.reason}`.slice(
                0,
                500,
              ),
          },
    ),
  };
}

export function businessDocumentCsv(analysis: BusinessDocumentAnalysis) {
  const cell = (s: string) => `"${(/^[\s]*[=+@-]/.test(s) ? "'" + s : s).replaceAll('"', '""')}"`;
  const rows = [
    ["Section", "Field", "Value", "Source references"],
    ...analysis.records.flatMap((row) =>
      row.fields.map((field) => [
        row.section,
        field.key,
        field.value ?? "",
        row.source_refs.join(" · "),
      ]),
    ),
  ];
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
