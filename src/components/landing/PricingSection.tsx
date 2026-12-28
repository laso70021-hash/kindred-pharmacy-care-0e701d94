import { useState, type FormEvent } from "react";
import type { SubscriptionPlan } from "@/lib/pharmacy-types";
import { ANNUAL_BONUS_DAYS, annualRenewalPrice, annualSavings, yearlyPrice } from "@/lib/billing";
import { formatNumber } from "@/lib/utils";
import { Check, Minus } from "lucide-react";
import { submitContact } from "@/lib/contact.functions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type BillingCycle = "monthly" | "annual";

const standardFeatures: Record<string, string[]> = {
  starter: [
    "Point of sale (POS)",
    "Inventory management",
    "Sales and expense reports",
    "Employee shift management",
  ],
  growth: [
    "Everything in Essential",
    "AI sales insights",
    "AI prescription assistant",
    "Supplier order management",
  ],
  professional: [
    "Everything in Retail Plus",
    "Stock transfers",
    "AI forecasting and OCR",
    "Wholesale and proforma invoices",
  ],
  network: [
    "Everything in Pharmacy Pro",
    "Multi-branch management",
    "MedPoint integration",
    "Centralized financial reports",
  ],
};

const comparisonRows: { label: string; included: (plan: SubscriptionPlan) => boolean }[] = [
  { label: "Point of sale (POS)", included: () => true },
  { label: "Inventory management", included: () => true },
  { label: "Sales and expense reports", included: () => true },
  { label: "Employee shift management", included: () => true },
  { label: "AI sales insights", included: (p) => p.has_ai_insights },
  { label: "AI prescription assistant", included: (p) => p.has_prescription_stt_ttt },
  { label: "Supplier order management", included: (p) => p.slug !== "starter" },
  { label: "Stock transfers", included: (p) => p.max_branches > 1 },
  { label: "AI forecasting", included: (p) => p.has_advanced_ai_forecasting },
  { label: "OCR", included: (p) => p.has_bulk_import_ocr },
  { label: "Wholesale invoices", included: (p) => p.max_branches > 1 },
  { label: "Proforma invoices", included: (p) => p.max_branches > 1 },
  { label: "Multi-branch management", included: (p) => p.max_branches > 1 },
  { label: "MedPoint integration", included: (p) => p.slug === "network" },
  { label: "Centralized financial reports", included: (p) => p.slug === "network" },
];

const input =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20";

