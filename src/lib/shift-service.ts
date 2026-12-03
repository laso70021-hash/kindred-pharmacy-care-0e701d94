import { supabase as typed } from "@/integrations/supabase/client";
import { z } from "zod";
import { continuityRequest } from "./continuity";
import {
  summarizeShiftActivity,
  type Shift,
  type ShiftActivity,
  type ShiftSummary,
} from "./shifts";
import type { ShiftSnapshot, ShiftRules } from "./shift-management";
// Tables are newer than the generated types; keep the cast local to this file.
type DbResponse<T = unknown> = {
  data: T;
  error: { message: string } | null;
  count?: number | null;
};
type Query = PromiseLike<DbResponse> & {
  select: (columns?: string, options?: { count?: string; head?: boolean }) => Query;
  eq: (column: string, value: unknown) => Query;
  gte: (column: string, value: unknown) => Query;
  lte: (column: string, value: unknown) => Query;
  is: (column: string, value: null) => Query;
  order: (column: string, options?: { ascending?: boolean }) => Query;
  limit: (count: number) => Query;
  maybeSingle: () => Promise<DbResponse>;
};
const db = typed as unknown as {
  from: (table: string) => Query;
  rpc: (fn: string, args: Record<string, unknown>) => Promise<DbResponse>;
};
const ok = <T>(r: DbResponse<T>) => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};
async function prepareContinuityClose(shift?: string) {
  const { data } = await typed.auth.getSession();
  if (!data.session) return;
  await continuityRequest(
    "close-shift",
    { ...(shift ? { shiftId: shift } : {}), expectedUserId: data.session.user.id },
    data.session.access_token,
  );
}

const shiftSummarySchema = z.object({
  sales_count: z.number(),
  gross: z.number(),
  discounts: z.number(),
  net: z.number(),
  cash: z.number(),
  mobile: z.number(),
  card: z.number(),
  bank: z.number(),
  other: z.number(),
  refunds: z.number(),
  paid_outs: z.number(),
  drops: z.number(),
  opening_cash: z.number(),
  expected_cash: z.number(),
});

