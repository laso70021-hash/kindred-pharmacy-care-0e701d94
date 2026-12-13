import { useState } from "react";
import { CheckoutSettings } from './CheckoutSettings';
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PharmacyService } from "@/lib/pharmacy-service";
import type { BusinessRegistration, SubscriptionPlan } from "@/lib/pharmacy-types";
import { paymentMethodLabel, type AccountStatus } from "@/lib/billing";
import {
  billingDay,
  adminTermEstimate,
  billingYears,
  draftExpiry,
  matchesBillingBusiness,
  subscriptionChange,
  subscriptionDraft,
  subscriptionEnd,
  type SubscriptionDraft,
} from "@/lib/admin-subscription";
import { Temporal } from "@js-temporal/polyfill";
import { Modal, ghostBtn, inputCls, primaryBtn } from "@/components/workspace/ws-ui";
const statuses: { value: AccountStatus; label: string }[] = [
  { value: "trial", label: "Trial" },
  { value: "active", label: "Active" },
  { value: "expired", label: "Expired" },
  { value: "pending", label: "Pending approval" },
  { value: "suspended", label: "Suspended" },
  { value: "rejected", label: "Rejected" },
];
const money = (n: number) =>
  `TZS ${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(n)}`;
const date = (s: string | null) =>
  s ? new Date(s).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" }) : "—";

