import type { SubscriptionPlan } from "./pharmacy-types";
export interface CheckoutSettings {
  accounts: { method: string; number: string; name: string }[];
  qr_path: string;
  instructions: string;
}
export interface CheckoutQuote {
  plan_id: string;
  plan_name: string;
  months: number;
  amount: number;
  subtotal: number;
  discount: number;
  first_year_offer: boolean;
  renewal_annual: number;
  custom_pricing?: boolean;
  requires_quote?: boolean;
  message?: string | null;
  billing_period?: "monthly" | "annual" | "custom";
  service_ends_at?: string | null;
  agreement_revision?: number;
}
export function paymentTermLabel(payment: {
  period_months?: number;
  checkout_details?: CheckoutQuote | null;
}) {
  const quote = payment.checkout_details;
  return quote?.custom_pricing
    ? quote.billing_period === "monthly"
      ? "Monthly agreement"
      : quote.billing_period === "annual"
        ? "Annual agreement"
        : "Custom service term"
    : termLabel(payment.period_months ?? 12);
}
export const EMPTY_CHECKOUT: CheckoutSettings = { accounts: [], qr_path: "", instructions: "" };
export const BILLING_TERMS = [1, 12, 24, 36, 60];
export const termLabel = (months: number) =>
  months === 1 ? "1 month" : `${months / 12} year${months === 12 ? "" : "s"}`;
export function planAILimits(p: SubscriptionPlan): string[] {
  return [
    p.has_ai_insights ? "AI sales insights included" : "AI sales insights not included",
    p.has_prescription_stt_ttt
      ? "AI prescription assistance included"
      : "AI prescription assistance not included",
    p.has_advanced_ai_forecasting
      ? "AI demand forecasts included"
      : "Advanced AI forecasting not included",
    p.has_bulk_import_ocr
      ? "AI document import (OCR) included"
      : "AI document import (OCR) not included",
  ];
}
