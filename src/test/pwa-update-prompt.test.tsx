import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  apply: vi.fn(),
  options: null as null | { onNeedRefresh: () => void },
  operations: [] as {
    id: string;
    status: string;
    summary: string;
    capturedAt: string;
    kind: string;
    payload: object;
  }[],
}));
vi.mock("@/lib/offline-registration", () => ({
  loadOfflineRegistrar: async () => ({
    registerSW: (options: typeof state.options) => {
      state.options = options;
      return state.apply;
    },
  }),
}));
vi.mock("@/lib/offline-shell", () => ({ cacheWorkspaceShell: vi.fn(async () => {}) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "actor" } }) }));
vi.mock("@tanstack/react-router", () => ({ useLocation: () => ({ pathname: "/pharmacy" }) }));
vi.mock("@/hooks/useOnline", () => ({ useOnline: () => true }));
vi.mock("@/components/pwa/OfflineProvider", () => ({
  useOffline: () => ({ operations: state.operations, retry: vi.fn(), correct: vi.fn(), error: "" }),
}));
vi.mock("@/components/pwa/OfflineCorrectionDialog", () => ({
  OfflineCorrectionDialog: () => null,
}));
import { PwaStatus } from "@/components/pwa/PwaStatus";
beforeEach(() => {
  vi.stubEnv("DEV", false);
  vi.stubGlobal("navigator", { onLine: true, serviceWorker: {} });
  state.options = null;
  state.operations = [];
  state.apply.mockClear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("applies a waiting update automatically when the page was just opened", async () => {
  render(<PwaStatus />);
  await waitFor(() => expect(state.options).not.toBeNull());
  act(() => state.options!.onNeedRefresh());
  await waitFor(() => expect(state.apply).toHaveBeenCalledWith(true), { timeout: 3000 });
  expect(state.apply).toHaveBeenCalledOnce();
});
it("does not reload in a loop when an update keeps waiting", async () => {
  sessionStorage.setItem("afyadawa:auto-update-at", String(Date.now()));
  render(<PwaStatus />);
  await waitFor(() => expect(state.options).not.toBeNull());
  act(() => state.options!.onNeedRefresh());
  await new Promise((done) => setTimeout(done, 1800));
  expect(state.apply).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Update now" })).toBeEnabled();
});
it("never reloads during work, but offers the update", async () => {
  render(<PwaStatus />);
  await waitFor(() => expect(state.options).not.toBeNull());
  fireEvent.keyDown(document.body, { key: "a" });
  act(() => state.options!.onNeedRefresh());
  await new Promise((done) => setTimeout(done, 1800));
  expect(state.apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Update now" }));
  expect(state.apply).toHaveBeenCalledWith(true);
});
it("keeps the manual update in the device transactions menu", async () => {
  render(<PwaStatus />);
  await waitFor(() => expect(state.options).not.toBeNull());
  fireEvent.keyDown(document.body, { key: "a" });
  act(() => state.options!.onNeedRefresh());
  expect(screen.queryByRole("region", { name: "Device transactions" })).not.toBeInTheDocument();
  expect(state.apply).not.toHaveBeenCalled();
  act(() => window.dispatchEvent(new Event("afyadawa:app-update")));
  expect(
    screen.queryByText("Transactions synchronize automatically when a connection is available."),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Update app" }));
  expect(state.apply).toHaveBeenCalledWith(true);
});
it("keeps update blocked while saved transactions still need synchronization", async () => {
  state.operations = [
    {
      id: "pending",
      status: "pending",
      summary: "Sale",
      capturedAt: "2026-12-06T10:00:00Z",
      kind: "sale",
      payload: {},
    },
  ];
  render(<PwaStatus />);
  await waitFor(() => expect(state.options).not.toBeNull());
  act(() => state.options!.onNeedRefresh());
  expect(screen.queryByRole("region", { name: "Device transactions" })).not.toBeInTheDocument();
  await new Promise((done) => setTimeout(done, 1800));
  expect(state.apply).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Update now" })).toBeDisabled();
  act(() => window.dispatchEvent(new Event("afyadawa:app-update")));
  expect(screen.getByRole("button", { name: "Update app after sync" })).toBeDisabled();
  expect(state.apply).not.toHaveBeenCalled();
});
