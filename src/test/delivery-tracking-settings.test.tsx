import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DeliveryTrackingSettings } from "@/components/workspace/DeliveryTrackingSettings";
const api = vi.hoisted(() => ({ configure: vi.fn(async (..._args: unknown[]) => {}) }));
vi.mock("@/lib/pharmacy-service", () => ({ DeliveryTrackingService: api }));
afterEach(() => {
  cleanup();
  api.configure.mockClear();
});
it("saves confirmed locations, vehicle and owner-attested number atomically through the tracking service", async () => {
  const close = vi.fn(),
    saved = vi.fn();
  render(
    <DeliveryTrackingSettings
      job={{
        id: "job",
        tracking_number: "TEST ONLY",
        rider_id: "rider",
        pickup_lat: -5.1,
        pickup_lng: 39.1,
        dropoff_lat: -5.2,
        dropoff_lng: 39.2,
      }}
      isOwner
      onClose={close}
      onSaved={saved}
    />,
  );
  fireEvent.change(screen.getByLabelText("Assigned vehicle"), { target: { value: "van" } });
  fireEvent.change(screen.getByLabelText("Vehicle registration"), { target: { value: "TEST" } });
  fireEvent.change(screen.getByLabelText("Rider telephone (international format)"), {
    target: { value: "+255700000001" },
  });
  fireEvent.click(screen.getByLabelText("I verified this number with the assigned rider"));
  fireEvent.click(screen.getByRole("button", { name: "Save tracking details" }));
  await waitFor(() =>
    expect(api.configure).toHaveBeenCalledWith("job", null, "van", "TEST", "+255700000001", {
      pickup_lat: -5.1,
      pickup_lng: 39.1,
      dropoff_lat: -5.2,
      dropoff_lng: 39.2,
    }),
  );
  expect(saved).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
});
it("does not offer owner verification to delegated staff and preserves unknown coordinates as null", async () => {
  render(
    <DeliveryTrackingSettings
      job={{ id: "job", tracking_number: "TEST ONLY", rider_id: "rider" }}
      isOwner={false}
      onClose={vi.fn()}
      onSaved={vi.fn()}
    />,
  );
  expect(screen.queryByText("Verify assigned rider contact")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Save tracking details" }));
  await waitFor(() =>
    expect(api.configure).toHaveBeenCalledWith("job", null, "", "", null, {
      pickup_lat: null,
      pickup_lng: null,
      dropoff_lat: null,
      dropoff_lng: null,
    }),
  );
});
