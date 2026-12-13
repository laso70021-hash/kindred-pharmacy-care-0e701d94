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
function form(currentPlanSlug = "starter", plans = [plan]) {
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
        plans={plans}
        currentPlanSlug={currentPlanSlug}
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
const enterprise = {
  ...plan,
  id: "e",
  slug: "enterprise",
  name: "Enterprise Elite",
  price_tzs_monthly: 0,
  price_tzs_annual: 0,
};
it("keeps Enterprise selected when plans arrive after the account, without an Essential quote", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const renderForm = (plans: SubscriptionPlan[]) => (
    <QueryClientProvider client={client}>
      <PaymentProofForm
        userId="owner"
        pharmacyId="business"
        plans={plans}
        currentPlanSlug="enterprise"
        onSubmitted={() => {}}
      />
    </QueryClientProvider>
  );
  mocks.quote.mockResolvedValue({
    plan_id: "e",
    plan_name: "Enterprise Elite",
    months: 12,
    custom_pricing: true,
    requires_quote: true,
    message: "Contact Admin to agree your Enterprise Elite price and service term.",
  });
  const view = render(renderForm([]));
  expect(mocks.quote).not.toHaveBeenCalled();
  view.rerender(renderForm([plan, enterprise]));
  await screen.findByText(/Contact Admin to agree/);
  expect(screen.getByLabelText("Checkout plan")).toHaveValue("enterprise");
  expect(mocks.quote).toHaveBeenCalledWith("business", "enterprise", 12);
  expect(screen.queryByText("TZS 0")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Submit payment for verification" })).toBeDisabled();
});
it("uses the Admin-agreed Enterprise price and custom date without a yearly discount", async () => {
  form("enterprise", [plan, enterprise]);
  mocks.quote.mockResolvedValue({
    plan_id: "e",
    plan_name: "Enterprise Elite",
    months: 12,
    amount: 725000,
    subtotal: 725000,
    discount: 0,
    custom_pricing: true,
    requires_quote: false,
    billing_period: "custom",
    service_ends_at: "2028-11-12T12:00:00Z",
    agreement_revision: 3,
  });
  cleanup();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PaymentProofForm
        userId="owner"
        pharmacyId="business"
        plans={[plan, enterprise]}
        currentPlanSlug="enterprise"
        onSubmitted={() => {}}
      />
    </QueryClientProvider>,
  );
  await screen.findByText("Agreed price");
  expect(screen.getByLabelText("Billing term")).toBeDisabled();
  expect(screen.getByLabelText("Billing term")).toHaveDisplayValue("Custom service term");
  expect(screen.queryByText("First-year offer saving")).not.toBeInTheDocument();
  expect(screen.getByText(/Agreed service end date:/)).toHaveTextContent("2028");
  fireEvent.change(screen.getByLabelText("Transaction reference"), {
    target: { value: "ENTERPRISE-TEST" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Submit payment for verification" }));
  await waitFor(() =>
    expect(mocks.submit).toHaveBeenCalledWith(
      expect.objectContaining({ planSlug: "enterprise", expectedAmount: 725000, months: 12 }),
    ),
  );
});
it("lets an Essential customer select Enterprise then return to normal monthly checkout", async () => {
  form("starter", [plan, enterprise]);
  await screen.findByText("TZS 165,000");
  mocks.quote.mockImplementation(async (_id, slug, months) =>
    slug === "enterprise"
      ? {
          plan_name: "Enterprise Elite",
          months: 12,
          custom_pricing: true,
          requires_quote: true,
          message: "Admin quote required",
        }
      : {
          plan_name: "Essential",
          months,
          amount: 15000,
          subtotal: 15000,
          discount: 0,
          renewal_annual: 180000,
        },
  );
  fireEvent.change(screen.getByLabelText("Checkout plan"), { target: { value: "enterprise" } });
  await screen.findByText("Admin quote required");
  expect(screen.queryByLabelText("Transaction reference")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Checkout plan"), { target: { value: "starter" } });
  fireEvent.change(screen.getByLabelText("Billing term"), { target: { value: "1" } });
  expect(await screen.findAllByText("TZS 15,000")).toHaveLength(2);
  expect(screen.getByLabelText("Billing term")).toBeEnabled();
});
it("blocks payment submission when receiving accounts are not configured", async () => {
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
  await screen.findByText(/Payment details have not been configured/);
  expect(screen.getByRole("button", { name: "Submit payment for verification" })).toBeDisabled();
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
