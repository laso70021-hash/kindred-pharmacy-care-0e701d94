import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { CloudHikeClient } from "@/lib/cloudhike-client.types";
import { requireCloudHikeAuth } from "@/lib/cloudhike-auth-middleware";
import {
  calculateIntelligence,
  REPORT_THEMES,
  type IntelligenceSource,
  type IntelligenceFilters,
} from "./sales-intelligence";

const filters = z
  .object({
    starts_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    ends_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    branch_id: z.string().uuid().nullable().optional(),
    employee_ids: z.array(z.string().uuid()).max(200).optional(),
    shift_ids: z.array(z.string().uuid()).max(200).optional(),
    category_ids: z.array(z.string().max(80)).max(200).optional(),
    product_groups: z.array(z.string().max(150)).max(200).optional(),
    channels: z.array(z.string().max(40)).max(20).optional(),
    grouping: z.enum(["auto", "hour", "day", "week", "month", "quarter", "year"]).optional(),
    ranking_metric: z
      .enum([
        "revenue",
        "transactions",
        "amp",
        "atv",
        "units",
        "revenue_per_hour",
        "target_achievement",
        "profit",
      ])
      .optional(),
    starts_at: z.string().datetime().optional(),
    ends_at: z.string().datetime().optional(),
  })
  .strict();
export interface IntelligenceDocument {
  id: string;
  theme: (typeof REPORT_THEMES)[number];
  kind: "sales-ranking" | "employee" | "shift" | "targets";
  filters: IntelligenceFilters;
  source: IntelligenceSource;
  report: ReturnType<typeof calculateIntelligence>;
}
type RecordData = Omit<IntelligenceDocument, "report">;
function calculate(data: RecordData): IntelligenceDocument {
  return { ...data, report: calculateIntelligence(data.source, data.filters) };
}

/** Caller-authenticated SQL scope and one deterministic server calculation engine. No service key. */
export const generateIntelligenceReport = createServerFn({ method: "POST" })
  .middleware([requireCloudHikeAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        pharmacyId: z.string().uuid(),
        filters,
        theme: z.enum(REPORT_THEMES),
        kind: z.enum(["sales-ranking", "employee", "shift", "targets"]),
        requestId: z.string().uuid(),
      })
      .strict()
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: document, error } = await (context.cloudhike as CloudHikeClient).rpc(
      "create_intelligence_report",
      {
        _pharmacy: data.pharmacyId,
        _filters: data.filters,
        _theme: data.theme,
        _kind: data.kind,
        _request: data.requestId,
      },
    );
    if (error) throw new Error(error.message);
    return calculate(document as RecordData);
  });
export const loadIntelligenceReport = createServerFn({ method: "POST" })
  .middleware([requireCloudHikeAuth])
  .inputValidator((input: unknown) =>
    z
      .object({ id: z.string().uuid(), export: z.boolean().default(false) })
      .strict()
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: document, error } = await (context.cloudhike as CloudHikeClient).rpc(
      data.export ? "get_intelligence_report_export" : "get_intelligence_report",
      { _id: data.id },
    );
    if (error) throw new Error(error.message);
    return calculate(document as RecordData);
  });

export interface ArchivedIntelligenceReport {
  id: string;
  kind: IntelligenceDocument["kind"];
  theme: IntelligenceDocument["theme"];
  filters: IntelligenceFilters;
  created_at: string;
}

/** Metadata only. RLS and the authenticated creator constrain archive discovery. */
export const listIntelligenceReports = createServerFn({ method: "POST" })
  .middleware([requireCloudHikeAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        pharmacyId: z.string().uuid(),
        offset: z.number().int().min(0).max(10000).default(0),
      })
      .strict()
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await (context.cloudhike as CloudHikeClient)
      .from("generated_business_reports")
      .select("id,kind,theme,filters,created_at")
      .eq("pharmacy_id", data.pharmacyId)
      .eq("created_by", context.userId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(data.offset, data.offset + 24);
    if (error) throw new Error(error.message);
    return (rows ?? []) as ArchivedIntelligenceReport[];
  });
