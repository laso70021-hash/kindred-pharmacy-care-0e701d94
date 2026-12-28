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
it.each(["Pharmacy", "Supplier", "Other Business"])(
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
      screen.getByLabelText(
        type === "Supplier"
          ? "Company name *"
          : type === "Other Business"
            ? "Business name *"
            : "Pharmacy name *",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Product category *")).toHaveValue("Medicine");
    expect(screen.getByLabelText("Product category *")).toHaveDisplayValue("Pharmaceuticals");
    fireEvent.change(screen.getByLabelText("Product category *"), {
      target: { value: "Cosmetics" },
    });
    expect(screen.getByLabelText("Product category *")).toHaveValue("Cosmetics");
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

it("keeps the monthly cycle selected when it arrives from pricing", async () => {
  mocks.plans.mockResolvedValue(plans);
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RegistrationWizard
        mode="signup"
        initialPlan="starter"
        initialBilling="monthly"
        onSubmit={vi.fn()}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByText("Starter")).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: /Pay monthly/ })).toBeChecked();
});

it("requires matching signup passwords and submits the exact displayed password after review", async () => {
  mocks.plans.mockResolvedValue(plans);
  const submit = vi.fn();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RegistrationWizard mode="signup" onSubmit={submit} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByText("Starter");
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  fireEvent.change(screen.getByLabelText("Pharmacy name *"), {
    target: { value: "Test pharmacy" },
  });
  fireEvent.change(screen.getByLabelText("Your full name *"), { target: { value: "Test owner" } });
  fireEvent.change(screen.getByLabelText("Phone *"), { target: { value: "+255700000000" } });
  fireEvent.change(screen.getByLabelText("Email address *"), {
    target: { value: "owner@example.test" },
  });
  const password = screen.getByLabelText("Password *"),
    confirmation = screen.getByLabelText("Confirm password *");
  expect(password).toHaveAttribute("minlength", "8");
  expect(password).toHaveAttribute("autocomplete", "new-password");
  fireEvent.change(password, { target: { value: " Password1! " } });
  fireEvent.change(confirmation, { target: { value: "Password1!" } });
  fireEvent.submit(password.closest("form")!);
  expect(screen.getByRole("alert")).toHaveTextContent("do not match");
  expect(submit).not.toHaveBeenCalled();
  fireEvent.change(confirmation, { target: { value: " Password1! " } });
  fireEvent.submit(password.closest("form")!);
  fireEvent.click(screen.getByRole("button", { name: "Submit registration" }));
  await waitFor(() =>
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        account: expect.objectContaining({
          fullName: "Test owner",
          email: "owner@example.test",
          password: " Password1! ",
        }),
      }),
    ),
  );
});

it("captures password-manager values before the details inputs unmount", async () => {
  mocks.plans.mockResolvedValue(plans);
  const submit = vi.fn();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RegistrationWizard mode="signup" onSubmit={submit} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByText("Starter");
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  const password = screen.getByLabelText("Password *") as HTMLInputElement,
    confirmation = screen.getByLabelText("Confirm password *") as HTMLInputElement;
  // Autofill can change the displayed DOM value without a React change event.
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  setter.call(password, "Autofilled-pass-2026!");
  setter.call(confirmation, "Autofilled-pass-2026!");
  fireEvent.submit(password.closest("form")!);
  fireEvent.click(screen.getByRole("button", { name: "Submit registration" }));
  await waitFor(() =>
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        account: expect.objectContaining({ password: "Autofilled-pass-2026!" }),
      }),
    ),
  );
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