export function PricingSection({
  plans,
  onChoosePlan,
}: {
  plans: SubscriptionPlan[];
  onChoosePlan: (slug: string, billingCycle: BillingCycle) => void;
}) {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("annual");
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const standardPlans = plans.filter((p) => p.slug !== "enterprise");
  const enterprise = plans.find((p) => p.slug === "enterprise");

  const submitInquiry = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    setSending(true);
    setError("");
    try {
      const details = [
        "Enterprise Elite inquiry",
        `Business type: ${values["business_type"]}`,
        `Number of branches: ${values["branch_count"]}`,
        `Number of employees: ${values["employee_count"]}`,
        `Required integrations: ${values["integrations"] || "Not specified"}`,
        `Additional requirements: ${values["requirements"] || "Not specified"}`,
      ].join("\n");
      await submitContact({
        data: {
          full_name: values["full_name"] ?? "",
          business_name: values["business_name"] ?? "",
          email: values["email"] ?? "",
          phone: values["phone"] || null,
          message: details,
        },
      });
      form.reset();
      setSent(true);
    } catch {
      setError("We couldn’t submit your inquiry. Please try again or contact our team directly.");
    } finally {
      setSending(false);
    }
  };

  return (
    <section id="pricing" className="bg-slate-50 py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <header className="mx-auto mb-10 max-w-3xl text-center">
          <h2 className="text-3xl font-extrabold text-slate-950 sm:text-4xl">
            AfyaDawa Pricing Plans
          </h2>
          <p className="mt-3 text-slate-600">
            Flexible pricing for pharmacies, retail outlets and pharmacy networks across Tanzania.
          </p>
          <h3 className="mt-8 text-2xl font-extrabold text-slate-900">Choose your perfect plan</h3>
          <p className="mt-2 text-slate-600">Grow your pharmacy business with AfyaDawa.</p>
          <div
            className="mx-auto mt-6 inline-flex max-w-full rounded-xl border border-slate-200 bg-white p-1"
            role="group"
            aria-label="Billing cycle"
          >
            <button
              type="button"
              aria-pressed={billingCycle === "monthly"}
              onClick={() => setBillingCycle("monthly")}
              className={`rounded-lg px-4 py-2.5 text-sm font-bold sm:px-6 ${billingCycle === "monthly" ? "bg-emerald-700 text-white" : "text-slate-600 hover:bg-slate-50"}`}
            >
              Monthly
            </button>
            <button
              type="button"
              aria-pressed={billingCycle === "annual"}
              onClick={() => setBillingCycle("annual")}
              className={`rounded-lg px-4 py-2.5 text-sm font-bold sm:px-6 ${billingCycle === "annual" ? "bg-emerald-700 text-white" : "text-slate-600 hover:bg-slate-50"}`}
            >
              Annually + {ANNUAL_BONUS_DAYS} days FREE
            </button>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Your existing free trial option remains available during registration.
          </p>
        </header>

        <div className="grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {standardPlans.map((plan) => {
            const annualPrice = yearlyPrice(plan);
            const renewalPrice = annualRenewalPrice(plan);
            const savings = annualSavings(plan);
            const savingsPercent =
              plan.price_tzs_monthly > 0
                ? ((savings / (plan.price_tzs_monthly * 12)) * 100).toFixed(1).replace(/\.0$/, "")
                : "0";
            const recommended = plan.slug === "professional";
            const features = standardFeatures[plan.slug] ?? plan.features;

            return (
              <article
                key={plan.id}
                className={`relative flex h-full flex-col rounded-2xl bg-white p-6 ${recommended ? "border-2 border-emerald-600" : "border border-slate-200"}`}
              >
                {recommended && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-emerald-700 px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
                    Recommended
                  </span>
                )}
                <div>
                  <h4 className="text-lg font-black text-slate-950">{plan.name}</h4>
                  <p className="mt-1 text-sm text-slate-600">{audienceFor(plan.slug)}</p>
                </div>

                <div className="my-5 min-h-[156px]">
                  <p className="text-3xl font-black tracking-tight text-slate-950">
                    TZS{" "}
                    {formatNumber(billingCycle === "annual" ? annualPrice : plan.price_tzs_monthly)}
                    <span className="ml-1 text-sm font-semibold text-slate-500">
                      /{billingCycle === "annual" ? "year" : "month"}
                    </span>
                  </p>
                  {billingCycle === "monthly" ? (
                    <p className="mt-2 text-sm text-slate-500">Billed monthly</p>
                  ) : (
                    <div className="mt-2 space-y-1 text-sm">
                      <p className="text-xs font-semibold text-slate-500">First-year price</p>
                      <p className="text-xs text-slate-600">
                        Regular renewal: TZS {formatNumber(renewalPrice)} /year
                      </p>
                      <p className="font-semibold text-emerald-700">
                        + {ANNUAL_BONUS_DAYS} days FREE
                      </p>
                      <p className="text-slate-600">
                        Save TZS {formatNumber(savings)} ({savingsPercent}% vs. renewal)
                      </p>
                      <p className="text-xs text-slate-500">12 months + 30 days of access</p>
                      <p className="text-xs text-slate-500">395 days in a 365-day year</p>
                    </div>
                  )}
                </div>

                <p className="mb-4 text-xs font-bold text-slate-700">
                  {plan.max_branches} {plan.max_branches === 1 ? "branch" : "branches"} ·{" "}
                  {plan.max_employees} staff accounts
                </p>
                <ul className="flex-1 space-y-2 text-sm text-slate-700">
                  {features.map((feature) => (
                    <li key={feature} className="flex gap-2">
                      <Check
                        className="mt-0.5 size-4 shrink-0 text-emerald-700"
                        aria-hidden="true"
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => onChoosePlan(plan.slug, billingCycle)}
                  className="mt-6 w-full rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                >
                  Get Started
                </button>
              </article>
            );
          })}
        </div>

        <section
          className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"
          aria-labelledby="pricing-comparison-title"
        >
          <h3 id="pricing-comparison-title" className="text-xl font-black text-slate-950">
            Compare plan features
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            Choose the capacity and tools your business needs.
          </p>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th scope="col" className="p-3 font-bold text-slate-700">
                    Feature
                  </th>
                  {standardPlans.map((plan) => (
                    <th
                      scope="col"
                      key={plan.id}
                      className="p-3 text-center font-bold text-slate-900"
                    >
                      {plan.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-100">
                  <th scope="row" className="p-3 font-semibold text-slate-700">
                    Monthly price
                  </th>
                  {standardPlans.map((plan) => (
                    <td key={plan.id} className="p-3 text-center">
                      TZS {formatNumber(plan.price_tzs_monthly)}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-slate-100">
                  <th scope="row" className="p-3 font-semibold text-slate-700">
                    First-year annual price
                  </th>
                  {standardPlans.map((plan) => (
                    <td key={plan.id} className="p-3 text-center">
                      TZS {formatNumber(yearlyPrice(plan))}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-slate-100">
                  <th scope="row" className="p-3 font-semibold text-slate-700">
                    Regular / renewal price
                  </th>
                  {standardPlans.map((plan) => (
                    <td key={plan.id} className="p-3 text-center">
                      TZS {formatNumber(annualRenewalPrice(plan))}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-slate-100">
                  <th scope="row" className="p-3 font-semibold text-slate-700">
                    Annual savings
                  </th>
                  {standardPlans.map((plan) => (
                    <td key={plan.id} className="p-3 text-center">
                      TZS {formatNumber(annualSavings(plan))}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-slate-100">
                  <th scope="row" className="p-3 font-semibold text-slate-700">
                    Annual free days
                  </th>
                  {standardPlans.map((plan) => (
                    <td key={plan.id} className="p-3 text-center">
                      {ANNUAL_BONUS_DAYS}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-slate-100">
                  <th scope="row" className="p-3 font-semibold text-slate-700">
                    Branches
                  </th>
                  {standardPlans.map((plan) => (
                    <td key={plan.id} className="p-3 text-center">
                      {plan.max_branches}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-slate-100">
                  <th scope="row" className="p-3 font-semibold text-slate-700">
                    Staff accounts
                  </th>
                  {standardPlans.map((plan) => (
                    <td key={plan.id} className="p-3 text-center">
                      {plan.max_employees}
                    </td>
                  ))}
                </tr>
                {comparisonRows.map((row) => (
                  <tr key={row.label} className="border-b border-slate-100 last:border-b-0">
                    <th scope="row" className="p-3 font-medium text-slate-700">
                      {row.label}
                    </th>
                    {standardPlans.map((plan) => {
                      const included = row.included(plan);
                      return (
                        <td key={plan.id} className="p-3 text-center">
                          {included ? (
                            <Check
                              className="mx-auto size-4 text-emerald-700"
                              aria-label="Included"
                            />
                          ) : (
                            <Minus
                              className="mx-auto size-4 text-slate-400"
                              aria-label="Not included"
                            />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {enterprise && (
          <article className="mt-8 flex flex-col items-start justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 md:flex-row md:items-center">
            <div className="max-w-3xl">
              <h3 className="text-xl font-black text-slate-950">{enterprise.name}</h3>
              <p className="mt-1 text-lg font-bold text-slate-700">Custom pricing</p>
              <p className="mt-2 text-sm text-slate-600">
                For large pharmacy networks, wholesalers and distributors.
              </p>
              <ul className="mt-3 grid gap-x-6 gap-y-1 text-sm text-slate-700 sm:grid-cols-2">
                {[
                  "Customized branch limits",
                  "Customized staff limits",
                  "Enterprise integrations",
                  "Dedicated support",
                ].map((feature) => (
                  <li key={feature} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => {
                setSent(false);
                setError("");
                setInquiryOpen(true);
              }}
              className="w-full shrink-0 rounded-xl bg-emerald-700 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 md:w-auto"
            >
              Contact Sales
            </button>
          </article>
        )}

        <p className="mt-8 text-center text-sm font-semibold text-slate-600">
          Secure payments <span aria-hidden="true">·</span> Flexible subscriptions
        </p>
      </div>

      <Dialog open={inquiryOpen} onOpenChange={setInquiryOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader className="pr-8 text-left">
            <DialogTitle className="text-xl font-black">Enterprise Elite inquiry</DialogTitle>
            <DialogDescription>
              Tell our team about your network. We’ll follow up with a tailored plan.
            </DialogDescription>
          </DialogHeader>
          {sent ? (
            <div
              className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
              role="status"
            >
              Your inquiry was saved and sent to the AfyaDawa team.
            </div>
          ) : (
            <form onSubmit={submitInquiry} className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold text-slate-700">
                Full name *<input className={input} name="full_name" required maxLength={120} />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Business name *
                <input className={input} name="business_name" required maxLength={160} />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Email address *
                <input className={input} name="email" type="email" required maxLength={200} />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Phone number
                <input className={input} name="phone" type="tel" maxLength={40} />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Business type *
                <select className={input} name="business_type" required defaultValue="pharmacy">
                  <option value="pharmacy">Pharmacy</option>
                  <option value="retail">Retail outlet</option>
                  <option value="wholesaler">Wholesaler</option>
                  <option value="distributor">Distributor</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="text-xs font-bold text-slate-700">
                Number of branches *
                <input className={input} name="branch_count" type="number" min="1" required />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Number of employees *
                <input className={input} name="employee_count" type="number" min="1" required />
              </label>
              <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                Required integrations
                <input
                  className={input}
                  name="integrations"
                  maxLength={500}
                  placeholder="Accounting, ERP, MedPoint…"
                />
              </label>
              <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                Additional requirements
                <textarea
                  className={`${input} min-h-24 resize-y`}
                  name="requirements"
                  maxLength={1200}
                />
              </label>
              {error && (
                <p className="text-sm text-red-700 sm:col-span-2" role="alert">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={sending}
                className="mt-1 w-full rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60 sm:col-span-2"
              >
                {sending ? "Sending inquiry…" : "Send inquiry"}
              </button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function audienceFor(slug: string) {
  return (
    (
      {
        starter: "For small pharmacies",
        growth: "For growing retail pharmacies",
        professional: "For established pharmacies",
        network: "For multi-branch businesses",
      } as Record<string, string>
    )[slug] ?? "For your pharmacy business"
  );
}
