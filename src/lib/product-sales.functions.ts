import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { IntelligenceSource } from "./sales-intelligence";
import { productSalesPeriod } from "./product-sales";
import { financialDashboard } from "./financial-dashboard";
import { comparativeReport, previousSalesPeriod } from "./report-comparison";

/** Read-only: use the existing authenticated reporting scope, without creating archived reports. */
export const loadProductSales = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        pharmacyId: z.string().uuid(),
        branchId: z.string().uuid().nullable(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        period: z.enum(["daily", "weekly", "monthly", "annual"]),
        shiftId: z.string().uuid().nullable(),
        export: z.boolean().default(false),
        compare: z.boolean().default(false),
        employeeId: z.string().uuid().nullable().default(null),
        selectedBranchId: z
          .union([z.string().uuid(), z.literal("unassigned")])
          .nullable()
          .default(null),
        selectedProductIds: z.array(z.string().min(1).max(300)).max(200).default([]),
        selectedBucket: z
          .string()
          .regex(/^(?:[0-2]\d:00|\d{4}-\d{2}(?:-\d{2})?)$/)
          .nullable()
          .default(null),
        search: z.string().max(200).default(""),
        top: z
          .union([z.literal(5), z.literal(10), z.literal(20)])
          .nullable()
          .default(null),
      })
      .strict()
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const db = context.supabase as SupabaseClient;
    const filters = { ...productSalesPeriod(data.date, data.period), branch_id: data.branchId };
    const { data: value, error } = await db.rpc("reporting_source", {
      _pharmacy: data.pharmacyId,
      _filters: filters,
      _kind: "analytics",
    });
    if (error) throw new Error(error.message);
    const source = value as IntelligenceSource | null;
    if (
      !source?.scope ||
      source.business.id !== data.pharmacyId ||
      !["pharmacy", "supplier"].includes(source.business.business_type)
    )
      throw new Error("Authorized pharmacy sales are required");
    const branches = source.scope.organization ? [null] : source.scope.branch_ids;
    if (!branches.length) throw new Error("Sales access denied");
    const checks = await Promise.all(
      branches.map(async (branch) => {
        const permissions = await Promise.all(
          ["sales.history", "prices.selling", "reports.export"].map(async (permission) => ({
            permission,
            ...(await db.rpc("has_business_permission", {
              _pharmacy: data.pharmacyId,
              _branch: branch,
              _permission: permission,
              _write: false,
            })),
          })),
        );
        return permissions;
      }),
    );
    let canExport = true;
    for (const permissions of checks)
      for (const result of permissions) {
        if (result.permission !== "reports.export" && (result.error || result.data !== true))
          throw new Error("Sales access denied");
        if (result.error) throw new Error(result.error.message);
        if (result.permission === "reports.export") canExport &&= result.data === true;
      }
    if (data.export && !canExport) throw new Error("Sales export access denied");
    if (data.shiftId && !source.shifts.some((shift) => shift.id === data.shiftId))
      throw new Error("Shift is outside the authorized reporting period");
    const finance = source.scope.organization
      ? await db.rpc("has_business_permission", {
          _pharmacy: data.pharmacyId,
          _branch: null,
          _permission: "reports.finance",
          _write: false,
        })
      : null;
    if (finance?.error) throw new Error(finance.error.message);
    const guarded = { ...source, expenses: finance?.data === true ? source.expenses : null };
    const selection = {
      employeeId: data.employeeId,
      branchId: data.selectedBranchId,
      productIds: data.selectedProductIds.length ? data.selectedProductIds : undefined,
      bucket: data.selectedBucket,
    };
    if (data.compare) {
      const prior = await db.rpc("reporting_source", {
        _pharmacy: data.pharmacyId,
        _filters: { ...previousSalesPeriod(data.date, data.period), branch_id: data.branchId },
        _kind: "analytics",
        _as_of: source.as_of,
      });
      if (prior.error) throw new Error(prior.error.message);
      const previous = prior.data as IntelligenceSource | null;
      if (
        !previous?.scope ||
        previous.business.id !== data.pharmacyId ||
        previous.business.business_type !== source.business.business_type ||
        previous.timezone !== source.timezone ||
        previous.scope.organization !== source.scope.organization ||
        JSON.stringify([...previous.scope.branch_ids].sort()) !==
          JSON.stringify([...source.scope.branch_ids].sort())
      )
        throw new Error("Reporting access changed. Refresh the report.");
      const profit = source.scope.profit && previous.scope.profit;
      const result = comparativeReport(
        { ...guarded, scope: { ...source.scope, profit } },
        {
          ...previous,
          scope: { ...previous.scope, profit },
          expenses: finance?.data === true ? previous.expenses : null,
        },
        { date: data.date, period: data.period, search: data.search, top: data.top, ...selection },
      );
      if (
        data.employeeId &&
        !result.insights.employees.some((employee) => employee.id === data.employeeId)
      )
        throw new Error("Employee is outside the authorized reporting scope");
      return { ...result.current, insights: result.insights, canExport };
    }
    return {
      insights: undefined,
      ...financialDashboard(guarded, data.period, data.shiftId, data.search, data.top, selection),
      canExport,
    };
  });
