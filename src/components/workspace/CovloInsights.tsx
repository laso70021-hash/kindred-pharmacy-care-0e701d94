import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import type { CovloInsight } from "@/lib/covlo-intelligence";
import { formatNumber } from "@/lib/utils";
export function CovloInsights({ data }: { data: CovloInsight }) {
  return (
    <details className="rounded-xl border border-blue-100 bg-blue-50/40 p-3 text-sm">
      <summary className="cursor-pointer font-bold text-blue-900">
        Recorded sales & forecast · current scope
      </summary>
      <p className="text-slate-600 mt-2">
        {data.complete
          ? "Recorded sales over the last 90 days. Revenue includes unpaid sales; it is not profit."
          : "Partial records only. Chart is not a full business total."}
      </p>
      <div className="h-44 mt-3" aria-label="Daily recorded revenue in Tanzanian shillings">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data.daily}>
            <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={30} />
            <YAxis width={65} tick={{ fontSize: 10 }} />
            <Tooltip cursor={false} formatter={(v) => `TZS ${formatNumber(Number(v))}`} />
            <Bar name="Revenue" dataKey="revenue" fill="#2563eb" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {data.forecast?.available ? (
        <div className="mt-3">
          <p className="font-bold">
            Next {data.forecast.horizonDays} days: TZS {formatNumber(data.forecast.expected)}
          </p>
          <p>
            Approximate range: TZS {formatNumber(data.forecast.lower)}–
            {formatNumber(data.forecast.upper)}
          </p>
          <p className="text-xs text-slate-500 mt-1">{data.forecast.method}</p>
        </div>
      ) : (
        <p className="mt-2 text-slate-600">{data.forecast?.reason || "Forecast unavailable."}</p>
      )}
    </details>
  );
}