export const ShiftService = {
  async currentForSignOut(): Promise<{
    shift: Shift;
    business: string;
    business_type: "pharmacy" | "supplier";
    status: string;
  } | null> {
    return ok(await db.rpc("my_open_shift", {})) as {
      shift: Shift;
      business: string;
      business_type: "pharmacy" | "supplier";
      status: string;
    } | null;
  },
  async snapshot(pid: string, branch: string | null = null): Promise<ShiftSnapshot> {
    return ok(await db.rpc("shift_snapshot", { _pharmacy: pid, _branch: branch })) as ShiftSnapshot;
  },
  async rules(pid: string): Promise<ShiftRules> {
    return ok(await db.rpc("shift_rules", { _pharmacy: pid })) as ShiftRules;
  },
  async saveRules(pid: string, rules: ShiftRules) {
    ok(await db.rpc("save_shift_rules", { _pharmacy: pid, _rules: rules }));
  },
  async heartbeat(pid: string) {
    ok(await db.rpc("shift_heartbeat", { _pharmacy: pid }));
  },
  async timeMetrics(shift: string) {
    return ok(await db.rpc("shift_time_metrics", { _shift: shift })) as {
      confirmed_seconds: number;
      provisional_seconds: number;
      review_seconds: number;
      requires_review: boolean;
      worked_seconds: number;
      approved_overtime_seconds: number;
      unapproved_overtime_seconds: number;
    };
  },
  async extension(shift: string, minutes: number, note: string, approved: boolean) {
    ok(
      await db.rpc(approved ? "approve_shift_extension" : "request_shift_extension", {
        _shift: shift,
        _minutes: minutes,
        _note: note,
      }),
    );
  },
  async administrativeClose(shift: string, end: string, reason: string) {
    await prepareContinuityClose(shift);
    ok(await db.rpc("administratively_close_shift", { _shift: shift, _end: end, _reason: reason }));
  },
  async review(
    shift: string,
    decision: "approved" | "flagged" | "explanation_requested",
    note: string,
  ) {
    ok(await db.rpc("review_shift", { _shift: shift, _decision: decision, _note: note }));
  },
  async emailHistory(pid: string) {
    return ok(
      await db
        .from("shift_report_deliveries")
        .select("id,shift_id,revision,status,attempts,last_error,sent_at,created_at")
        .eq("pharmacy_id", pid)
        .order("created_at", { ascending: false })
        .limit(30),
    ) as {
      id: string;
      shift_id: string;
      revision: number;
      status: string;
      attempts: number;
      last_error: string | null;
      sent_at: string | null;
    }[];
  },
  async list(pid: string, fromIso?: string): Promise<Shift[]> {
    return (await this.snapshot(pid)).shifts.filter((row) => !fromIso || row.started_at >= fromIso);
  },
  async mine(pid: string, uid: string): Promise<Shift | null> {
    const mine = (await this.snapshot(pid)).mine;
    return mine?.user_id === uid ? mine : null;
  },
  async pendingHandover(pid: string, _uid: string): Promise<Shift | null> {
    const result = ok(await db.rpc("blind_shift_context", { _pharmacy: pid, _branch: null })) as {
      pending_handover: Shift | null;
    };
    return result.pending_handover;
  },
  async endSalesReport(shift: string, retry = false) {
    return ok(
      await db.rpc("end_shift_sales_report", { _shift: shift, _retry: retry }),
    ) as import("./shift-sales-report").SavedShiftSalesReport;
  },
  async blindClose(
    shift: string,
    amounts: { cash: number; mobile: number; card: number; bank: number },
    notes: string,
    request: string,
    to: string | null,
    handover: number | null,
  ) {
    await prepareContinuityClose(shift);
    return ok(
      await db.rpc("submit_blind_shift_close", {
        _shift: shift,
        _cash: amounts.cash,
        _mobile: amounts.mobile,
        _card: amounts.card,
        _bank: amounts.bank,
        _notes: notes,
        _request: request,
        _to: to,
        _handover_cash: handover,
      }),
    );
  },
  async reconciliation(shift: string) {
    return ok(await db.rpc("get_shift_reconciliation", { _shift: shift })) as
      import("./blind-reconciliation").Reconciliation | null;
  },
  async reviewReconciliation(
    shift: string,
    revision: number,
    decision: "approved" | "flagged",
    note: string,
  ) {
    return ok(
      await db.rpc("review_shift_reconciliation", {
        _shift: shift,
        _revision: revision,
        _decision: decision,
        _note: note,
      }),
    );
  },
  async handoverCandidates(shift: string) {
    return ok(await db.rpc("blind_handover_candidates", { _shift: shift })) as {
      user_id: string;
      full_name: string;
    }[];
  },
  async declaration(shift: string) {
    return ok(await db.rpc("my_shift_declaration", { _shift: shift })) as
      import("./blind-reconciliation").Declaration | null;
  },
  async act(
    pid: string,
    action: "start" | "break" | "resume" | "extend" | "end" | "transfer",
    o: { branch?: string | null; minutes?: number; to?: string; note?: string } = {},
  ) {
    if (["break", "end", "transfer"].includes(action)) await prepareContinuityClose();
    return ok(
      await db.rpc("shift_action", {
        _pharmacy: pid,
        _action: action,
        _branch: o.branch || null,
        _minutes: o.minutes ?? null,
        _to_user: o.to || null,
        _note: o.note || null,
      }),
    );
  },
  async start(
    pid: string,
    branch: string | null,
    minutes: number,
    openingCash = 0,
    drawer: string | null = null,
  ) {
    return ok(
      await db.rpc("manual_start_shift", {
        _pharmacy: pid,
        _branch: branch,
        _minutes: minutes,
        _opening_cash: openingCash,
        _drawer: drawer,
      }),
    );
  },
  async acceptHandover(shiftId: string, received: number, note: string, minutes: number) {
    return ok(
      await db.rpc("accept_handover", {
        _shift: shiftId,
        _received: received,
        _note: note,
        _minutes: minutes,
      }),
    );
  },
  async summary(shiftId: string): Promise<ShiftSummary> {
    return shiftSummarySchema.parse(ok(await db.rpc("shift_summary", { _shift: shiftId })));
  },
  async close(
    counted: number,
    o: { to?: string; note?: string; handoverCash?: number; handoverNotes?: string } = {},
    shiftId?: string,
  ) {
    await prepareContinuityClose(shiftId);
    return ok(
      await db.rpc(shiftId ? "close_shift_checked" : "close_shift", {
        ...(shiftId ? { _shift: shiftId } : {}),
        _counted: counted,
        _note: o.note ?? "",
        _to_user: o.to ?? null,
        _handover_cash: o.handoverCash ?? 0,
        _handover: o.handoverNotes ? { note: o.handoverNotes } : {},
      }),
    );
  },
  /** Branch the employee is assigned to (first of branch_ids, then branch_id, else main branch). */
  async assignedBranch(pid: string, uid: string): Promise<string | null> {
    const m = ok(
      await db
        .from("pharmacy_memberships")
        .select("branch_id, branch_ids")
        .eq("pharmacy_id", pid)
        .eq("user_id", uid)
        .maybeSingle(),
    ) as { branch_id: string | null; branch_ids: string[] | null } | null;
    if (m?.branch_ids?.length) return m.branch_ids[0] ?? null;
    if (m?.branch_id) return m.branch_id;
    const b = ok(
      await db
        .from("branches")
        .select("id")
        .eq("pharmacy_id", pid)
        .eq("is_main", true)
        .limit(1)
        .maybeSingle(),
    ) as { id: string } | null;
    return b?.id ?? null;
  },
  /** Work done by one employee during a shift window, from real records. */
  async activity(
    pid: string,
    uid: string,
    from: string,
    to: string | null,
    shiftId?: string,
  ): Promise<ShiftActivity> {
    if (shiftId)
      return ok(await db.rpc("shift_report_activity", { _shift: shiftId })) as ShiftActivity;
    const end = to ?? (await this.snapshot(pid)).server_time;
    const [s, rx, mv] = await Promise.all([
      db
        .from("sales")
        .select("total")
        .eq("pharmacy_id", pid)
        .eq("cashier_id", uid)
        .gte("created_at", from)
        .lte("created_at", end),
      db
        .from("prescriptions")
        .select("id", { count: "exact", head: true })
        .eq("pharmacy_id", pid)
        .eq("dispensed_by", uid)
        .gte("dispensed_at", from)
        .lte("dispensed_at", end),
      db
        .from("stock_movements")
        .select("id", { count: "exact", head: true })
        .eq("pharmacy_id", pid)
        .eq("created_by", uid)
        .gte("created_at", from)
        .lte("created_at", end),
    ]);
    const sales = (ok(s) as { total: number }[]) ?? [];
    const linked = shiftId
      ? (ok(
          await db
            .from("sales")
            .select("id", { count: "exact", head: true })
            .eq("pharmacy_id", pid)
            .eq("shift_id", shiftId),
        ) as { count?: number | null })
      : null;
    const linkedCount = linked?.count ?? sales.length;
    return summarizeShiftActivity(sales, linkedCount, rx.count ?? 0, mv.count ?? 0);
  },
};
