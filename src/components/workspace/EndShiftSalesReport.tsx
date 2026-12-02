import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShiftService } from "@/lib/shift-service";

export function EndShiftSalesReport({
  shiftId,
  pharmacyId,
}: {
  shiftId: string;
  pharmacyId: string;
}) {
  const [retryError, setRetryError] = useState("");
  const [retrying, setRetrying] = useState(false);
  const report = useQuery({
    queryKey: ["shift", pharmacyId, "sales-report", shiftId],
    queryFn: () => ShiftService.endSalesReport(shiftId),
  });
  const money = (value: number) =>
    new Intl.NumberFormat("en-TZ", { maximumFractionDigits: 2 }).format(value);
  return (
    <section
      aria-label="End-of-Shift Sales Report"
      className="my-4 space-y-3 rounded-xl border border-slate-200 p-4"
    >
      <h2 className="font-bold">End-of-Shift Sales Report</h2>
      {retryError && <p role="alert">{retryError}</p>}
      {report.isLoading && <p role="status">Loading saved report…</p>}
      {(report.error || report.data?.status === "failed") && (
        <div role="alert">
          <p>{report.error instanceof Error ? report.error.message : report.data?.last_error}</p>
          <button
            disabled={retrying}
            className="mt-2 rounded-lg border px-3 py-2 text-blue-600"
            onClick={async () => {
              setRetrying(true);
              setRetryError("");
              try {
                await ShiftService.endSalesReport(shiftId, true);
                await report.refetch();
              } catch (error) {
                setRetryError(error instanceof Error ? error.message : "Report retry failed");
              } finally {
                setRetrying(false);
              }
            }}
          >
            {retrying ? "Retrying…" : "Retry report generation"}
          </button>
        </div>
      )}
      {report.data?.status === "ready" && (
        <>
          <p className="text-xs text-slate-500">
            Saved revision {report.data.revision}. Confirmed sales only. Regenerating a failed
            report does not reopen this shift or send messages.
          </p>
          <div className="flex flex-wrap gap-4 text-sm">
            <strong>{report.data.payload.summary.transactions} transactions</strong>
            <strong>Net sales: TZS {money(report.data.payload.summary.net)}</strong>
            <span>Discounts: TZS {money(report.data.payload.summary.discounts)}</span>
          </div>
          <div className="overflow-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr>
                  <th className="p-2">Product</th>
                  <th>Units</th>
                  <th>Sales before invoice discount (TZS)</th>
                </tr>
              </thead>
              <tbody>
                {report.data.payload.products.map((row) => (
                  <tr key={`${row.product_id}:${row.name}`} className="border-t">
                    <td className="p-2">{row.name}</td>
                    <td>{row.quantity}</td>
                    <td>{money(row.sales_before_invoice_discount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 className="font-semibold text-sm">Recorded payments</h3>
          {report.data.payload.payments.map((row) => (
            <div key={row.method} className="flex justify-between text-sm">
              <span>{row.method}</span>
              <span>TZS {money(row.amount)}</span>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
