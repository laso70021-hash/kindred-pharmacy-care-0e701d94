import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { WorkspaceService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { cardCls, errorText, Field, inputCls } from "./ws-ui";

export function BusinessDayReport({ ws, branch }: { ws: Workspace; branch: string }) {
  const [day, setDay] = useState("");
  const [calendar, setCalendar] = useState(false);
  const report = useQuery({
    queryKey: ["business-day", ws.id, branch, day, calendar],
    queryFn: () =>
      WorkspaceService.businessDaySummary(ws.id, day || null, branch || null, calendar),
    refetchInterval: 60_000,
  });
  const data = report.data;
  const format = (at: string, zone: string) =>
    new Date(at).toLocaleString("en-GB", {
      timeZone: zone,
      dateStyle: "medium",
      timeStyle: "short",
    });
  return (
    <section className={`${cardCls} p-5 space-y-3`}>
      <h2 className="font-black">Daily sales summary</h2>
      <Field label="Reporting period">
        <select
          className={inputCls}
          value={calendar ? "calendar" : "business"}
          onChange={(e) => {
            setCalendar(e.target.value === "calendar");
            setDay("");
          }}
        >
          <option value="business">Business day — owner cutoff</option>
          <option value="calendar">Calendar day — midnight to midnight</option>
        </select>
      </Field>
      <p className="text-xs text-slate-500">
        Uses the owner-configured reporting cutoff. Calendar-day analytics below are separate.
        Totals include recorded sales, including unpaid amounts; they are not cash received.
      </p>
      <Field label="Reporting date (blank uses current day for this period)">
        <input
          type="date"
          value={day}
          onChange={(e) => setDay(e.target.value)}
          className={inputCls}
        />
      </Field>
      {report.isLoading && <p>Loading business-day report…</p>}
      {report.error && <p role="alert">{errorText(report.error)}</p>}
      {data && (
        <>
          <p className="text-xs">
            {data.day} · From {format(data.start_at, data.timezone)} ({data.timezone}), inclusive,
            until {format(data.end_at, data.end_timezone)} ({data.end_timezone}), exclusive.{" "}
            {data.provisional ? "In progress — totals can change." : "Closed reporting period."}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              Recorded sales
              <strong className="block text-xl">TZS {data.sales.toLocaleString()}</strong>
            </div>
            <div>
              Transactions<strong className="block text-xl">{data.transactions}</strong>
            </div>
            <div>
              Discounts
              <strong className="block text-xl">TZS {data.discounts.toLocaleString()}</strong>
            </div>
            <div>
              Tax included<strong className="block text-xl">TZS {data.tax.toLocaleString()}</strong>
            </div>
          </div>
          {data.configuration_history
            .filter((c) => c.updated_at)
            .map((c) => (
              <p key={`${c.effective_day}:${c.updated_at}`} className="text-xs text-slate-500">
                Configuration effective {c.effective_day}: {c.turnover_time} · {c.timezone}
              </p>
            ))}
        </>
      )}
    </section>
  );
}
