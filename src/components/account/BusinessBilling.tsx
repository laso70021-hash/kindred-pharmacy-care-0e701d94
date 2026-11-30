import { termLabel } from "@/lib/subscription-checkout";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PharmacyService } from "@/lib/pharmacy-service";
import { PaymentProofForm } from "@/components/registration/PaymentProofForm";
import { STATUS_LABELS, paymentMethodLabel } from "@/lib/billing";
import { formatNumber, formatDateDeterministic } from "@/lib/utils";
import { primaryBtn, ghostBtn } from "@/components/workspace/ws-ui";
export function BusinessBilling({ pharmacyId, userId }: { pharmacyId: string; userId: string }) {
  const [checkout, setCheckout] = useState(false),
    [error, setError] = useState("");
  const qc = useQueryClient();
  const business = useQuery({
    queryKey: ["owner-billing", pharmacyId, userId],
    queryFn: () => PharmacyService.ownerBilling(pharmacyId),
    refetchInterval: 30000,
  });
  const { data: plans = [] } = useQuery({
    queryKey: ["subscription-plans"],
    queryFn: () => PharmacyService.getPlans(),
  });
  const b = business.data;
  if (business.isPending) return <p>Loading billing…</p>;
  if (!b) return <p role="alert">{business.error?.message ?? "Business owner required"}</p>;
  const confirmed = b.payments.filter((p) => p.status === "confirmed"),
    pending = b.payments.filter((p) => p.status === "pending");
  const renewal = (plans.find((p) => p.id === b.plan_id)?.price_tzs_monthly ?? 0) * 12;
  const receipt = async (path: string) => {
    try {
      window.open(await PharmacyService.getReceiptUrl(path), "_blank", "noopener,noreferrer");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Receipt unavailable");
    }
  };
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black">Billing & Subscription</h1>
        <p className="text-sm text-slate-500">
          Manage {b.name}'s subscription and payment history.
        </p>
      </div>
      <section className="rounded-2xl border bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs uppercase text-slate-500">Current subscription</p>
          <h2 className="text-xl font-black">
            {b.plan_name}{" "}
            <span className="text-xs font-semibold rounded-full bg-blue-50 text-blue-700 px-2 py-1">
              {STATUS_LABELS[b.effective_status]}
            </span>
          </h2>
          <p className="text-sm">
            Renewal annual rate: {renewal ? `TZS ${formatNumber(renewal)}` : "Custom pricing"}
          </p>
          <p className="text-xs text-slate-500">
            Access ends:{" "}
            {formatDateDeterministic(
              (b.effective_status === "trial" ? b.trial_ends_at : b.subscription_ends_at) ?? "",
            ) || "Not set"}
          </p>
        </div>
        <button className={primaryBtn} onClick={() => setCheckout((v) => !v)}>
          {checkout ? "Close checkout" : "Make payment"}
        </button>
      </section>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ["Confirmed receipts", confirmed.length],
          [
            "Confirmed payments (TZS)",
            formatNumber(confirmed.reduce((n, p) => n + p.amount_tzs, 0)),
          ],
          ["Awaiting verification", pending.length],
          ["Rejected payments", b.payments.filter((p) => p.status === "rejected").length],
        ].map(([label, value]) => (
          <div key={label} className="bg-white p-5 rounded-xl border">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="text-xl font-black mt-3">{value}</p>
          </div>
        ))}
      </div>
      {checkout && (
        <section className="bg-white p-4 sm:p-6 rounded-2xl border">
          <PaymentProofForm
            key={b.id}
            userId={userId}
            pharmacyId={b.id}
            plans={plans}
            currentPlanSlug={b.plan_slug}
            onSubmitted={() => {
              setCheckout(false);
              void qc.invalidateQueries({ queryKey: ["owner-billing", b.id] });
              void qc.invalidateQueries({ queryKey: ["my-business"] });
            }}
          />
        </section>
      )}
      <section className="rounded-2xl border bg-white p-5 space-y-4">
        <h2 className="font-black">Billing history</h2>
        <p className="text-xs text-slate-500">
          Actual submitted payments and verified receipts. Trial access and administrative grants do
          not create paid receipts.
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                {["Record", "Date", "Method / Reference", "Amount", "Status", "Receipt"].map(
                  (h) => (
                    <th className="p-3" key={h}>
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {b.payments.map((p) => (
                <tr key={p.id} className="border-b">
                  <td className="p-3 font-semibold">PAY-{p.id.slice(0, 8).toUpperCase()}</td>
                  <td className="p-3">{formatDateDeterministic(p.created_at)}</td>
                  <td className="p-3">
                    {paymentMethodLabel(p.method)} · {termLabel(p.period_months ?? 12)}
                    <div>{p.reference}</div>
                  </td>
                  <td className="p-3">TZS {formatNumber(p.amount_tzs)}</td>
                  <td className="p-3">
                    <span
                      className={`rounded-full px-2 py-1 ${p.status === "confirmed" ? "bg-emerald-50 text-emerald-700" : p.status === "pending" ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700"}`}
                    >
                      {p.status === "pending" ? "Pending verification" : p.status}
                    </span>
                  </td>
                  <td className="p-3">
                    {p.receipt_path ? (
                      <button className={ghostBtn} onClick={() => void receipt(p.receipt_path!)}>
                        View receipt
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!b.payments.length && <p className="text-sm text-slate-500">No payment records yet.</p>}
      </section>
    </div>
  );
}
