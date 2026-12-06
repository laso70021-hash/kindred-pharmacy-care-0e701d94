import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, RefreshCw } from "lucide-react";
import { getDashboardInsights } from "@/lib/dashboard-insights.functions";
import type { Workspace } from "@/lib/pharmacy-types";
import type { DashboardSpan } from "@/lib/business-dashboard";
import { hasCovloAccess } from "@/lib/access";
import { errorText } from "./ws-ui";

const labels = {
  stock: "Stock risk",
  payments: "Payments",
  margin: "Margin",
  staff: "Staff",
  orders: "Orders",
};
export function DashboardAIInsights({
  ws,
  ready = true,
  userId,
  branch,
  day,
  span,
  allowedTabs,
  onNavigate,
}: {
  ws: Workspace;
  ready?: boolean;
  userId: string;
  branch: string;
  day: string;
  span: DashboardSpan;
  allowedTabs: string[];
  onNavigate: (tab: string) => void;
}) {
  const generate = useServerFn(getDashboardInsights);
  const canUse = hasCovloAccess(ws) && (ws.role === 'admin' || ws.status === 'trial' || ws.status === 'active');
  const query = useQuery({
    queryKey: [
      "dashboard-ai-insights-v2",
      userId,
      ws.id,
      ws.role,
      ws.status,
      ws.access?.revision,
      branch,
      day,
      span,
    ],
    queryFn: () => generate({ data: { pharmacyId: ws.id, branchId: branch || null, day, span } }),
    enabled: canUse && ready,
    retry: false,
    staleTime: 15 * 60_000,
    gcTime: 60 * 60_000,
    refetchInterval: 15 * 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const destination = (action: string) => {
    const preferred: Record<string, string[]> = {
      inventory: ["inventory"],
      orders: ["orders"],
      payments: ["payments", "sales-reports"],
      staff: ["staff", "shifts"],
      restock: ["purchase-orders", "restock", "inventory"],
      reports: ["reports", "sales-reports"],
    };
    return preferred[action]?.find((tab) => allowedTabs.includes(tab));
  };
  return (
    <section className="bd-insights" aria-label="AI business insights">
      <div className="bd-insight-head">
        <div>
          <h2 className="flex items-center gap-2">
            <Sparkles size={15} />
            Period insights
          </h2>
          <p className="mt-1 text-[10px] text-slate-300">
            Covlo AI · selected reporting period + current authorized stock
          </p>
        </div>
        {canUse && query.isFetching && (
          <span role="status" className="flex items-center gap-2 text-xs text-slate-300">
            <RefreshCw size={12} className="animate-spin" />
            Analysing records…
          </span>
        )}
      </div>
      {!canUse && (
        <p className="text-xs text-slate-300">Business AI is unavailable for this account.</p>
      )}
      {canUse && !query.data && !query.error && (
        <p className="text-xs leading-6 text-slate-300">
          Covlo automatically analyses this business’s permitted records for the selected period.
          Insights refresh automatically while this dashboard is open.
        </p>
      )}
      {query.isError && (
        <p role="alert" className="text-xs text-amber-200">
          {errorText(query.error)} Insights will be checked again automatically.
        </p>
      )}
      {query.data && (
        <>
          <div className="bd-insight-grid">
            {query.data.cards.map((card, i) => {
              const target = destination(card.action);
              return (
                <article className="bd-insight" key={`${card.category}-${i}`}>
                  <span
                    className={`bd-pill ${card.category === "stock" ? "bd-pill-red" : card.category === "payments" ? "bd-pill-amber" : "bd-pill-blue"}`}
                  >
                    {labels[card.category].toUpperCase()}
                  </span>
                  <h3>{card.title}</h3>
                  <p>{card.detail}</p>
                  {target && (
                    <button onClick={() => onNavigate(target)}>{card.actionLabel} →</button>
                  )}
                </article>
              );
            })}
          </div>
          <p className="mt-3 text-[9px] text-slate-400">
            AI-generated ·{" "}
            {new Intl.DateTimeFormat("en-GB", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "Africa/Dar_es_Salaam",
            }).format(new Date(query.data.generatedAt))}{" "}
            · Verify recommendations before taking action.
          </p>
        </>
      )}
    </section>
  );
}
