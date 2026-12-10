import { supplierInvoiceBalance } from "@/lib/supplier-sales";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SupplierSalesService, type WholesaleOrder } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { formatNumber } from "@/lib/utils";
import { DocView } from "./DocumentsTab";
import { SupplierPaymentReceipt } from "./SupplierPaymentReceipt";
import { errorText, ghostBtn, primaryBtn } from "./ws-ui";

export function SupplierSaleOrderPanel({
  ws,
  order,
  side,
  disabled,
  onDone,
}: {
  ws: Workspace;
  order: WholesaleOrder;
  side: "buyer" | "supplier";
  disabled: boolean;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState(false);
  const [receipt, setReceipt] = useState<string>();
  const query = useQuery({
    queryKey: ["supplier-sale-order", order.id, ws.id, order.revision, ws.access?.revision],
    queryFn: () => SupplierSalesService.summary(order.id),
    refetchInterval: 15000,
  });
  const respond = async (accept: boolean) => {
    if (
      !window.confirm(
        accept
          ? "Approve this supplier invoice and its payment terms? Stock will be received separately after delivery."
          : "Decline this supplier proposal? Any money already paid requires a supplier refund review.",
      )
    )
      return;
    setBusy(true);
    try {
      await SupplierSalesService.respond(order.id, accept);
      await qc.invalidateQueries({ queryKey: ["supplier-sale-order", order.id] });
      toast.success(accept ? "Supplier proposal approved" : "Supplier proposal declined");
      onDone();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  if (query.isPending) return <p role="status">Loading supplier invoice…</p>;
  if (query.isError)
    return (
      <p role="alert">
        {errorText(query.error)}{" "}
        <button className={ghostBtn} onClick={() => void query.refetch()}>
          Reload invoice
        </button>
      </p>
    );
  const summary = query.data;
  if (!summary) return null;
  return (
    <section
      className="rounded-xl bg-blue-50 border border-blue-100 p-4 space-y-3"
      aria-label="Supplier sale invoice"
    >
      <h3 className="font-bold">
        {summary.kind === "credit" ? "Credit invoice" : "Cash invoice"} ·{" "}
        {summary.invoice.doc_number}
      </h3>
      <div className="flex flex-wrap gap-4 text-sm">
        <p>
          Invoice total <b>TZS {formatNumber(summary.invoice.total)}</b>
        </p>
        <p>
          Paid <b>TZS {formatNumber(summary.paid)}</b>
        </p>
        {!!summary.credited&&<p>Return credits <b>TZS {formatNumber(summary.credited)}</b></p>}
        <p>
          Balance <b>TZS {formatNumber(supplierInvoiceBalance(summary))}</b>
        </p>
        <p>
          Due <b>{summary.due_date}</b>
        </p>
      </div>
      {!summary.accepted && !["cancelled", "rejected"].includes(order.status) && (
        <p className="text-xs text-blue-900">
          Supplier-created proposal. Pharmacy approval is required before this purchase is accepted.
          Receiving remains a separate verified step.
        </p>
      )}
      <button className={ghostBtn} onClick={() => setView(true)}>
        View / print supplier invoice
      </button>
      <details>
        <summary className="font-bold text-xs">Payment history ({summary.payments.length})</summary>
        <ul className="text-sm mt-2 space-y-2">
          {summary.payments.map((p, i) => (
            <li key={i}>
              {new Date(p.paid_at).toLocaleString()} · {p.method} · TZS {formatNumber(p.amount)}
              {p.reference ? ` · ${p.reference}` : ""}
              {p.id && (
                <button className={ghostBtn} onClick={() => setReceipt(p.id)}>
                  Print payment receipt
                </button>
              )}
            </li>
          ))}
        </ul>
      </details>
      {side === "buyer" && order.status === "quoted" && (
        <div className="flex gap-2">
          <button
            className={primaryBtn}
            disabled={disabled || busy}
            onClick={() => void respond(true)}
          >
            {busy ? "Saving…" : "Approve invoice & payment terms"}
          </button>
          <button
            className={ghostBtn}
            disabled={disabled || busy}
            onClick={() => void respond(false)}
          >
            Decline proposal
          </button>
        </div>
      )}
      {["cancelled", "rejected"].includes(order.status) && summary.paid > 0 && (
        <p className="text-amber-900 text-sm">
          Payment history is preserved. Contact the supplier to resolve the refund; cancellation
          does not represent a completed refund.
        </p>
      )}
      {receipt && (
        <SupplierPaymentReceipt paymentId={receipt} onClose={() => setReceipt(undefined)} />
      )}
      {view && (
        <DocView
          ws={{ ...ws, id: order.supplier_id, name: order.supplier_name }}
          doc={{
            ...summary.invoice,
            payment_info: `${summary.invoice.payment_info ?? ""} · Paid TZS ${formatNumber(summary.paid)} · Balance TZS ${formatNumber(supplierInvoiceBalance(summary))}`,
          }}
          onClose={() => setView(false)}
        />
      )}
    </section>
  );
}
