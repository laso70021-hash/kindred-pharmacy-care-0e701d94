import { cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DeliveryTrackingView } from "@/components/common/DeliveryTrackingView";
import {
  trackingStages,
  trackingProgress,
  type TrackingShipment,
  type TrackingDetails,
} from "@/lib/delivery-tracking";
vi.mock("@/components/common/DeliveryMap", () => ({
  DeliveryMap: () => <div aria-label="Delivery map">Map unavailable until GPS is shared</div>,
}));
vi.mock("@/components/common/RiderTrackingActions", () => ({ RiderTrackingActions: () => null }));
const shipment: TrackingShipment = {
  id: "test-shipment",
  tracking_number: "TEST-ONLY",
  status: "in_transit",
  carrier_status: "in_transit",
  pickup_address: "Origin",
  dropoff_address: "Destination",
  pickup_lat: null,
  pickup_lng: null,
  dropoff_lat: null,
  dropoff_lng: null,
  rider_lat: null,
  rider_lng: null,
  rider_seen_at: null,
  created_at: "2026-12-09T05:00:00Z",
  delivered_at: null,
  estimated_arrival_at: null,
  vehicle_kind: "van",
  stages: { pending: "2026-12-09T05:00:00Z", in_transit: "2026-12-09T06:00:00Z" },
  route_points: [],
};
const details: TrackingDetails = {
  rider: {
    name: "Assigned test rider",
    avatar_url: null,
    phone: "+255700000001",
    verified_at: "2026-12-09T05:00:00Z",
    verification: "Business owner verified",
  },
  can_message: true,
  can_rate: false,
  interactions: [],
};
afterEach(cleanup);
const props = {
  shipment,
  details,
  isSignedIn: true,
  live: true,
  onRefresh: vi.fn(),
  onSubmit: vi.fn(async () => null),
};
it("uses the same real seven stages with separate desktop and phone layouts, without fabricated times or ETA", () => {
  render(<DeliveryTrackingView {...props} />);
  expect(screen.getByText("Shipment tracking")).toBeVisible();
  expect(screen.getAllByText("ETA not available yet")).toHaveLength(1);
  expect(screen.getAllByRole("list", { name: "Delivery progress" })).toHaveLength(2);
  expect(
    within(screen.getByRole("list", { name: "Shipment stages" })).getAllByRole("listitem"),
  ).toHaveLength(7);
  expect(screen.getAllByText("Time not recorded").length).toBeGreaterThan(0);
  expect(
    trackingStages({ ...shipment, status: "delivered", carrier_status: "delivered" }).every(
      (s) => s.done,
    ),
  ).toBe(true);
  expect(trackingProgress({ ...shipment, carrier_status: "delayed" })).toBe(3);
});
it("calls only the assigned verified phone and supplies desktop copy fallback", async () => {
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  const view = render(<DeliveryTrackingView {...props} />);
  expect(screen.getAllByRole("link", { name: "Call rider" })[0]).toHaveAttribute(
    "href",
    "tel:+255700000001",
  );
  fireEvent.click(screen.getAllByRole("button", { name: /No calling app/ })[0]!);
  await waitFor(() => expect(writeText).toHaveBeenCalledWith("+255700000001"));
  view.rerender(
    <DeliveryTrackingView
      {...props}
      details={{ ...details, rider: { ...details.rider!, verified_at: null } }}
    />,
  );
  expect(screen.queryByRole("link", { name: "Call rider" })).toBeNull();
  expect(screen.getAllByRole("button", { name: "Call rider" })[0]).toBeDisabled();
});
it("removes contact after delivery, saves rating and help through authorized shipment operations", async () => {
  const submit = vi.fn(async () => null);
  const view = render(<DeliveryTrackingView {...props} onSubmit={submit} />);
  view.rerender(
    <DeliveryTrackingView
      {...props}
      shipment={{
        ...shipment,
        status: "delivered",
        carrier_status: "delivered",
        delivered_at: "2026-12-09T08:00:00Z",
      }}
      details={{ ...details, rider: null, can_message: false, can_rate: true }}
      onSubmit={submit}
    />,
  );
  expect(screen.queryByRole("link", { name: "Call rider" })).toBeNull();
  expect(screen.queryByText("Assigned test rider")).toBeNull();
  fireEvent.click(screen.getAllByRole("button", { name: "Rate delivery" })[0]!);
  fireEvent.change(screen.getByLabelText("Feedback (optional)"), {
    target: { value: "Test feedback" },
  });
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Send" }));
  await waitFor(() =>
    expect(submit).toHaveBeenCalledWith("rating", "Test feedback", 5, expect.any(String)),
  );
  await screen.findByText("Your rating was saved.");
  fireEvent.click(screen.getAllByRole("button", { name: "Get help" })[0]!);
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Please help" } });
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Send" }));
  await waitFor(() =>
    expect(submit).toHaveBeenCalledWith("help", "Please help", null, expect.any(String)),
  );
});
it("keeps contact private and provides clear sign-in guidance to anonymous customers", () => {
  render(<DeliveryTrackingView {...props} details={undefined} isSignedIn={false} />);
  expect(screen.queryByRole("link", { name: "Call rider" })).toBeNull();
  expect(screen.getAllByText("Sign in to your delivery account").length).toBeGreaterThan(0);
});
it("matches the reference completion card and moves sign-in requirements into its action dialog", () => {
  render(
    <DeliveryTrackingView
      {...props}
      shipment={{ ...shipment, status: "delivered", carrier_status: "delivered" }}
      details={undefined}
      isSignedIn={false}
    />,
  );
  expect(screen.queryByText("Sign in to your delivery account")).toBeNull();
  const rate = screen.getAllByRole("button", { name: "Rate delivery" })[0]!;
  expect(rate).toBeEnabled();
  expect(screen.getAllByText("Rate your delivery experience")).toHaveLength(2);
  fireEvent.click(rate);
  expect(
    within(screen.getByRole("dialog")).getByRole("link", {
      name: "Sign in to your delivery account",
    }),
  ).toBeVisible();
});
