import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const auth = vi.hoisted(() => ({ user: null as any, isLoading: false }));
const route = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({ select }: any) => select({ location: { pathname: route.pathname } }),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));
vi.mock("@/hooks/useFloatingPosition", () => ({
  useFloatingPosition: () => ({ position: null, consumeDragClick: () => false }),
}));
import { GuestCovloLauncher } from "@/components/common/GuestCovloLauncher";
afterEach(() => {
  cleanup();
  auth.user = null;
  auth.isLoading = false;
  route.pathname = "/";
});
it("keeps the visitor avatar off shipment tracking maps and controls", () => {
  route.pathname = "/track/shipment";
  render(<GuestCovloLauncher />);
  expect(screen.queryByRole("button", { name: "Open visitor help" })).toBeNull();
});
it("shows public help only after signed-out authentication is resolved", () => {
  auth.isLoading = true;
  const view = render(<GuestCovloLauncher />);
  expect(screen.queryByRole("button", { name: "Open visitor help" })).toBeNull();
  auth.isLoading = false;
  view.rerender(<GuestCovloLauncher />);
  fireEvent.click(screen.getByRole("button", { name: "Open visitor help" }));
  expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/auth");
  expect(screen.getByText("Sign in to use Covlo AI with your business records.")).toBeVisible();
  auth.user = { id: "signed-in" };
  view.rerender(<GuestCovloLauncher />);
  expect(screen.queryByRole("region", { name: "Afyadawa visitor help" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Open visitor help" })).toBeNull();
});
