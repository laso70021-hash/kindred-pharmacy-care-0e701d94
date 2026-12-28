import { ACCOUNT_TYPE_LABELS, PRODUCT_CATEGORY_LABELS } from "@/lib/product-categories";
import { useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, Truck, Store, Check, ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import { BUSINESS_CATEGORIES, type BusinessCategory } from "@/lib/enterprise-elite";
import { PharmacyService } from "@/lib/pharmacy-service";
import { formatNumber } from "@/lib/utils";
import {
  TRIAL_DAYS,
  annualRenewalPrice,
  isCustomPriced,
  offersTrial,
  resolveBillingChoice,
  undiscountedYearlyPrice,
  yearlyPrice,
  type BillingChoice,
} from "@/lib/billing";
import type { BusinessType, RegistrationInput } from "@/lib/pharmacy-types";
import { BUSINESS_DOMAIN, businessSubdomainBase } from "@/lib/business-domain";
import {
  NEW_PASSWORD_MIN_LENGTH,
  NEW_PASSWORD_MAX_LENGTH,
  newPasswordError,
} from "@/lib/password-policy";

export interface AccountFields {
  fullName: string;
  email: string;
  password: string;
  provider: "email" | "google";
}

interface Props {
  /** "signup" also collects email + password; "complete" is for a signed-in account without a business yet. */
  mode: "signup" | "complete";
  initialPlan?: string | undefined;
  initialBilling?: BillingChoice | undefined;
  defaultName?: string | undefined;
  busy?: boolean;
  onSubmit: (data: {
    registration: RegistrationInput;
    account: AccountFields;
    receipt: File | null;
  }) => void | Promise<void>;
}

const inputClass =
  "w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white";
const labelClass = "block text-xs font-bold text-slate-700 uppercase mb-1";

const STEPS = ["Account type", "Plan", "Details", "Review & submit"] as const;

export function RegistrationWizard({
  mode,
  initialPlan,
  initialBilling,
  defaultName,
  busy,
  onSubmit,
}: Props) {
  const {
    data: plans = [],
    isLoading: plansLoading,
    isError: plansError,
    refetch: reloadPlans,
  } = useQuery({
    queryKey: ["public-subscription-plans"],
    queryFn: () => PharmacyService.getPlans({ publicOnly: true }),
  });

  const [step, setStep] = useState(0);
  const [businessType, setBusinessType] = useState<BusinessType | "other">("pharmacy");
  const [businessCategory, setBusinessCategory] = useState<BusinessCategory>("Medicine");
  const [planSlug, setPlanSlug] = useState(initialPlan || "starter");
  const [pickPlan, setPickPlan] = useState(!initialPlan);
  const [billing, setBilling] = useState<BillingChoice>(initialBilling ?? "trial");
  const [businessName, setBusinessName] = useState("");
  const [ownerName, setOwnerName] = useState(defaultName || "");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("Dar es Salaam");
  const [address, setAddress] = useState("");
  const [regNumber, setRegNumber] = useState("");
  const [tin, setTin] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [accountProvider, setAccountProvider] = useState<"email" | "google">("email");

  const plan = useMemo(() => plans.find((p) => p.slug === planSlug) || plans[0], [plans, planSlug]);
  const customPriced = plan ? isCustomPriced(plan) : false;
  const billingChoice = customPriced
    ? "trial"
    : resolveBillingChoice(plan?.slug || planSlug, billing);
  const amount = plan
    ? billingChoice === "monthly"
      ? plan.price_tzs_monthly
      : yearlyPrice(plan)
    : 0;

  const next = (e?: FormEvent) => {
    e?.preventDefault();
    if (step === 1 && !plan) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };
  const back = () => setStep((s) => Math.max(s - 1, 0));
  const advanceDetails = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (mode === "signup" && accountProvider === "email") {
      // Read the displayed values, including password-manager autofill, before
      // the review step unmounts these inputs. Never trim a password.
      const fields = new FormData(e.currentTarget);
      const entered = String(fields.get("new-password") ?? "");
      const confirmed = String(fields.get("confirm-password") ?? "");
      setPassword(entered);
      setConfirmPassword(confirmed);
      setEmail(String(fields.get("account-email") ?? email));
      const error = newPasswordError(entered, confirmed);
      setPasswordError(error);
      if (error) return;
    }
    next();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!plan) return;
    if (mode === "signup" && accountProvider === "email") {
      const error = newPasswordError(password, confirmPassword);
      if (error) {
        setPasswordError(error);
        setStep(2);
        return;
      }
    }
    const registration: RegistrationInput = {
      business_type: businessType,
      business_category: businessCategory,
      plan_slug: plan.slug,
      billing_choice: billingChoice,
      business_name: businessName.trim(),
      owner_name: ownerName.trim(),
      phone: phone.trim(),
      city: city.trim(),
      address: address.trim(),
      registration_number: regNumber.trim(),
      tax_number: tin.trim(),
    };
    await onSubmit({
      registration,
      account: {
        fullName: ownerName.trim(),
        email: accountProvider === "email" ? email : "",
        password: accountProvider === "email" ? password : "",
        provider: accountProvider,
      },
      receipt: null,
    });
  };

  return (
    <div className="space-y-5">
      {/* Progress */}
      <ol className="flex items-center gap-2 text-[11px] font-bold">
        {STEPS.map((label, i) => (
          <li key={label} className="flex items-center gap-2 flex-1 min-w-0">
            <span
              className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center ${
                i < step
                  ? "bg-emerald-500 text-white"
                  : i === step
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-400"
              }`}
            >
              {i < step ? <Check className="w-3.5 h-3.5" /> : i + 1}
            </span>
            <span
              className={`truncate hidden sm:inline ${i === step ? "text-slate-900" : "text-slate-400"}`}
            >
              {label}
            </span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <form onSubmit={next} className="space-y-4">
          <p className="text-sm text-slate-600">What kind of business are you registering?</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(
              [
                {
                  value: "pharmacy",
                  title: ACCOUNT_TYPE_LABELS.pharmacy,
                  desc: "Run your pharmacy, branches, staff, stock and sales.",
                  Icon: Building2,
                },
                {
                  value: "supplier",
                  title: ACCOUNT_TYPE_LABELS.supplier,
                  desc: "Sell medicines to pharmacies and manage their orders.",
                  Icon: Truck,
                },
                {
                  value: "other",
                  title: ACCOUNT_TYPE_LABELS.other,
                  desc: "Manage your products, branches, staff, stock and sales.",
                  Icon: Store,
                },
              ] as const
            ).map(({ value, title, desc, Icon }) => (
              <button
                type="button"
                key={value}
                onClick={() => setBusinessType(value)}
                className={`text-left p-4 rounded-2xl border-2 transition-all ${
                  businessType === value
                    ? "border-blue-600 bg-blue-50/60 shadow-sm"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center mb-2">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="font-extrabold text-sm text-slate-900">{title}</div>
                <div className="text-xs text-slate-500 mt-0.5">{desc}</div>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
            Pharmacists, cashiers and other staff don&apos;t register here — the business owner
            invites them to their team.
          </p>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2"
          >
            Continue <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      )}

      {step === 1 && (
        <form onSubmit={next} className="space-y-4">
          <p className="text-sm text-slate-600">
            Choose your plan and billing cycle. You can begin with a free {TRIAL_DAYS}-day trial.
          </p>
          {plansLoading ? (
            <div role="status" className="text-xs text-slate-500 p-6 text-center">
              Loading plans…
            </div>
          ) : plans.length === 0 ? (
            <div role="alert" className="text-xs text-slate-500 p-6 text-center space-y-2">
              <p>
                {plansError
                  ? "Plans could not be loaded. Please try again."
                  : "No plans are available right now. Please try again shortly."}
              </p>
              <button
                type="button"
                onClick={() => void reloadPlans()}
                className="font-bold text-blue-600 hover:underline"
              >
                Retry loading plans
              </button>
            </div>
          ) : !pickPlan && plan ? (
            <div className="p-4 rounded-2xl border-2 border-blue-600 bg-blue-50/60 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-blue-600 uppercase flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Selected plan
                </div>
                <div className="font-extrabold text-slate-900">{plan.name}</div>
                <div className="text-xs text-slate-500">
                  {isCustomPriced(plan)
                    ? "Custom pricing"
                    : billingChoice === "monthly"
                      ? `TZS ${formatNumber(amount)}/month`
                      : `TZS ${formatNumber(amount)}/year`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPickPlan(true)}
                className="text-xs font-bold text-blue-600 hover:underline shrink-0"
              >
                Change plan
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {plans.map((p) => {
                const selected = p.slug === plan?.slug;
                const yearly = yearlyPrice(p);
                const saving = undiscountedYearlyPrice(p) - yearly;
                return (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => setPlanSlug(p.slug)}
                    className={`text-left p-4 rounded-2xl border-2 transition-all relative ${
                      selected
                        ? "border-blue-600 bg-blue-50/60 shadow-sm"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    {offersTrial(p.slug) && (
                      <span className="absolute top-3 right-3 bg-emerald-100 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                        {TRIAL_DAYS}-day free trial
                      </span>
                    )}
                    <div className="font-extrabold text-sm text-slate-900">{p.name}</div>
                    {isCustomPriced(p) ? (
                      <div className="text-lg font-black text-slate-900 mt-1">Custom pricing</div>
                    ) : (
                      <>
                        <div className="text-lg font-black text-slate-900 mt-1">
                          First year: TZS {formatNumber(yearly)}{" "}
                          <span className="text-xs font-semibold text-slate-500">/ year</span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Regular renewal: TZS {formatNumber(annualRenewalPrice(p))}/year
                          {saving > 0 && (
                            <span className="text-emerald-600 font-semibold">
                              {" "}
                              · first-year saving TZS {formatNumber(saving)}
                            </span>
                          )}
                        </div>
                      </>
                    )}
                    <ul className="mt-2 space-y-1">
                      {p.features.slice(0, 3).map((f) => (
                        <li key={f} className="text-[11px] text-slate-600 flex gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> {f}
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
          )}

          {plan && offersTrial(plan.slug) && (
            <div className="space-y-2">
              <div className={labelClass}>Billing cycle</div>
              <div
                className={`grid grid-cols-1 gap-2 ${customPriced ? "sm:grid-cols-1" : "sm:grid-cols-3"}`}
              >
                <label
                  className={`p-3 rounded-xl border-2 cursor-pointer text-xs ${billingChoice === "trial" ? "border-blue-600 bg-blue-50/60" : "border-slate-200"}`}
                >
                  <input
                    type="radio"
                    name="billing"
                    className="sr-only"
                    checked={billingChoice === "trial"}
                    onChange={() => setBilling("trial")}
                  />
                  <div className="font-bold text-slate-900">Start {TRIAL_DAYS}-day free trial</div>
                  <div className="text-slate-500 mt-0.5">
                    No payment now. Choose a paid cycle when you renew.
                  </div>
                </label>
                {!customPriced && (
                  <>
                    <label
                      className={`p-3 rounded-xl border-2 cursor-pointer text-xs ${billing === "monthly" ? "border-blue-600 bg-blue-50/60" : "border-slate-200"}`}
                    >
                      <input
                        type="radio"
                        name="billing"
                        className="sr-only"
                        checked={billing === "monthly"}
                        onChange={() => setBilling("monthly")}
                      />
                      <div className="font-bold text-slate-900">Pay monthly</div>
                      <div className="text-slate-500 mt-0.5">
                        TZS {formatNumber(plan.price_tzs_monthly)}/month.
                      </div>
                    </label>
                    <label
                      className={`p-3 rounded-xl border-2 cursor-pointer text-xs ${billing === "annual" ? "border-blue-600 bg-blue-50/60" : "border-slate-200"}`}
                    >
                      <input
                        type="radio"
                        name="billing"
                        className="sr-only"
                        checked={billing === "annual"}
                        onChange={() => setBilling("annual")}
                      />
                      <div className="font-bold text-slate-900">Pay annually</div>
                      <div className="text-slate-500 mt-0.5">
                        First year TZS {formatNumber(yearlyPrice(plan))}; then TZS{" "}
                        {formatNumber(annualRenewalPrice(plan))}/year. Save TZS{" "}
                        {formatNumber(undiscountedYearlyPrice(plan) - yearlyPrice(plan))} and get 30
                        days FREE.
                      </div>
                    </label>
                  </>
                )}
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={back}
              className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm flex items-center gap-1"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              type="submit"
              disabled={!plan}
              className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              Continue <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={advanceDetails} className="space-y-3">
          <div>
            <label className={labelClass} htmlFor="bizName">
              {businessType === "pharmacy"
                ? "Pharmacy name"
                : businessType === "supplier"
                  ? "Company name"
                  : "Business name"}{" "}
              *
            </label>
            <input
              id="bizName"
              required
              className={inputClass}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder={
                businessType === "supplier"
                  ? "e.g. Kilimanjaro Pharma Wholesale"
                  : businessType === "other"
                    ? "e.g. Issa Cosmetics"
                    : "e.g. Afya Bora Pharmacy"
              }
            />
            {businessName.trim() && (
              <p className="mt-2 text-xs text-slate-600">
                Your business address:{" "}
                <strong>
                  {businessSubdomainBase(businessName)}.{BUSINESS_DOMAIN}
                </strong>
                . A number is added automatically if the name is taken. Your address is reserved
                when registration is submitted; business access still requires approval.
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="businessCategory">
                Product category *
              </label>
              <select
                id="businessCategory"
                required
                className={inputClass}
                value={businessCategory}
                onChange={(e) => setBusinessCategory(e.target.value as BusinessCategory)}
              >
                {BUSINESS_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {PRODUCT_CATEGORY_LABELS[category]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="ownerName">
                Your full name *
              </label>
              <input
                id="ownerName"
                required
                className={inputClass}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="phone">
                Phone *
              </label>
              <input
                id="phone"
                required
                type="tel"
                className={inputClass}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+255 7xx xxx xxx"
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="city">
                City / Region *
              </label>
              <input
                id="city"
                required
                className={inputClass}
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="address">
                Street address
              </label>
              <input
                id="address"
                className={inputClass}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="reg">
                {businessType === "pharmacy"
                  ? "Pharmacy Council licence no."
                  : "Business licence no."}
              </label>
              <input
                id="reg"
                className={inputClass}
                value={regNumber}
                onChange={(e) => setRegNumber(e.target.value)}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="tin">
                TIN
              </label>
              <input
                id="tin"
                className={inputClass}
                value={tin}
                onChange={(e) => setTin(e.target.value)}
              />
            </div>
          </div>
          {mode === "signup" && (
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div>
                <div className={labelClass}>How would you like to sign in?</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={accountProvider === "email"}
                    onClick={() => setAccountProvider("email")}
                    className={`rounded-xl border-2 p-3 text-left text-sm font-bold ${accountProvider === "email" ? "border-blue-600 bg-blue-50" : "border-slate-200"}`}
                  >
                    Email and password
                    <span className="block text-xs font-normal text-slate-500 mt-1">
                      Confirm your email before signing in.
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={accountProvider === "google"}
                    onClick={() => {
                      setAccountProvider("google");
                      setPasswordError(null);
                    }}
                    className={`rounded-xl border-2 p-3 text-left text-sm font-bold ${accountProvider === "google" ? "border-blue-600 bg-blue-50" : "border-slate-200"}`}
                  >
                    Continue with Google
                    <span className="block text-xs font-normal text-slate-500 mt-1">
                      Use a verified Google account. No separate password needed.
                    </span>
                  </button>
                </div>
              </div>
              {accountProvider === "email" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass} htmlFor="email">
                      Email address *
                    </label>
                    <input
                      id="email"
                      name="account-email"
                      autoComplete="username"
                      type="email"
                      required
                      className={inputClass}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@pharmacy.com"
                    />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="password">
                      Password *
                    </label>
                    <input
                      id="password"
                      name="new-password"
                      autoComplete="new-password"
                      type="password"
                      required
                      minLength={NEW_PASSWORD_MIN_LENGTH}
                      maxLength={NEW_PASSWORD_MAX_LENGTH}
                      aria-describedby="registration-password-help"
                      className={inputClass}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setPasswordError(null);
                      }}
                    />
                    <p id="registration-password-help" className="mt-1 text-xs text-slate-500">
                      Use at least 8 characters.
                    </p>
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="confirmPassword">
                      Confirm password *
                    </label>
                    <input
                      id="confirmPassword"
                      name="confirm-password"
                      autoComplete="new-password"
                      type="password"
                      required
                      minLength={NEW_PASSWORD_MIN_LENGTH}
                      maxLength={NEW_PASSWORD_MAX_LENGTH}
                      aria-invalid={Boolean(passwordError)}
                      aria-describedby={passwordError ? "registration-password-error" : undefined}
                      className={inputClass}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        setPasswordError(null);
                      }}
                    />
                  </div>
                  {passwordError && (
                    <p
                      id="registration-password-error"
                      role="alert"
                      className="text-xs text-red-600 sm:col-span-2"
                    >
                      {passwordError}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={back}
              className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm flex items-center gap-1"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              type="submit"
              className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              Continue <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {step === 3 && plan && (
        <form onSubmit={submit} className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1.5">
            <Row
              label="Business"
              value={`${businessName} (${ACCOUNT_TYPE_LABELS[businessType]})`}
            />
            <Row label="Product category" value={PRODUCT_CATEGORY_LABELS[businessCategory]} />
            <Row label="Contact" value={`${ownerName} · ${phone}`} />
            {mode === "signup" && (
              <Row label="Sign in with" value={accountProvider === "google" ? "Google" : email} />
            )}
            <Row label="Location" value={[address, city].filter(Boolean).join(", ")} />
            <Row label="Plan" value={plan.name} />
            <Row
              label="Billing"
              value={
                billingChoice === "trial"
                  ? `Free ${TRIAL_DAYS}-day trial`
                  : customPriced
                    ? "Custom pricing — our team will contact you"
                    : billingChoice === "monthly"
                      ? `TZS ${formatNumber(amount)} / month`
                      : `TZS ${formatNumber(amount)} / year + 30 days FREE`
              }
            />
          </div>

          {billingChoice === "annual" && !customPriced && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 space-y-2">
              <p className="font-bold text-sm">Annual subscription · TZS {formatNumber(amount)}</p>
              <p className="text-xs text-slate-600">
                Includes 12 calendar months plus 30 days FREE. Submit your registration first. Your
                account checkout shows the configured payment details and exact server-calculated
                amount before you pay. An administrator verifies the payment.
              </p>
            </div>
          )}

          <p className="text-[11px] text-slate-500 flex gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            Your registration goes to the Afyadawa team for approval. You&apos;ll see the status on
            your account page.
          </p>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={back}
              className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm flex items-center gap-1"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm"
            >
              {busy
                ? "Submitting…"
                : accountProvider === "google"
                  ? "Continue with Google"
                  : "Submit registration"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-slate-500 font-semibold">{label}</span>
      <span className="text-slate-900 font-bold text-right">{value || "—"}</span>
    </div>
  );
}
