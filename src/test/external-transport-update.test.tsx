import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DeliveriesTab } from "@/components/workspace/DeliveriesTab";
import type { Workspace } from "@/lib/pharmacy-types";
const api = vi.hoisted(() => ({
  updateExternal: vi.fn().mockResolvedValue(undefined),
  correctDeliveryStatus: vi.fn().mockResolvedValue(undefined),
  setTrackingNumber: vi.fn().mockResolvedValue(undefined),
  eq: vi.fn().mockReturnThis(),
  status: "in_transit",
  carrierStatus: null as string | null,
}));
vi.mock("@/lib/supplier-operations-service", () => ({ SupplierOperationsService: api }));
vi.mock("@/lib/cloudhike-browser-client", () => ({
  cloudhike: {
    from: () => ({
      select: () => ({
        eq: api.eq,
        order: () => ({
          limit: async () => ({
            data: [
              {
                id: "job",
                tracking_number: "TEST-TRACK",
                status: api.status,
                carrier_status: api.carrierStatus,
                carrier_type: "transport_company",
                carrier_name: "Test Transport Company",
                carrier_phone: "0000000000",
                pickup_branch_id: "warehouse",
                dropoff_address: "Destination",
                created_at: "2026-12-08T00:00:00Z",
              },
            ],
            error: null,
          }),
        }),
      }),
    }),
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
afterEach(cleanup);
it("offers local facility, delivery attempts and delays in transit", async () => {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <DeliveriesTab ws={{ id: "supplier", role: "owner", status: "active" } as Workspace} />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Update status" }));
  for (const name of [
    "Arrived at local facility",
    "Out for delivery",
    "Delivery attempted",
    "Delivery failed",
    "Delayed / exception",
  ])
    expect(screen.getByRole("option", { name })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Transport status"), { target: { value: "delayed" } });
  fireEvent.change(screen.getByLabelText("Update details"), {
    target: { value: "Road closed by flooding" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save transport update" }));
  await waitFor(() =>
    expect(api.updateExternal).toHaveBeenCalledWith(
      "job",
      "delayed",
      "Road closed by flooding",
      "",
      "",
    ),
  );
});
it("shows returning shipments and offers return completion with stock/refund guidance", async () => {
  api.status = "returning";
  api.carrierStatus = "returning";
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <DeliveriesTab ws={{ id: "supplier", role: "owner", status: "active" } as Workspace} />
    </QueryClientProvider>,
  );
  expect(await screen.findByText("Returning to sender")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Update status" }));
  expect(screen.getByLabelText("Transport status")).toHaveValue("returned");
  expect(screen.getByText(/Use the linked Sales Return workflow/)).toBeInTheDocument();
  expect(screen.queryByRole("option", { name: "Delivered" })).toBeNull();
});
it("edits the tracking number while preserving the existing customer link", async () => {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <DeliveriesTab ws={{ id: "supplier", role: "owner", status: "active" } as Workspace} />
    </QueryClientProvider>,
  );
  const link = await screen.findByRole("link", { name: "Tracking link" });
  const href = link.getAttribute("href");
  fireEvent.click(screen.getByRole("button", { name: "Add / edit tracking number" }));
  expect(screen.getByRole("button", { name: "Save tracking number" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Tracking number"), {
    target: { value: " CARRIER-123 " },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save tracking number" }));
  await waitFor(() =>
    expect(api.setTrackingNumber).toHaveBeenCalledWith("job", "TEST-TRACK", "CARRIER-123"),
  );
  expect(link).toHaveAttribute("href", href);
});
beforeEach(() => {
  vi.clearAllMocks();
  api.status = "in_transit";
  api.carrierStatus = null;
});
it("corrects a delivered report with a reason and the expected status", async () => {
  api.status = "delivered";
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <DeliveriesTab ws={{ id: "supplier", role: "owner", status: "active" } as Workspace} />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Update status" }));
  expect(screen.getByRole("button", { name: "Save status" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("New delivery status"), { target: { value: "arrived" } });
  fireEvent.change(screen.getByLabelText("Reason for correction"), {
    target: { value: "Carrier reported the wrong consignment" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save status" }));
  await waitFor(() =>
    expect(api.correctDeliveryStatus).toHaveBeenCalledWith(
      "job",
      "delivered",
      "arrived",
      "Carrier reported the wrong consignment",
    ),
  );
});
it("shows the assigned company and requires recipient and proof for a delivery report", async () => {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <DeliveriesTab ws={{ id: "supplier", role: "owner", status: "active" } as Workspace} />
    </QueryClientProvider>,
  );
  expect(await screen.findByText("Test Transport Company")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Update status" }));
  const save = screen.getByRole("button", { name: "Save transport update" });
  expect(save).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Update details"), {
    target: { value: "Company confirmed delivery" },
  });
  expect(save).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Received by"), { target: { value: "Recipient" } });
  fireEvent.change(screen.getByLabelText("Delivery proof / consignment reference"), {
    target: { value: "PROOF-123" },
  });
  expect(save).toBeEnabled();
  fireEvent.click(save);
  await waitFor(() =>
    expect(api.updateExternal).toHaveBeenCalledWith(
      "job",
      "delivered",
      "Company confirmed delivery",
      "Recipient",
      "PROOF-123",
    ),
  );
});

it("filters to the selected order and records transit with immediate order refresh", async () => {
  api.status = "pending";
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  render(
    <QueryClientProvider client={client}>
      <DeliveriesTab
        ws={{ id: "supplier", role: "owner", status: "active" } as Workspace}
        orderId="chosen-order"
      />
    </QueryClientProvider>,
  );
  await screen.findByText("Test Transport Company");
  expect(api.eq).toHaveBeenCalledWith("pharmacy_id", "supplier");
  expect(api.eq).toHaveBeenCalledWith("wholesale_order_id", "chosen-order");
  fireEvent.click(screen.getByRole("button", { name: "Update status" }));
  expect(screen.getByLabelText("Transport status")).toHaveValue("in_transit");
  fireEvent.change(screen.getByLabelText("Update details"), {
    target: { value: "Carrier confirmed collection" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save transport update" }));
  await waitFor(() =>
    expect(api.updateExternal).toHaveBeenCalledWith(
      "job",
      "in_transit",
      "Carrier confirmed collection",
      "",
      "",
    ),
  );
  await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["wholesale"] }));
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ["deliveries", "supplier"] });
});

it("keeps the correction open and explains when an order was already received", async () => {
  api.status = "delivered";
  api.correctDeliveryStatus.mockRejectedValueOnce(
    new Error("Received, completed or closed orders cannot be reopened. Use the returns workflow"),
  );
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <DeliveriesTab ws={{ id: "supplier", role: "owner", status: "active" } as Workspace} />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Update status" }));
  fireEvent.change(screen.getByLabelText("Reason for correction"), {
    target: { value: "Investigate delivery report" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save status" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Use the returns workflow");
  expect(screen.getByLabelText("Reason for correction")).toHaveValue("Investigate delivery report");
});
