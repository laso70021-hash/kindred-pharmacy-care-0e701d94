import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { SubscriptionPlan, BusinessRegistration } from "@/lib/pharmacy-types";
const mocks = vi.hoisted(() => ({
  settings: vi.fn(),
  quote: vi.fn(),
  submit: vi.fn(async () => {}),
  qr: vi.fn(async () => "/qr-test.png"),
}));
vi.mock("@/lib/pharmacy-service", () => ({
  PharmacyService: {
    checkoutSettings: mocks.settings,
    checkoutQuote: mocks.quote,
    submitPayment: mocks.submit,
    billingQR: mocks.qr,
  },
}));
import { PaymentProofForm } from "@/components/registration/PaymentProofForm";
import { PricingSection } from "@/components/landing/PricingSection";
import { adminTermEstimate } from "@/lib/admin-subscription";
const plan = {
  id: "p",
  slug: "starter",
  name: "Essential",
  price_tzs_monthly: 15000,
  price_tzs_annual: 165000,
  max_branches: 1,
  max_employees: 3,
  features: ["POS"],
} as SubscriptionPlan;
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function form() {
  mocks.settings.mockResolvedValue({
    accounts: [{ method: "mpesa", number: "0123456789", name: "Test Receiver" }],
    qr_path: "test.png",
    instructions: "Use your payment reference",
  });
  mocks.quote.mockImplementation(async (_id, _slug, months) => ({
    plan_id: "p",
    plan_name: "Essential",
    months,
    amount: months === 24 ? 345000 : 165000,
    subtotal: months === 24 ? 360000 : 180000,
    discount: 15000,
    first_year_offer: true,
    renewal_annual: 180000,
  }));
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PaymentProofForm
        userId="owner"
        pharmacyId="business"
        plans={[plan]}
        currentPlanSlug="starter"
        onSubmitted={() => {}}
      />
    </QueryClientProvider>,
  );
}
it("displays configured receiving details and QR; submits the selected server-priced term", async () => {
  form();
  await screen.findByText("0123456789");
  expect(await screen.findByAltText("Afyadawa subscription payment QR code")).toHaveAttribute(
    "src",
    "/qr-test.png",
  );
  fireEvent.change(screen.getByLabelText("Billing term"), { target: { value: "24" } });
  await screen.findByText("TZS 345,000");
  fireEvent.change(screen.getByLabelText("Transaction reference"), {
    target: { value: "REFERENCE-TEST" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Submit payment for verification" }));
  await waitFor(() =>
    expect(mocks.submit).toHaveBeenCalledWith(
      expect.objectContaining({
        months: 24,
        expectedAmount: 345000,
        method: "mpesa",
        reference: "REFERENCE-TEST",
      }),
    ),
  );
});
it("accepts an existing payment proof when receiving accounts are not configured", async () => {
  form();
  mocks.settings.mockResolvedValue({ accounts: [], qr_path: "", instructions: "" });
  // A fresh mount uses the deliberately empty configuration.
  cleanup();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PaymentProofForm
        userId="owner"
        pharmacyId="b"
        plans={[plan]}
        currentPlanSlug="starter"
        onSubmitted={() => {}}
      />
    </QueryClientProvider>,
  );
  await screen.findByText(/Receiving details are not available/);
  const submit = screen.getByRole("button", { name: "Submit payment for verification" });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  expect(await screen.findByRole("alert")).toHaveTextContent("Choose the payment method");
  fireEvent.change(screen.getByLabelText("Checkout payment method"), {
    target: { value: "bank_transfer" },
  });
  fireEvent.click(submit);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Add a transaction reference or receipt",
  );
  fireEvent.change(screen.getByLabelText("Transaction reference"), {
    target: { value: "EXISTING-BANK-PAYMENT" },
  });
  fireEvent.click(submit);
  await waitFor(() =>
    expect(mocks.submit).toHaveBeenCalledWith(
      expect.objectContaining({ method: "bank_transfer", reference: "EXISTING-BANK-PAYMENT" }),
    ),
  );
});
it("accepts a private receipt without requiring a transaction reference", async () => {
  form();
  await screen.findByText("0123456789");
  const file = new File(["isolated test receipt"], "receipt.pdf", { type: "application/pdf" });
  fireEvent.change(screen.getByLabelText("Payment receipt"), { target: { files: [file] } });
  const submit = screen.getByRole("button", { name: "Submit payment for verification" });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  await waitFor(() =>
    expect(mocks.submit).toHaveBeenCalledWith(expect.objectContaining({ file, reference: "" })),
  );
});
it("shows monthly rate rather than annual divided by twelve and keeps Enterprise horizontal", () => {
  render(
    <PricingSection
      plans={[plan, { ...plan, id: "e", slug: "enterprise", name: "Enterprise Elite" }]}
      onChoosePlan={() => {}}
      onContact={() => {}}
    />,
  );
  expect(screen.getByText("TZS 165,000")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
  expect(screen.getByText("TZS 15,000")).toBeVisible();
  expect(screen.getByRole("button", { name: "Contact sales" })).toBeVisible();
});
it("updates multi-year admin estimates without treating grants as payments", () => {
  const b = { payments: [] } as unknown as BusinessRegistration;
  const now = Date.parse("2026-11-30T08:00:00Z");
  expect(adminTermEstimate(b, plan, "2027-11-30", now)?.amount).toBe(165000);
  expect(adminTermEstimate(b, plan, "2029-11-30", now)?.amount).toBe(525000);
  expect(
    adminTermEstimate(
      { ...b, payments: [{ status: "confirmed" } as never] },
      plan,
      "2027-11-30",
      now,
    )?.amount,
  ).toBe(180000);
});
