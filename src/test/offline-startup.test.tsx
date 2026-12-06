import { act, cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfflineProvider } from "@/components/pwa/OfflineProvider";

const state = vi.hoisted(() => ({
  auth: { user: { id: "user-a" }, isLoading: true, isSuperAdmin: false },
  path: "/pharmacy",
  online: true,
}));
const stores = vi.hoisted(() => ({
  readOfflineCache: vi.fn(async () => undefined),
  offlineOperations: vi.fn(async (): Promise<import("@/lib/offline-store").OfflineOperation[]> => []),
  sync: vi.fn(async () => {}),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => state.auth }));
vi.mock("@tanstack/react-router", () => ({ useLocation: () => ({ pathname: state.path }) }));
vi.mock("@/hooks/useOnline", () => ({ useOnline: () => state.online }));
vi.mock("@/lib/offline-prepare", () => ({ persistableQuery: () => false }));
vi.mock("@/lib/pharmacy-service", () => ({
  WorkspaceService: { listWorkspaces: vi.fn(async () => []) },
}));
vi.mock("@/lib/offline-sync", () => ({
  syncOfflineOperations: stores.sync,
  isNetworkFailure: () => false,
}));
vi.mock("@/lib/offline-store", () => ({
  ...stores,
  purgeBlindFinancialCache: vi.fn(async () => {}),
  addOfflineOperation: vi.fn(),
  patchOfflineOperation: vi.fn(),
  replaceRejectedOperation: vi.fn(),
  writeOfflineCache: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  stores.offlineOperations.mockResolvedValue([]);
  vi.useRealTimers();
  state.auth.isLoading = true;
  state.path = "/pharmacy";
  state.online = true;
});
describe("offline startup splash", () => {
  it("offers recovery instead of an endless splash if device startup stalls, without exposing a protected page", () => {
    vi.useFakeTimers();
    state.auth.isLoading = false;
    state.online = false;
    vi.spyOn(navigator,"onLine","get").mockReturnValueOnce(false);
    stores.readOfflineCache.mockImplementationOnce(() => new Promise(() => {}));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <OfflineProvider>
          <p>Protected workspace</p>
        </OfflineProvider>
      </QueryClientProvider>,
    );
    act(() => vi.advanceTimersByTime(12000));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "We couldn’t finish opening this workspace",
    );
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByText("Protected workspace")).not.toBeInTheDocument();
  });
  it("resumes initialization when authentication finishes with the same user and role", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = () => (
      <QueryClientProvider client={client}>
        <OfflineProvider>
          <p>Workspace opened</p>
        </OfflineProvider>
      </QueryClientProvider>
    );
    const { rerender } = render(view());
    expect(screen.getByText("Opening your workspace…")).toBeInTheDocument();
    expect(stores.readOfflineCache).not.toHaveBeenCalled();
    state.auth.isLoading = false;
    rerender(view());
    expect(await screen.findByText("Workspace opened")).toBeInTheDocument();
    expect(screen.queryByText("Opening your workspace…")).not.toBeInTheDocument();
  });
  it.each(["/", "/auth", "/reset-password"])(
    "does not block public page %s behind authentication or device preparation",
    (path) => {
      state.path = path;
      render(
        <QueryClientProvider client={new QueryClient()}>
          <OfflineProvider>
            <p>Public page</p>
          </OfflineProvider>
        </QueryClientProvider>,
      );
      expect(screen.getByText("Public page")).toBeInTheDocument();
      expect(screen.queryByText("Opening your workspace…")).not.toBeInTheDocument();
    },
  );
});

it("automatically replays pending work at startup and when internet connectivity returns", async () => {
 state.auth.isLoading=false;
 stores.offlineOperations.mockResolvedValue([{id:'queued',userId:'user-a',pharmacyId:'p',branchId:'b',kind:'sale',payload:{},summary:'Pending sale',status:'pending',attempts:0,capturedAt:new Date().toISOString()}]);
 render(<QueryClientProvider client={new QueryClient()}><OfflineProvider><p>Workspace ready</p></OfflineProvider></QueryClientProvider>);
 await screen.findByText('Workspace ready');
 await vi.waitFor(()=>expect(stores.sync).toHaveBeenCalledWith('user-a'));
 stores.sync.mockClear();
 act(()=>window.dispatchEvent(new Event('online')));
 await vi.waitFor(()=>expect(stores.sync).toHaveBeenCalledWith('user-a'));
});

it("opens online without waiting for a blocked offline database", async () => {
 state.auth.isLoading=false;
 stores.offlineOperations.mockImplementationOnce(()=>new Promise(()=>{}));
 render(<QueryClientProvider client={new QueryClient()}><OfflineProvider><p>Online workspace ready</p></OfflineProvider></QueryClientProvider>);
 expect(await screen.findByText('Online workspace ready')).toBeInTheDocument();
 expect(stores.readOfflineCache).not.toHaveBeenCalled();
});
