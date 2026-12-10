import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SupplierSalesService } from "@/lib/pharmacy-service";
import { formatNumber } from "@/lib/utils";
import { BRAND } from "@/lib/brand";
import { Modal, errorText, ghostBtn, primaryBtn } from "./ws-ui";

export function SupplierPaymentReceipt({
  paymentId,
  onClose,
}: {
  paymentId: string;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<"a4" | "thermal">("a4");
  const query = useQuery({
    queryKey: ["supplier-payment-receipt", paymentId],
    queryFn: () => SupplierSalesService.receipt(paymentId),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const receipt = query.data;
  const print = () => {
    const style = document.createElement("style");
    style.textContent = `@page{size:${format === "thermal" ? "80mm auto" : "A4"};margin:${format === "thermal" ? "3mm" : "12mm"}}body *{visibility:hidden}#supplier-payment-print,#supplier-payment-print *{visibility:visible}#supplier-payment-print{position:absolute;left:0;top:0;width:${format === "thermal" ? "74mm" : "100%"}}`;
    document.head.appendChild(style);
    setTimeout(() => {
      window.print();
      style.remove();
    }, 50);
  };
  return (
    <Modal title="Payment receipt" contained onClose={onClose}>
      <div className="p-5 overflow-auto min-h-0">
        {query.isPending ? (
          <p role="status">Authorizing receipt…</p>
        ) : query.isError ? (
          <p role="alert">{errorText(query.error)}</p>
        ) : (
          receipt && (
            <div id="supplier-payment-print" className="space-y-4 text-sm">
              <div className="flex gap-3 items-center">
                <img src={BRAND.markUrl} alt="Afyadawa" className="w-10 h-10" />
                <div>
                  <h3 className="font-black text-lg">{receipt.issuer}</h3>
                  <b>Payment receipt</b>
                </div>
              </div>
              <p className="text-xs break-all">Payment ID: {receipt.payment.id}</p>
              <p>{new Date(receipt.payment.paid_at).toLocaleString()}</p>
              <p>
                Received from <b>{receipt.invoice.customer.name}</b>
              </p>
              <p>
                Invoice <b>{receipt.invoice.doc_number}</b> · {receipt.order_number}
              </p>
              <div className="border-y py-4 font-black text-xl">
                Paid TZS {formatNumber(receipt.payment.amount)}
              </div>
              <p>Method: {receipt.payment.method}</p>
              <p>Reference: {receipt.payment.reference || "Cash payment"}</p>
              <p>Invoice total: TZS {formatNumber(receipt.invoice.total)}</p>
              <p>Total payments recorded: TZS {formatNumber(receipt.paid)}</p>
              {["cancelled", "rejected"].includes(receipt.status) ? (
                <p>
                  Order {receipt.status}. Payment remains recorded; contact the supplier to resolve
                  any refund.
                </p>
              ) : (
                <p>
                  Current invoice balance at print time: TZS{" "}
                  {formatNumber(receipt.invoice.total - receipt.paid)}
                </p>
              )}
              <p className="text-xs text-slate-500">
                This receipt records this payment. Order approval, fulfillment and stock receiving
                are tracked separately.
              </p>
            </div>
          )
        )}
      </div>
      <div className="shrink-0 p-4 border-t flex flex-wrap items-center gap-2">
        <button className={format === "a4" ? primaryBtn : ghostBtn} onClick={() => setFormat("a4")}>
          A4
        </button>
        <button
          className={format === "thermal" ? primaryBtn : ghostBtn}
          onClick={() => setFormat("thermal")}
        >
          80mm thermal
        </button>
        <button className={primaryBtn} disabled={!receipt} onClick={print}>
          Print / PDF
        </button>
        <button className={`${ghostBtn} ml-auto`} onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
