import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { RegistrationWizard } from "@/components/registration/RegistrationWizard";
const mocks = vi.hoisted(() => ({ plans: vi.fn() }));
vi.mock("@/lib/pharmacy-service", () => ({ PharmacyService: { getPlans: mocks.plans } }));
const plans = [
  {
    id: "starter",
    slug: "starter",
    name: "Starter",
    price_tzs_monthly: 10000,
    price_tzs_annual: 100000,
    max_branches: 1,
    max_employees: 3,
    features: ["POS and inventory"],
    has_ai_insights: false,
  },
];
function open() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RegistrationWizard mode="signup" onSubmit={vi.fn()} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
}
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it.each(["Pharmacy Owner", "Wholesale Supplier"])(
  "loads published plans without login and advances %s registration with a selected plan",
  async (type) => {
    mocks.plans.mockResolvedValue(plans);
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <RegistrationWizard mode="signup" onSubmit={vi.fn()} />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: new RegExp(type) }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Starter")).toBeInTheDocument();
    expect(mocks.plans).toHaveBeenCalledWith({ publicOnly: true });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(
      screen.getByLabelText(type === "Wholesale Supplier" ? "Company name *" : "Pharmacy name *"),
    ).toBeInTheDocument();
  },
);
it("shows loading and prevents continuing until the catalogue arrives", async () => {
  let resolve: (value: typeof plans) => void = () => {};
  mocks.plans.mockReturnValue(
    new Promise((r) => {
      resolve = r;
    }),
  );
  open();
  expect(screen.getByRole("status")).toHaveTextContent("Loading plans");
  expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  resolve(plans);
  expect(await screen.findByText("Starter")).toBeInTheDocument();
});
it("shows a retry for a failed public catalogue instead of a blank plan step", async () => {
  mocks.plans.mockRejectedValueOnce(Error("Unavailable")).mockResolvedValue(plans);
  open();
  expect(await screen.findByRole("alert")).toHaveTextContent("Plans could not be loaded");
  expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Retry loading plans" }));
  await waitFor(() => expect(screen.getByText("Starter")).toBeInTheDocument());
  expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
});
it("explains an empty catalogue and keeps progression blocked", async () => {
  mocks.plans.mockResolvedValue([]);
  open();
  expect(await screen.findByRole("alert")).toHaveTextContent("No plans are available");
  expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
});
