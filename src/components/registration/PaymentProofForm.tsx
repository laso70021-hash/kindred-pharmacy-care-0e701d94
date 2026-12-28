import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { PharmacyService } from "@/lib/pharmacy-service";
import { formatNumber, formatDateDeterministic } from "@/lib/utils";
import { paymentMethodLabel } from "@/lib/billing";
import { BILLING_TERMS, termLabel } from "@/lib/subscription-checkout";
import type { SubscriptionPlan } from "@/lib/pharmacy-types";
import { inputCls, primaryBtn } from "@/components/workspace/ws-ui";
interface Props {
  userId: string;
  pharmacyId: string;
  plans: SubscriptionPlan[];
  currentPlanSlug: string;
  initialPlanSlug?: string;
  initialBillingCycle?: "monthly" | "annual";
  onSubmitted: () => void;
}
/** Manual instructions and proof; does not charge or confirm payment. */
export function PaymentProofForm({
  userId,
  pharmacyId,
  plans,
  currentPlanSlug,
  initialPlanSlug,
  initialBillingCycle,
  onSubmitted,
}: Props) {
  const [planSlug, setPlan] = useState(initialPlanSlug || currentPlanSlug || plans[0]?.slug || "");
  // Plans arrive asynchronously on the account page; retain its current plan.
  const selectedPlan = plans.some((p) => p.slug === planSlug) ? planSlug : (plans[0]?.slug ?? "");
  const enterprise = selectedPlan === "enterprise";
  const [months, setMonths] = useState(initialBillingCycle === "monthly" ? 1 : 12),
    [method, setMethod] = useState(""),
    [reference, setReference] = useState(""),
    [file, setFile] = useState<File | null>(null),
    [busy, setBusy] = useState(false);
  const settings = useQuery({
    queryKey: ["checkout-settings", userId],
    queryFn: () => PharmacyService.checkoutSettings(),
    staleTime: 30000,
  });
  const quote = useQuery({
    queryKey: ["checkout-quote", pharmacyId, selectedPlan, enterprise ? 12 : months],
    queryFn: () =>
      PharmacyService.checkoutQuote(pharmacyId, selectedPlan, enterprise ? 12 : months),
    enabled: !!selectedPlan,
  });
  const qr = useQuery({
    queryKey: ["checkout-qr", settings.data?.qr_path],
    queryFn: () => PharmacyService.billingQR(settings.data!.qr_path),
    enabled: !!settings.data?.qr_path,
    staleTime: 180000,
    refetchInterval: 240000,
  });
  const accounts = settings.data?.accounts ?? [];
  const selected = accounts.find((a) => a.method === method) ?? accounts[0];
  const q = quote.data;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!q || q.requires_quote || quote.isFetching || quote.error || !selected) return;
    if (!reference.trim() && !file) {
      toast.error("Add a transaction reference or receipt");
      return;
    }
    if (
      file &&
      (!["image/png", "image/jpeg", "image/webp", "application/pdf"].includes(file.type) ||
        file.size > 10 * 1024 * 1024)
    ) {
      toast.error("Choose an image or PDF up to 10 MB");
      return;
    }
    setBusy(true);
    try {
      await PharmacyService.submitPayment({
        userId,
        pharmacyId,
        planSlug: selectedPlan,
        months: q.months,
        method: selected.method,
        reference,
        file,
        expectedAmount: q.amount,
      });
      toast.success("Payment proof submitted for review");
      setReference("");
      setFile(null);
      onSubmitted();
      void quote.refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Submission failed");
      void quote.refetch();
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-5">
      <fieldset disabled={busy} className="min-w-0 rounded-xl border bg-white p-4 space-y-4">
        <legend className="font-bold px-1">Complete subscription payment</legend>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs font-bold">
            Plan
            <select
              aria-label="Checkout plan"
              className={inputCls}
              value={selectedPlan}
              onChange={(e) => setPlan(e.target.value)}
            >
              {plans.map((p) => (
                <option value={p.slug} key={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-bold">
            Billing term
            <select
              aria-label="Billing term"
              className={inputCls}
              value={enterprise ? "agreement" : months}
              disabled={enterprise}
              onChange={(e) => setMonths(Number(e.target.value))}
            >
              {enterprise ? (
                <option value="agreement">
                  {q?.billing_period === "monthly"
                    ? "Monthly agreement"
                    : q?.billing_period === "annual"
                      ? "Annual agreement"
                      : "Custom service term"}
                </option>
              ) : (
                BILLING_TERMS.map((m) => (
                  <option key={m} value={m}>
                    {termLabel(m)}
                  </option>
                ))
              )}
            </select>
          </label>
        </div>
        {settings.error && (
          <p role="alert" className="text-sm text-rose-700">
            {settings.error.message}
          </p>
        )}
        {settings.isLoading ? (
          <p>Loading payment details…</p>
        ) : enterprise && (quote.isPending || quote.error || q?.requires_quote) ? (
          <p className="text-sm text-slate-500">
            Your Enterprise Elite payment details will be available once your agreed price and
            service term are ready.
          </p>
        ) : !accounts.length ? (
          <p className="text-sm text-amber-800 bg-amber-50 rounded-lg p-3">
            Payment details have not been configured. Contact Afyadawa support before sending money.
          </p>
        ) : (
          <>
            <label className="text-xs font-bold">
              Payment method
              <select
                aria-label="Checkout payment method"
                className={inputCls}
                value={selected?.method ?? ""}
                onChange={(e) => setMethod(e.target.value)}
              >
                {accounts.map((a) => (
                  <option value={a.method} key={a.method}>
                    {paymentMethodLabel(a.method)}
                  </option>
                ))}
              </select>
            </label>
            {selected && (
              <div className="rounded-xl bg-blue-50 p-4 space-y-1">
                <p className="text-xs">Pay to · {paymentMethodLabel(selected.method)}</p>
                <p className="text-lg font-black break-all select-all">{selected.number}</p>
                <p className="text-sm font-semibold">{selected.name}</p>
              </div>
            )}
            {settings.data?.instructions && (
              <p className="text-sm whitespace-pre-wrap">{settings.data.instructions}</p>
            )}
            {qr.data && (
              <img
                src={qr.data}
                alt="Afyadawa subscription payment QR code"
                className="w-48 h-48 object-contain border rounded-xl bg-white"
              />
            )}
            {qr.error && (
              <p role="alert" className="text-sm text-rose-700">
                QR image unavailable. Use the payment number above.
              </p>
            )}
            <label className="block text-xs font-bold">
              Transaction reference
              <input
                className={inputCls}
                maxLength={300}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </label>
            <label className="block text-xs font-bold">
              Receipt (image or PDF, up to 10 MB)
              <input
                type="file"
                aria-label="Payment receipt"
                className="block mt-2 w-full text-xs"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </>
        )}
        <p className="text-xs text-slate-500">
          Pay using the instructions above, then submit proof. Access changes after admin
          confirmation. This button does not charge your account.
        </p>
        <button
          className={`${primaryBtn} w-full`}
          disabled={
            busy || !selected || !q || q.requires_quote || quote.isFetching || !!quote.error
          }
        >
          {busy ? "Submitting…" : "Submit payment for verification"}
        </button>
      </fieldset>
      <aside
        className="self-start rounded-xl border bg-slate-50 p-5 space-y-4 min-w-0"
        aria-label="Subscription price summary"
      >
        <h3 className="font-black">Subscription summary</h3>
        {quote.isPending ? (
          <p>Calculating price…</p>
        ) : quote.error ? (
          <p role="alert" className="text-rose-700">
            {quote.error.message}
          </p>
        ) : q?.requires_quote ? (
          <p role="status" className="text-sm text-slate-700">
            {q.message}
          </p>
        ) : (
          q && (
            <>
              <p>
                {q.plan_name} · {q.custom_pricing ? "Custom pricing" : termLabel(q.months)}
              </p>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-2">
                  <dt>
                    {q.custom_pricing
                      ? "Agreed price"
                      : q.billing_period === "monthly"
                        ? "Monthly price"
                        : "Regular annual price"}
                  </dt>
                  <dd>TZS {formatNumber(q.subtotal)}</dd>
                </div>
                {!q.custom_pricing && q.billing_period === "annual" && (
                  <div className="flex justify-between gap-2 text-emerald-700">
                    <dt>Annual saving</dt>
                    <dd>−TZS {formatNumber(q.discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-2 border-t pt-3 font-black text-lg">
                  <dt>Total</dt>
                  <dd>TZS {formatNumber(q.amount)}</dd>
                </div>
              </dl>
              <p className="text-xs text-slate-500">
                {q.custom_pricing ? (
                  <>
                    {q.service_ends_at
                      ? `Agreed service end date: ${formatDateDeterministic(q.service_ends_at)}. `
                      : ""}
                    Your Admin agreement determines the price and term. Payment proof remains
                    pending until reviewed.
                  </>
                ) : (
                  <>
                    {q.billing_period === "monthly"
                      ? "Monthly access lasts one calendar month. No annual bonus days apply. "
                      : `Annual renewal rate: TZS ${formatNumber(q.renewal_annual)}. ${q.annual_bonus_days ?? 30} additional days are included. `}
                    Trial access is separate; payment proofs remain pending until reviewed.
                  </>
                )}
              </p>
            </>
          )
        )}
      </aside>
    </form>
  );
}
