import { operatingStatus } from '@/lib/business-hours';
import { useQuery } from "@tanstack/react-query";
import { useOnline } from "@/hooks/useOnline";
import { ShiftService } from "@/lib/shift-service";
import { businessDayKey } from "@/lib/shift-management";
import type { Workspace } from "@/lib/pharmacy-types";
import { cardCls, errorText, ghostBtn } from "./ws-ui";

export function LiveBranchMonitoring({ ws }: { ws: Workspace }) {
  const online = useOnline();
  const query = useQuery({
    queryKey: ["branch-monitor", ws.id],
    queryFn: () => ShiftService.snapshot(ws.id),
    refetchInterval: 15_000,
    enabled: online,
  });
  const snapshot = query.data;
  const stale = !online || query.isError || Date.now() - query.dataUpdatedAt > 45_000;
  const active =
    snapshot?.shifts.filter((s) => !s.ended_at && ["active", "on_break"].includes(s.status)) ?? [];
  const day = snapshot ? businessDayKey(snapshot.server_time, snapshot.rules.timezone) : "";
  const branches = snapshot?.branches ?? [];
  const withShift = branches.filter((b) => active.some((s) => s.branch_id === b.id)).length;
  const time = (s: string) =>
    new Date(s).toLocaleString("en-GB", {
      timeZone: snapshot?.rules.timezone,
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  return (
    <section className={`${cardCls} p-5 space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-black text-lg">Real-time business · Live branch monitoring</h2>
          <p className="text-xs text-slate-500">
            Updates every 15 seconds while online. Sales shown are linked to visible shifts for
            today in the business timezone.
          </p>
        </div>
        <button
          className={ghostBtn}
          disabled={!online || query.isFetching}
          onClick={() => void query.refetch()}
        >
          Refresh now
        </button>
      </div>
      {query.isLoading && <p>Loading branch activity…</p>}
      {query.error && <p role="alert">{errorText(query.error)}</p>}
      {snapshot && (
        <>
          <p role="status" className={`text-xs ${stale ? "text-amber-700" : "text-emerald-700"}`}>
            {stale ? "Offline or stale — showing last available snapshot" : "Connected"} · Updated{" "}
            {time(snapshot.server_time)} · {snapshot.rules.timezone}
          </p>
          <div className="grid grid-cols-3 gap-3 text-sm">
            <div>
              Total branches <strong className="block text-2xl">{branches.length}</strong>
            </div>
            <div>
              With open shifts{" "}
              <strong className="block text-2xl text-emerald-600">{withShift}</strong>
            </div>
            <div>
              No open shift{" "}
              <strong className="block text-2xl">{branches.length - withShift}</strong>
            </div>
          </div>
          {branches.map((b) => {
            const team = active.filter((s) => s.branch_id === b.id);
            const sales = snapshot.shifts
              .filter((s) => s.branch_id === b.id)
              .reduce(
                (sum, s) =>
                  sum +
                  s.daily_sales.filter((d) => d.day === day).reduce((n, d) => n + Number(d.net), 0),
                0,
              );
            return (
              <div key={b.id} className="border-t pt-4 space-y-2">
                <div className="flex flex-wrap justify-between gap-2">
                  <h3 className="font-bold">
                    {b.name} · {operatingStatus(Date.parse(snapshot.server_time),snapshot.rules,b.id).label}
                    {!b.is_active && " · Closed branch"}
                  </h3>
                  <span
                    className={
                      team.length ? "text-emerald-700 text-xs font-bold" : "text-slate-500 text-xs"
                    }
                  >
                    {team.length
                      ? `${team.length} open shift${team.length === 1 ? "" : "s"}`
                      : "No active staff shift"}
                  </span>
                </div>
                <p className="text-sm font-bold">
                  Today’s shift sales: TZS {sales.toLocaleString()}
                </p>
                {team.map((s) => (
                  <div key={s.id} className="text-sm text-slate-600">
                    <strong>{s.employee_name || "Unresolved employee"}</strong> ·{" "}
                    {s.status === "on_break" ? "On break" : "On shift"} · Started{" "}
                    {time(s.started_at)}
                    {s.requires_review && (
                      <span className="text-amber-700"> · Requires review</span>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
          {!branches.length && <p>No accessible branches yet.</p>}
          {active.some((s) => !s.branch_id) && (
            <p className="text-amber-700 text-xs">
              There are open shifts without an assigned branch. Review them in Shifts.
            </p>
          )}
          <p className="text-xs text-slate-500">
            Most recent 500 visible shifts. Open shifts indicate recorded shift state, not proof of
            attendance. Use sales reports for complete business totals.
          </p>
        </>
      )}
    </section>
  );
}
