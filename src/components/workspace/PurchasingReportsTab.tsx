import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Eye } from "lucide-react";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { SupplierPurchasingService, WholesaleService } from "@/lib/pharmacy-service";
import { filterByRange, type DateRange } from "@/lib/date-range";
import { hasPermission } from "@/lib/access";
import { toCsv } from "@/lib/analytics";
import type { Workspace } from "@/lib/pharmacy-types";
import { formatNumber, formatDateDeterministic } from "@/lib/utils";
import { DateRangeFilter } from "@/components/dashboard/DateRangeFilter";
import { InventoryBranchSelect } from "./InventoryBranchSelect";
import { cardCls, Empty, Modal, SectionHeader, errorText, ghostBtn, inputCls } from "./ws-ui";
interface ReportRow {
  id: string;
  number: string;
  supplier: string;
  date: string;
  status: string;
  total: number;
  items: { name: string; quantity: number; amount: number }[];
}
export function PurchasingReportsTab({
  ws,
  range,
  onRangeChange,
}: {
  ws: Workspace;
  range: DateRange | null;
  onRangeChange: (r: DateRange | null) => void;
}) {
  const scope = useInventoryScope(ws, true, false),
    [preview, setPreview] = useState<ReportRow | null>(null);
  const query = useQuery({
    queryKey: scope.key("purchasing-report", scope.branch),
    enabled: scope.ready && !!scope.branch,
    queryFn: async (): Promise<ReportRow[]> => {
      if (ws.business_type === "supplier") {
        const data = await SupplierPurchasingService.snapshot(ws.id, scope.branch);
        return data.receipts.map((r) => ({
          id: r.id,
          number: r.number,
          supplier: r.supplier,
          date: r.received_date,
          status: r.status,
          total: r.items.reduce((n, i) => n + i.quantity * i.unit_cost, 0) * (1 + r.tax_rate / 100),
          items: r.items.map((i) => ({
            name: i.name,
            quantity: i.quantity,
            amount: i.quantity * i.unit_cost,
          })),
        }));
      }
      const orders = await WholesaleService.orders(ws.id, "buyer", scope.branch);
      return orders.map((o) => ({
        id: o.id,
        number: o.order_number,
        supplier: o.supplier_name,
        date: o.created_at,
        status: o.status,
        total: o.total_amount,
        items: o.items.map((i) => ({
          name: i.product_name,
          quantity: i.quantity,
          amount: i.total_price,
        })),
      }));
    },
  });
  const rows = filterByRange(query.data ?? [], (r) => r.date, range);
  const exportRows = () => {
    const blob = URL.createObjectURL(
      new Blob(
        [
          toCsv(
            rows.map((r) => ({
              Number: r.number,
              Supplier: r.supplier,
              Date: r.date,
              Status: r.status,
              Total: r.total,
            })),
          ),
        ],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    const a = document.createElement("a");
    a.href = blob;
    a.download = "purchasing-report.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(blob), 1000);
  };
  return (
    <div className="space-y-5">
      <SectionHeader
        title="Purchasing reports"
        subtitle={
          ws.business_type === "supplier"
            ? "Recorded goods receipts by branch and date. Reversed receipts retain their status; the amount is the original gross receipt value."
            : "Marketplace purchase orders by branch and date. Order values are commitments; delivery and payment status are shown separately in the original order."
        }
        action={
          hasPermission(ws, "reports.export", scope.branch || null) && (
            <button className={ghostBtn} disabled={!rows.length} onClick={exportRows}>
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          )
        }
      />
      <div className="flex flex-wrap gap-3">
        <InventoryBranchSelect
          branches={scope.branches}
          value={scope.branch}
          onChange={scope.setBranch}
          allowAll={false}
          className={`${inputCls} sm:max-w-xs`}
        />
        <DateRangeFilter value={range} onChange={onRangeChange} />
      </div>
      {query.error ? (
        <p role="alert">{errorText(query.error)}</p>
      ) : !scope.branch ? (
        <Empty>Choose an assigned branch.</Empty>
      ) : query.isPending ? (
        <Empty>Loading purchasing report…</Empty>
      ) : (
        <div className={`${cardCls} overflow-auto`}>
          <table className="w-full min-w-[650px] text-xs text-left">
            <thead>
              <tr className="border-b text-slate-500">
                <th className="p-3">Number</th>
                <th>Supplier</th>
                <th>Date</th>
                <th>Status</th>
                <th>Gross value</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-slate-100">
                  <td className="p-3 font-bold">{r.number}</td>
                  <td>{r.supplier}</td>
                  <td>{formatDateDeterministic(r.date)}</td>
                  <td>{r.status}</td>
                  <td>TZS {formatNumber(r.total)}</td>
                  <td>
                    <button className={ghostBtn} onClick={() => setPreview(r)}>
                      <Eye className="h-3 w-3" />
                      Preview
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <Empty>No purchasing records in these dates.</Empty>}
        </div>
      )}
      {preview && (
        <Modal title="Purchasing report preview" onClose={() => setPreview(null)} contained>
          <div className="overflow-auto p-5 space-y-3 text-sm">
            <h4 className="font-bold">
              {preview.number} · {preview.supplier}
            </h4>
            <p>
              {formatDateDeterministic(preview.date)} · {preview.status}
            </p>
            {preview.items.map((i, index) => (
              <div key={index} className="flex justify-between gap-3 border-b py-2">
                <span>
                  {i.name} × {i.quantity}
                </span>
                <span>TZS {formatNumber(i.amount)}</span>
              </div>
            ))}
            <p className="font-bold">Gross value: TZS {formatNumber(preview.total)}</p>
          </div>
        </Modal>
      )}
    </div>
  );
}
