import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, it, expect, vi } from "vitest";
import { AdminEnterpriseElite } from "@/components/dashboard/AdminEnterpriseElite";
import { emptyEnterprise } from "@/lib/enterprise-elite";
const mock = vi.hoisted(() => ({ businesses: vi.fn(), save: vi.fn() }));
vi.mock("@/lib/pharmacy-service", () => ({ EnterpriseService: mock }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it("saves selected business services, capacity and pricing without changing another business", async () => {
  mock.businesses.mockResolvedValue([
    {
      id: "pharmacy-a",
      name: "Pharmacy A",
      business_type: "pharmacy",
      account_type: "pharmacy",
      business_category: "Medicine",
      configuration: null,
    },
    {
      id: "supplier-b",
      name: "Supplier B",
      business_type: "supplier",
      account_type: "supplier",
      business_category: "Cosmetics",
      configuration: {
        ...emptyEnterprise("supplier-b"),
        code_mode: "sku",
        retail_markup: 66.6667,
        wholesale_markup: 26.5,
        allow_price_override: false,
        note: "Existing agreement notes",
      },
    },
  ]);
  mock.save.mockImplementation(async (id, revision, payload) => ({
    ...payload,
    business_id: id,
    revision: revision + 1,
  }));
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AdminEnterpriseElite />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /Supplier B/ }));
  expect(
    screen.queryByRole("checkbox", { name: /Activate Enterprise Elite/ }),
  ).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Stock template Code means")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Internal service notes")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox", { name: "Custom product and stock imports" }));
  fireEvent.change(screen.getByLabelText(/Branches/), { target: { value: "25" } });
  fireEvent.change(screen.getByLabelText(/Agreed price/), { target: { value: "900000" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Enterprise configuration" }));
  await waitFor(() => expect(mock.save).toHaveBeenCalled());
  expect(mock.save.mock.calls[0]?.[0]).toBe("supplier-b");
  expect(mock.save.mock.calls[0]?.[2]).toMatchObject({
    active: true,
    features: ["custom_imports"],
    max_branches: 25,
    price_tzs: 900000,
    code_mode: "sku",
    retail_markup: 66.6667,
    wholesale_markup: 26.5,
    allow_price_override: false,
    note: "Existing agreement notes",
  });
  fireEvent.click(screen.getByRole("button", { name: /Pharmacy A/ }));
  expect(
    screen.getByRole("checkbox", { name: "Custom product and stock imports" }),
  ).not.toBeChecked();
});
it("shows an actionable loading failure", async () => {
  mock.businesses.mockRejectedValue(Error("Network failure"));
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AdminEnterpriseElite />
    </QueryClientProvider>,
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load Enterprise Elite");
  expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
});
it("includes Enterprise plan imports and pricing without a manual feature assignment", async () => {
  mock.businesses.mockResolvedValue([
    {
      id: "elite",
      name: "Elite business",
      business_type: "pharmacy",
      account_type: "pharmacy",
      business_category: "Medicine",
      plan_slug: "enterprise",
      configuration: null,
    },
  ]);
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AdminEnterpriseElite />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /Elite business/ }));
  for (const name of [
    "Custom product and stock imports",
    "Retail and wholesale pricing workspace",
  ]) {
    expect(screen.getByRole("checkbox", { name })).toBeChecked();
    expect(screen.getByRole("checkbox", { name })).toBeDisabled();
  }
  expect(screen.getByLabelText(/Agreed price/)).toBeEnabled();
  expect(screen.getByLabelText(/Service end date/)).toBeEnabled();
});
