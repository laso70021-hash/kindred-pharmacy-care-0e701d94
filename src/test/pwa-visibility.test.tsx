import { cleanup, render, screen, act } from "@testing-library/react";
vi.mock("@/lib/offline-registration", () => ({
  loadOfflineRegistrar: async () => ({ registerSW: vi.fn(() => () => {}) }),
}));
import { afterEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ path: "/auth", user: null as { id: string } | null }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock("@tanstack/react-router", () => ({ useLocation: () => ({ pathname: state.path }) }));
vi.mock("@/hooks/useOnline", () => ({ useOnline: () => true }));
vi.mock("@/components/pwa/OfflineProvider", () => ({
  useOffline: () => ({ operations: [], retry: vi.fn(), correct: vi.fn(), error: "" }),
}));
vi.mock("@/components/pwa/OfflineCorrectionDialog", () => ({
  OfflineCorrectionDialog: () => null,
}));
import { PwaStatus } from "@/components/pwa/PwaStatus";
afterEach(() => {
  cleanup();
  state.path = "/auth";
  state.user = null;
});
it("shows no connection/preparation UI on sign-in even if a details event is dispatched", () => {
  render(<PwaStatus />);
  act(() => window.dispatchEvent(new Event("afyadawa:app-update")));
  expect(document.body.textContent).toBe("");
});
it("keeps workspace status silent and exposes transaction review only on explicit request", () => {
  state.path = "/pharmacy";
  state.user = { id: "u" };
  render(<PwaStatus />);
  expect(screen.queryByText(/Sync & offline|Offline app|Device transactions/)).toBeNull();
  act(() => window.dispatchEvent(new Event("afyadawa:app-update")));
  expect(screen.getByRole("region", { name: "Device transactions" })).toBeTruthy();
  expect(screen.queryByText(/preparation failed|preparing offline|Open your workspace/)).toBeNull();
});
