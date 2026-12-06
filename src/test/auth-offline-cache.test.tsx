import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  router: { invalidate: vi.fn() },
  save: vi.fn(() => new Promise<void>(() => {})),
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
  useRouter: () => mocks.router,
}));
vi.mock("@/lib/offline-auth", () => ({
  saveOfflineIdentity: mocks.save,
  clearOfflineIdentity: vi.fn(),
  readOfflineIdentity: vi.fn(),
}));
vi.mock("@/lib/offline-sync", () => ({ isNetworkFailure: () => false }));
vi.mock("@/lib/cloudhike-browser-client", () => {
  const user = {
    id: "user-a",
    email: "test@example.com",
    created_at: "2026-11-26",
    user_metadata: {},
  };
  return {
    cloudhike: {
      auth: {
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
        getSession: async () => ({ data: { session: { user } } }),
      },
      from: (table: string) => {
        const result = {
          data:
            table === "profiles"
              ? { email: user.email, full_name: "Tester", created_at: user.created_at }
              : [{ role: "pharmacy_owner" }],
          error: null,
        };
        const builder: any = {
          select: () => builder,
          eq: () => builder,
          maybeSingle: async () => result,
          then: (resolve: any) => Promise.resolve(result).then(resolve),
        };
        return builder;
      },
    },
  };
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function Status() {
  const auth = useAuth();
  return <p>{auth.isLoading ? "Checking sign-in" : `Signed in: ${auth.profile?.full_name}`}</p>;
}
it("finishes online sign-in even if saving the offline identity never resolves", async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <Status />
      </AuthProvider>
    </QueryClientProvider>,
  );
  expect(await screen.findByText("Signed in: Tester")).toBeInTheDocument();
  expect(mocks.save).toHaveBeenCalledOnce();
});