export function AdminSubscriptions({
  registrations,
  plans,
  onApprovals,
}: {
  registrations: BusinessRegistration[];
  plans: SubscriptionPlan[];
  onApprovals: () => void;
}) {
  const [search, setSearch] = useState(""),
    [contact, setContact] = useState<BusinessRegistration | null>(null),
    [ledger, setLedger] = useState("all");
  const rows = registrations.filter((r) => matchesBillingBusiness(r, search));
  const payments = rows
    .filter((r) => ledger === "all" || r.id === ledger)
    .flatMap((r) => r.payments.map((p) => ({ business: r, payment: p })))
    .sort((a, b) => b.payment.created_at.localeCompare(a.payment.created_at));
  const openReceipt = async (path: string) => {
    try {
      const url = await PharmacyService.getReceiptUrl(path);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Receipt unavailable");
    }
  };
  return (
    <div className="space-y-5 min-w-0">
      <CheckoutSettings />
      <section className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200/80 shadow-2xs space-y-4">
        <div className="flex flex-wrap justify-between gap-3">
          <div>
            <h2 className="text-lg font-black">Tenant Subscriptions & Billing Status</h2>
            <p className="text-xs text-slate-500 mt-1">
              Save a plan, status and custom end date together. Changes apply immediately; access
              grants do not record payments.
            </p>
          </div>
          <button className={ghostBtn} onClick={onApprovals}>
            Review submitted payments
          </button>
        </div>
        <input
          aria-label="Search businesses and contacts"
          className={`${inputCls} max-w-md`}
          placeholder="Search business, owner, phone, email or payment reference…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <p className="text-[11px] text-slate-500">
          New end dates include the full selected day in East Africa time (UTC+3). Choose any future
          date, including beyond one year.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1150px] text-left text-xs">
            <thead className="text-[10px] uppercase text-slate-400 border-b">
              <tr>
                {[
                  "Business / Contact",
                  "Plan",
                  "Price / Selected term",
                  "Billing status",
                  "End date (EAT)",
                  "Reason / Actions",
                ].map((h) => (
                  <th key={h} className="p-2">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <SubscriptionRow
                  key={`${r.id}:${r.plan_id}:${r.status}:${r.billing_choice}:${r.trial_ends_at}:${r.subscription_ends_at}`}
                  business={r}
                  plans={plans}
                  onContact={() => setContact(r)}
                />
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <p className="text-sm text-slate-500">No matching businesses.</p>}
      </section>
      <section
        id="business-ledger"
        className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200/80 space-y-4"
      >
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h2 className="text-lg font-black">Business ledger & contacts</h2>
            <p className="text-xs text-slate-500">
              Submitted payment records with business contact shortcuts. Only confirmed payments
              count as platform revenue.
            </p>
          </div>
          <select
            aria-label="Ledger business"
            className={`${inputCls} !w-auto max-w-full`}
            value={ledger}
            onChange={(e) => setLedger(e.target.value)}
          >
            <option value="all">All businesses</option>
            {registrations.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        {ledger !== "all" && registrations.find((r) => r.id === ledger) && (
          <ContactSummary
            business={registrations.find((r) => r.id === ledger)!}
            onDetails={() => setContact(registrations.find((r) => r.id === ledger)!)}
          />
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-xs">
            <thead className="text-slate-500 border-b">
              <tr>
                {[
                  "Business / Contact",
                  "Submitted (EAT)",
                  "Amount",
                  "Method / Reference",
                  "Status",
                  "Actions",
                ].map((h) => (
                  <th className="p-2" key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {payments.map(({ business: r, payment: p }) => (
                <tr key={p.id} className="border-b border-slate-100">
                  <td className="p-2">
                    <button
                      className="font-bold text-blue-700 text-left"
                      onClick={() => setContact(r)}
                    >
                      {r.name}
                    </button>
                    <div>{r.owner_name || "Owner name not provided"}</div>
                    <ContactLinks business={r} />
                  </td>
                  <td className="p-2">{date(p.created_at)}</td>
                  <td className="p-2 font-bold">{money(p.amount_tzs)}</td>
                  <td className="p-2">
                    {paymentMethodLabel(p.method)}
                    <div className="text-slate-500">{p.reference || "No reference"}</div>
                  </td>
                  <td className="p-2">
                    <span
                      className={
                        p.status === "confirmed"
                          ? "text-emerald-700 font-bold"
                          : p.status === "rejected"
                            ? "text-rose-700"
                            : "text-amber-700"
                      }
                    >
                      {p.status}
                    </span>
                    {p.reviewed_at && (
                      <div className="text-[10px] text-slate-500">
                        Reviewed {date(p.reviewed_at)}
                      </div>
                    )}
                  </td>
                  <td className="p-2">
                    <button className={ghostBtn} onClick={() => setContact(r)}>
                      Contact details
                    </button>
                    {p.receipt_path && (
                      <button
                        className="block mt-2 text-blue-700 underline"
                        onClick={() => void openReceipt(p.receipt_path!)}
                      >
                        View receipt
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!payments.length && (
          <p className="text-sm text-slate-500">
            No submitted payment records for this selection. Administrative access grants appear in
            the audit log.
          </p>
        )}
      </section>
      {contact && (
        <Modal
          title={`Business contact — ${contact.name}`}
          onClose={() => setContact(null)}
          contained
        >
          <div className="min-h-0 overflow-y-auto p-5 space-y-4">
            <ContactSummary business={contact} />
            <dl className="grid sm:grid-cols-2 gap-4 text-sm">
              {[
                ["Business type", contact.business_type],
                ["Address", contact.address],
                ["City", contact.city],
                ["Registration number", contact.registration_number],
                ["Tax number", contact.tax_number],
                ["Current plan", contact.plan_name],
                ["Access status", contact.effective_status],
                [
                  "Current end date (EAT)",
                  date(subscriptionEnd(contact, contact.effective_status)),
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="font-semibold whitespace-pre-wrap">{value || "Not provided"}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="shrink-0 border-t p-4 flex justify-end gap-2">
            <button className={ghostBtn} onClick={() => setContact(null)}>
              Close
            </button>
            <button
              className={primaryBtn}
              onClick={() => {
                setLedger(contact.id);
                setContact(null);
              }}
            >
              Show payment ledger
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
function ContactLinks({ business: r }: { business: BusinessRegistration }) {
  return (
    <div className="flex flex-col gap-1 break-all text-[11px] font-normal">
      {r.phone ? (
        <a className="text-blue-700 underline" href={`tel:${r.phone.replace(/[^+\d]/g, "")}`}>
          {r.phone}
        </a>
      ) : (
        <span className="text-slate-400">Phone not provided</span>
      )}
      {r.email ? (
        <a className="text-blue-700 underline" href={`mailto:${r.email}`}>
          {r.email}
        </a>
      ) : (
        <span className="text-slate-400">Email not provided</span>
      )}
    </div>
  );
}
function ContactSummary({
  business: r,
  onDetails,
}: {
  business: BusinessRegistration;
  onDetails?: () => void;
}) {
  return (
    <div className="rounded-xl bg-slate-50 border p-4 space-y-2">
      <h3 className="font-bold">{r.name}</h3>
      <p className="text-sm">Owner: {r.owner_name || "Not provided"}</p>
      <ContactLinks business={r} />
      {onDetails && (
        <button className={ghostBtn} onClick={onDetails}>
          Full contact details
        </button>
      )}
    </div>
  );
}
function SubscriptionRow({
  business: r,
  plans,
  onContact,
}: {
  business: BusinessRegistration;
  plans: SubscriptionPlan[];
  onContact: () => void;
}) {
  const qc = useQueryClient(),
    initial = subscriptionDraft(r);
  const [draft, setDraft] = useState<SubscriptionDraft>(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const chosen = plans.find((p) => p.id === draft.plan);
  const estimate = draft.status==='active' ? adminTermEstimate(r,chosen,draft.ends) : null;
  const dirty =
    draft.plan !== initial.plan || draft.status !== initial.status || draft.ends !== initial.ends;
  const patch = (changes: Partial<SubscriptionDraft>) => {
    setDraft((d) => ({ ...d, ...changes }));
    setError("");
  };
  const status = (value: AccountStatus) => {
    let ends = billingDay(subscriptionEnd(r, value));
    if (
      value === "active" &&
      (!ends || Date.parse(draftExpiry(r, { ...draft, status: value, ends }) ?? "") <= Date.now())
    )
      ends = billingYears(1);
    if (
      value === "trial" &&
      (!ends || Date.parse(draftExpiry(r, { ...draft, status: value, ends }) ?? "") <= Date.now())
    )
      ends = Temporal.Now.plainDateISO("Africa/Dar_es_Salaam").add({ days: 30 }).toString();
    if (
      value === "expired" &&
      (!ends || Date.parse(draftExpiry(r, { ...draft, status: value, ends }) ?? "") > Date.now())
    )
      ends = Temporal.Now.plainDateISO("Africa/Dar_es_Salaam").subtract({ days: 1 }).toString();
    patch({ status: value, ends });
  };
  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await PharmacyService.setSubscription(subscriptionChange(r, draft));
      toast.success("Subscription updated — access changes are active.");
      await Promise.all(
        [
          ["admin-registrations"],
          ["admin-business-registry"],
          ["my-business"],
          ["workspaces"],
          ["pharmacies"],
          ["admin-confirmed-subscriptions"],
          ["audit-logs"],
        ].map((queryKey) => qc.invalidateQueries({ queryKey })),
      );
    } catch (e) {
      const message = e instanceof Error ? e.message : "Subscription update failed";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <tr className="border-b border-slate-100 align-top">
      <td className="p-2 min-w-[200px] max-w-[230px]">
        <button className="font-bold text-blue-700 text-left" onClick={onContact}>
          {r.name}
        </button>
        <div className="text-[10px] text-slate-500 mb-1">
          {r.business_type} · {r.owner_name || "Owner not provided"}
        </div>
        <ContactLinks business={r} />
        <button className="text-[10px] underline mt-2 text-slate-600" onClick={onContact}>
          Full contact details
        </button>
      </td>
      <td className="p-2">
        <select
          aria-label={`Plan for ${r.name}`}
          className={`${inputCls} !text-xs !w-40`}
          value={draft.plan}
          disabled={busy}
          onChange={(e) => patch({ plan: e.target.value })}
        >
          <option value="">No plan</option>
          {!plans.some((p) => p.id === r.plan_id) && r.plan_id && (
            <option value={r.plan_id}>{r.plan_name} (current)</option>
          )}
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </td>
      <td className="p-2 min-w-28">
        {chosen
          ? money(r.payments.some(p=>p.status==='confirmed') ? chosen.price_tzs_monthly*12 || chosen.price_tzs_annual : chosen.price_tzs_annual || chosen.price_tzs_monthly * 12)
          : r.yearly_price
            ? money(r.yearly_price)
            : "Custom"}
        <div className="text-[10px] text-slate-400">{r.payments.some(p=>p.status==='confirmed')?'Renewal annual rate':'First-year annual offer'}</div>
        {estimate && <div className="text-[11px] font-bold text-blue-700 mt-2">Selected {estimate.months} months: {money(estimate.amount)}<div className="text-[10px] font-normal text-slate-500">Estimate only · no payment recorded</div></div>}
      </td>
      <td className="p-2">
        <select
          aria-label={`Billing status for ${r.name}`}
          className={`${inputCls} !text-xs !w-36`}
          value={draft.status}
          disabled={busy}
          onChange={(e) => status(e.target.value as AccountStatus)}
        >
          {statuses.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </td>
      <td className="p-2">
        <input
          aria-label={`End date for ${r.name}`}
          className={`${inputCls} !text-xs !w-40`}
          type="date"
          value={draft.ends}
          disabled={busy}
          onChange={(e) => patch({ ends: e.target.value })}
        />
        <div className="flex gap-1 mt-2">
          {[1, 2, 3, 5].map((years) => (
            <button
              key={years}
              className="rounded border px-1.5 py-1 text-[10px] text-blue-700 disabled:opacity-50"
              disabled={busy || draft.status === "expired"}
              onClick={() => patch({ ends: billingYears(years) })}
            >
              {years} yr
            </button>
          ))}
        </div>
      </td>
      <td className="p-2 min-w-[210px]">
        <input
          aria-label={`Change reason for ${r.name}`}
          className={`${inputCls} !text-xs`}
          placeholder="Reason for change (required)"
          maxLength={5000}
          value={draft.reason}
          disabled={busy}
          onChange={(e) => patch({ reason: e.target.value })}
        />
        <div className="flex gap-2 mt-2">
          <button
            className={primaryBtn}
            disabled={busy || !dirty || !draft.reason.trim()}
            onClick={() => void save()}
          >
            {busy ? "Saving…" : "Save"}
          </button>
          <button
            className={ghostBtn}
            disabled={busy || !dirty}
            onClick={() => {
              setDraft(initial);
              setError("");
            }}
          >
            Cancel
          </button>
        </div>
        {error && (
          <p role="alert" className="text-xs text-rose-700 mt-2 max-w-60">
            {error}
          </p>
        )}
      </td>
    </tr>
  );
}
