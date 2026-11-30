import { useState } from "react";
import type { SubscriptionPlan } from "@/lib/pharmacy-types";
import { TRIAL_DAYS, yearlyPrice } from "@/lib/billing";
import { planAILimits } from "@/lib/subscription-checkout";
import { formatNumber } from "@/lib/utils";
import { Check, Minus } from "lucide-react";
export function PricingSection({
  plans,
  onChoosePlan,
  onContact,
}: {
  plans: SubscriptionPlan[];
  onChoosePlan: (slug: string) => void;
  onContact: () => void;
}) {
  const [annual, setAnnual] = useState(true);
  const enterprise = plans.find((p) => p.slug === "enterprise");
  return (
    <section id="pricing" className="py-20 bg-slate-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-3xl sm:text-4xl font-extrabold">
            Simple & Flexible Subscription Plans
          </h2>
          <p className="mt-3 text-slate-600">
            For pharmacies and suppliers. Compare capacity, included AI tools and your first-year
            offer.
          </p>
          <div className="inline-flex mt-6 p-1 bg-white border rounded-xl">
            <button
              onClick={() => setAnnual(false)}
              className={`px-6 py-2 rounded-lg text-sm font-bold ${!annual ? "bg-blue-600 text-white" : ""}`}
            >
              Monthly
            </button>
            <button
              onClick={() => setAnnual(true)}
              className={`px-6 py-2 rounded-lg text-sm font-bold ${annual ? "bg-blue-600 text-white" : ""}`}
            >
              Yearly offer
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-3">
            {TRIAL_DAYS}-day free trial after approval. Annual offers apply to the first paid year
            only.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
          {plans
            .filter((p) => p.slug !== "enterprise")
            .map((p) => (
              <article
                key={p.id}
                className={`rounded-2xl bg-white p-6 flex flex-col relative ${p.slug === "professional" ? "border-2 border-blue-600 shadow-lg" : "border shadow-sm"}`}
              >
                {p.slug === "professional" && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[10px] uppercase bg-blue-600 text-white rounded-full px-3 py-1 font-bold">
                    Most popular
                  </span>
                )}
                <h3 className="text-lg font-black uppercase">{p.name}</h3>
                <p className="text-xs text-blue-700 mt-2">{TRIAL_DAYS}-day free trial</p>
                <div className="my-5">
                  <p className="text-xs text-slate-500">
                    {annual ? "First year" : "Monthly subscription"}
                  </p>
                  <p className="text-2xl font-black text-blue-600">
                    TZS {formatNumber(annual ? yearlyPrice(p) : p.price_tzs_monthly)}
                  </p>
                  {annual && (
                    <>
                      <p className="text-xs text-slate-400 line-through mt-1">
                        TZS {formatNumber(p.price_tzs_monthly * 12)}
                      </p>
                      <p className="text-xs text-slate-600 mt-1">
                        Renews at TZS {formatNumber(p.price_tzs_monthly * 12)} / year
                      </p>
                    </>
                  )}
                </div>
                <p className="font-bold text-sm mb-3">
                  Up to {p.max_branches} {p.max_branches === 1 ? "branch" : "branches"} ·{" "}
                  {p.max_employees} staff seats
                </p>
                <ul className="space-y-2 flex-1 text-xs text-slate-700">
                  {[
                    ...p.features.filter((f) => !/^\d+ (pharmac|user|store|MedPoint)/i.test(f)),
                    ...planAILimits(p),
                    "Business hours and employee shift schedules",
                    "Blind shift closing and management review",
                    "Live notifications",
                  ].map((f, i) => (
                    <li className="flex gap-2" key={i}>
                      {f.includes("not included") ? (
                        <Minus className="w-4 h-4 shrink-0 text-slate-400" />
                      ) : (
                        <Check className="w-4 h-4 shrink-0 text-blue-600" />
                      )}
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <button
                  onClick={() => onChoosePlan(p.slug)}
                  className="mt-6 rounded-xl py-3 bg-blue-600 text-white font-bold text-sm"
                >
                  Start Free Trial
                </button>
              </article>
            ))}
        </div>
        {enterprise && (
          <article className="mt-6 p-6 sm:p-8 bg-white border rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
            <div>
              <h3 className="text-xl font-black">{enterprise.name} · Custom pricing</h3>
              <p className="text-sm text-slate-600 mt-2">
                For larger pharmacy and supplier networks. Branch, staff and AI capacity agreed with
                your business.
              </p>
              <p className="text-xs text-slate-500 mt-2">
                Advanced forecasting, OCR imports and multi-branch reporting. Contact us for a
                tailored quote.
              </p>
            </div>
            <button
              onClick={onContact}
              className="shrink-0 rounded-xl px-6 py-3 bg-blue-600 text-white font-bold text-sm"
            >
              Contact sales
            </button>
          </article>
        )}
      </div>
    </section>
  );
}
