import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import {
  BusinessProfileEditor,
  BusinessProfileDetails,
} from "@/components/workspace/BusinessProfileEditor";
const originalGeolocation = Object.getOwnPropertyDescriptor(navigator, "geolocation");
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  if (originalGeolocation) Object.defineProperty(navigator, "geolocation", originalGeolocation);
  else Reflect.deleteProperty(navigator, "geolocation");
});
it("requests GPS only after a click, keeps it unsaved until submission and sends reviewed coordinates", async () => {
  const save = vi.fn(async () => {}),
    close = vi.fn();
  const locate = vi.fn((success: PositionCallback) =>
    success({
      coords: { latitude: -6.7906, longitude: 39.2632, accuracy: 12 },
    } as GeolocationPosition),
  );
  Object.defineProperty(navigator, "geolocation", {
    value: { getCurrentPosition: locate },
    configurable: true,
  });
  render(
    <BusinessProfileEditor
      initial={{ name: "Fixture", owner_name: "Owner" }}
      onSave={save}
      onClose={close}
    />,
  );
  expect(locate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Use my current location" }));
  expect(screen.getByLabelText("Latitude")).toHaveValue(-6.7906);
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Save Profile" }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ latitude: "-6.790600", longitude: "39.263200" }),
    ),
  );
  expect(close).toHaveBeenCalled();
});
it("renders unsafe stored values as text while exposing safe contact and map links", () => {
  render(
    <BusinessProfileDetails
      record={{
        website: "javascript:alert(1)",
        whatsapp: "+255712345678",
        latitude: "-6.79",
        longitude: "39.26",
      }}
    />,
  );
  expect(screen.queryByRole("link", { name: "javascript:alert(1)" })).toBeNull();
  expect(screen.getByRole("link", { name: "+255712345678" })).toHaveAttribute(
    "href",
    "https://wa.me/255712345678",
  );
  expect(screen.getByRole("link", { name: "View shop location on map" })).toHaveAttribute(
    "href",
    expect.stringContaining("-6.79%2C39.26"),
  );
});
