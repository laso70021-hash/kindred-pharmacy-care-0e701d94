import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import type { Workspace } from "@/lib/pharmacy-types";
import { AccountWorkspaceLinks } from "@/components/account/AccountWorkspaceLinks";
import { WorkspaceAccessFrame } from "@/components/workspace/WorkspaceAccessFrame";
import { WorkspaceSubscriptionCheckout } from "@/components/workspace/WorkspaceSubscriptionCheckout";
import { useWorkspaceSubscription } from "@/hooks/useWorkspaceSubscription";
const mocks = vi.hoisted(() => ({ plans: vi.fn(async () => []) }));
vi.mock("@/lib/pharmacy-service", () => ({ PharmacyService: { getPlans: mocks.plans } }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, search, ...props }: any) => (
    <a {...props} href={"/pharmacy?id=" + search.id}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/registration/PaymentProofForm", () => ({
  PaymentProofForm: ({ onSubmitted }: any) => (
    <button onClick={onSubmitted}>Submit payment proof</button>
  ),
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});
const ws = {
  id: "supplier",
  name: "Supplier business",
  role: "owner",
  business_type: "supplier",
  status: "trial",
  trial_ends_at: "2030-01-01T00:00:00Z",
  subscription_ends_at: null,
  plan_slug: "starter",
} as Workspace;
it("keeps supplier and pharmacy dashboard links available from the payment/account page", () => {
  render(
    <AccountWorkspaceLinks
      workspaces={[ws, { ...ws, id: "pharmacy", business_type: "pharmacy" }]}
    />,
  );
  expect(screen.getByRole("link", { name: "Open Supplier Dashboard" })).toHaveAttribute(
    "href",
    "/pharmacy?id=supplier",
  );
  expect(screen.getByRole("link", { name: "Open Pharmacy Dashboard" })).toHaveAttribute(
    "href",
    "/pharmacy?id=pharmacy",
  );
});
it("keeps the dashboard visible and grays/disables actions exactly when trial access ends", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-05T12:00:00Z"));
  function Dashboard() {
    const current = useWorkspaceSubscription({ ...ws, trial_ends_at: "2026-12-05T12:00:01Z" });
    return (
      <WorkspaceAccessFrame expired={current.status === "expired"}>
        <h1>Business Dashboard</h1>
        <button>Record sale</button>
      </WorkspaceAccessFrame>
    );
  }
  render(<Dashboard />);
  expect(screen.getByRole("button", { name: "Record sale" })).toBeEnabled();
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByRole("heading", { name: "Business Dashboard" })).toBeVisible();
  expect(screen.getByRole("group", { name: "Expired dashboard — read only" })).toHaveClass(
    "grayscale",
  );
  expect(screen.getByRole("button", { name: "Record sale" })).toBeDisabled();
});
it("returns to enabled controls after confirmed paid activation", () => {
  const view = render(
    <WorkspaceAccessFrame expired>
      <button>Record sale</button>
    </WorkspaceAccessFrame>,
  );
  expect(screen.getByRole("button")).toBeDisabled();
  view.rerender(
    <WorkspaceAccessFrame expired={false}>
      <button>Record sale</button>
    </WorkspaceAccessFrame>,
  );
  expect(screen.getByRole("button")).toBeEnabled();
});

it('keeps an expired supplier dashboard link visible in gray',()=>{
 render(<AccountWorkspaceLinks workspaces={[{...ws,status:'expired'}]}/>);
 const link=screen.getByRole('link',{name:'View dashboard (read-only)'});
 expect(link).toHaveAttribute('href','/pharmacy?id=supplier');expect(link).toHaveClass('bg-slate-500');
});

it('refreshes entitlement after paid activation without requiring another login',()=>{
 function Dashboard({workspace}:{workspace:Workspace}){const current=useWorkspaceSubscription(workspace);return <WorkspaceAccessFrame expired={current.status==='expired'}><button>Record sale</button></WorkspaceAccessFrame>;}
 const view=render(<Dashboard workspace={{...ws,status:'expired'}}/>);
 expect(screen.getByRole('button')).toBeDisabled();
 view.rerender(<Dashboard workspace={{...ws,status:'active',subscription_ends_at:'2030-01-01T00:00:00Z'}}/>);
 expect(screen.getByRole('button')).toBeEnabled();
});
it("submitting proof closes checkout, refreshes access and leaves the dashboard mounted", async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    invalidate = vi.spyOn(qc, "invalidateQueries"),
    close = vi.fn();
  render(
    <QueryClientProvider client={qc}>
      <h1>Business Dashboard</h1>
      <WorkspaceSubscriptionCheckout ws={ws} userId="owner" onClose={close} />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Submit payment proof" }));
  expect(close).toHaveBeenCalledOnce();
  expect(screen.getByRole("heading", { name: "Business Dashboard" })).toBeVisible();
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ["workspaces", "owner"] });
});
