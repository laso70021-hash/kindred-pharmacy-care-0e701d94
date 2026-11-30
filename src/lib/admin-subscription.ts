import { Temporal } from "@js-temporal/polyfill";
import type { BusinessRegistration } from "./pharmacy-types";
import type { SubscriptionPlan } from "./pharmacy-types";
import type { AccountStatus } from "./billing";
export const BILLING_ZONE = "Africa/Dar_es_Salaam";
/** Display estimate only: administrative grants never create a payment. */
export function adminTermEstimate(
  r: BusinessRegistration,
  p: SubscriptionPlan | undefined,
  ends: string,
  now = Date.now(),
) {
  if (!p || !ends) return null;
  const today = Temporal.Instant.fromEpochMilliseconds(now)
    .toZonedDateTimeISO(BILLING_ZONE)
    .toPlainDate();
  const end = Temporal.PlainDate.from(ends);
  if (Temporal.PlainDate.compare(end, today) <= 0) return null;
  const diff = today.until(end, { largestUnit: "months" });
  const months = Math.max(1, diff.months + (diff.days > 0 ? 1 : 0));
  const renewal = p.price_tzs_monthly * 12 || p.price_tzs_annual;
  const offer = r.payments.some((x) => x.status === "confirmed")
    ? renewal
    : p.price_tzs_annual || renewal;
  return {
    months,
    amount: months < 12 ? (renewal * months) / 12 : offer + (renewal * (months - 12)) / 12,
  };
}
export interface SubscriptionDraft {
  plan: string;
  status: AccountStatus;
  ends: string;
  reason: string;
}
export function billingDay(instant: string | null) {
  try {
    return instant
      ? Temporal.Instant.from(instant)
          .subtract({ nanoseconds: 1 })
          .toZonedDateTimeISO(BILLING_ZONE)
          .toPlainDate()
          .toString()
      : "";
  } catch {
    return "";
  }
}
export function billingYears(years: number, now = Date.now()) {
  return Temporal.Instant.fromEpochMilliseconds(now)
    .toZonedDateTimeISO(BILLING_ZONE)
    .toPlainDate()
    .add({ years })
    .toString();
}
export function subscriptionEnd(r: BusinessRegistration, status: AccountStatus) {
  return status === "trial" || (status !== "active" && r.billing_choice === "trial")
    ? r.trial_ends_at
    : r.subscription_ends_at;
}
export function subscriptionDraft(r: BusinessRegistration): SubscriptionDraft {
  return {
    plan: r.plan_id ?? "",
    status: r.effective_status,
    ends: billingDay(subscriptionEnd(r, r.effective_status)),
    reason: "",
  };
}
export function draftExpiry(r: BusinessRegistration, d: SubscriptionDraft): string | null {
  if (!d.ends) return null;
  const original = subscriptionEnd(r, d.status);
  if (billingDay(original) === d.ends) return original;
  return Temporal.PlainDate.from(d.ends)
    .add({ days: 1 })
    .toZonedDateTime({ timeZone: BILLING_ZONE, plainTime: "00:00" })
    .toInstant()
    .toString();
}
export function subscriptionChange(
  r: BusinessRegistration,
  d: SubscriptionDraft,
  now = Date.now(),
) {
  const ends = draftExpiry(r, d);
  if (!d.reason.trim()) throw new Error("Add a reason for this administrative change.");
  if (["active", "trial"].includes(d.status) && (!d.plan || !ends || Date.parse(ends) <= now))
    throw new Error("Choose a plan and a future end date to activate access.");
  if (d.status === "expired" && (!ends || Date.parse(ends) > now))
    throw new Error("Choose a past end date to expire access.");
  return {
    _pharmacy: r.id,
    _plan: d.plan || null,
    _status: d.status,
    _ends: ends,
    _reason: d.reason.trim(),
    _expected: {
      plan_id: r.plan_id,
      status: r.status,
      billing_choice: r.billing_choice,
      trial_ends_at: r.trial_ends_at,
      subscription_ends_at: r.subscription_ends_at,
    },
  };
}
export function matchesBillingBusiness(r: BusinessRegistration, search: string) {
  const q = search.trim().toLowerCase();
  return (
    !q ||
    [
      r.name,
      r.owner_name,
      r.email,
      r.phone,
      r.city,
      r.address,
      r.registration_number,
      r.tax_number,
      ...r.payments.map((p) => p.reference),
    ].some((v) => v?.toLowerCase().includes(q))
  );
}
