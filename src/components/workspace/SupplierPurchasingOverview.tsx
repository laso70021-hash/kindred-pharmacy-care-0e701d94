import { useQuery } from "@tanstack/react-query";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { SupplierPurchasingService } from "@/lib/pharmacy-service";
import { hasPermission } from "@/lib/access";
import { purchaseTotals } from "@/lib/supplier-purchasing";
import type { Workspace } from "@/lib/pharmacy-types";
import { formatNumber } from "@/lib/utils";
export function SupplierPurchasingOverview({
  ws,
  start,
  end,
  from,
  to,
  onNavigate,
}: {
  ws: Workspace;
  start: string;
  end: string;
  from: string;
  to: string;
  onNavigate: (tab: string) => void;
}) {
  const scope = useInventoryScope(ws, false, false);
  const allowed =
    ws.business_type === "supplier" &&
    ["procurement.view", "prices.buying", "prices.selling"].every((p) =>
      hasPermission(ws, p, scope.branch || null),
    );
  const data = useQuery({
    queryKey: scope.key("supplier-purchasing", scope.branch),
    queryFn: () => SupplierPurchasingService.snapshot(ws.id, scope.branch),
    enabled: allowed && scope.ready && !!scope.branch,
    refetchInterval: 15000,
    retry: false,
  });
  if (!allowed) return null;
  const within = (at: string) =>
    Date.parse(at) >= Date.parse(start) && Date.parse(at) < Date.parse(end);
  const receipts = (data.data?.receipts ?? []).filter(
    (r) => r.status === "posted" && r.received_date >= from && r.received_date <= to,
  );
  const returns = (data.data?.returns ?? []).filter(
    (r) => r.status === "approved" && within(r.reviewed_at ?? r.created_at),
  );
  const pending = data.data?.orders.filter((o) => o.status === "pending").length ?? 0;
  const refunds = (data.data?.returns ?? [])
    .flatMap((r) => r.refunds)
    .filter((r) => within(r.at))
    .reduce((n, r) => n + r.amount, 0);
  const metrics = [
    {
      label: "Purchases received",
      value: `TZS ${formatNumber(receipts.reduce((n, r) => n + purchaseTotals(r.items, r.tax_rate).total, 0))}`,
      page: "goods-receiving",
      note: "Posted supplier invoices in this period",
    },
    {
      label: "Purchase return credits",
      value: `TZS ${formatNumber(returns.reduce((n, r) => n + r.credit, 0))}`,
      page: "purchase-returns",
      note: "Approved returns; original sales stay separate",
    },
    {
      label: "Supplier refunds received",
      value: `TZS ${formatNumber(refunds)}`,
      page: "purchase-returns",
      note: "Recorded money received in this period",
    },
    {
      label: "Purchases awaiting approval",
      value: String(pending),
      page: "purchase-orders",
      note: "Current pending orders across dates",
    },
  ];
  return (
    <section className="space-y-3" aria-label="Purchasing overview">
      <p className="bd-label">Purchasing & supplier returns</p>
      {!scope.branch ? (
        <p>Select a warehouse above to view its purchasing figures.</p>
      ) : data.isError ? (
        <p role="alert">
          Purchasing figures unavailable.{" "}
          <button className="bd-link" onClick={() => void data.refetch()}>
            Retry
          </button>
        </p>
      ) : (
        <div className="bd-kpis">
          {metrics.map((m) => (
            <button
              key={m.label}
              className="bd-card bd-kpi text-left"
              onClick={() => onNavigate(m.page)}
            >
              <span className="bd-kpi-title">{m.label}</span>
              <strong className="bd-value">{data.isPending ? "Loading…" : m.value}</strong>
              <span className="bd-note">{m.note}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
