import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SubscriptionBanner } from "@/components/account/SubscriptionBanner";
import { daysLeft, effectiveStatus } from "@/lib/billing";
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
describe("trial lifecycle", () => {
  it('hides payment actions from staff and legacy global owner labels',()=>{
    for(const role of ['manager','cashier','pharmacist','accountant','inventory_manager','delivery_rider','admin','pharmacy_owner']){
      const view=render(<SubscriptionBanner business={{status:'trial',trial_ends_at:'2030-01-01'}} role={role}/>);
      expect(screen.queryByText('Upgrade to a paid plan')).not.toBeInTheDocument();view.unmount();
    }
    render(<SubscriptionBanner business={{status:'trial',trial_ends_at:'2030-01-01'}} role="owner"/>);
    expect(screen.getByText('Upgrade to a paid plan')).toBeInTheDocument();
  });
  it("counts down live, expires at the boundary and disappears after paid activation", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-27T09:00:00Z"));
    const { rerender } = render(
      <SubscriptionBanner role="owner" business={{ status: "trial", trial_ends_at: "2026-11-27T09:01:00Z" }} />,
    );
    expect(screen.getByText(/1 day remaining/)).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(60000);
    });
    expect(screen.getByText(/Subscription expired/)).toBeInTheDocument();
    rerender(
      <SubscriptionBanner
        role="owner" business={{
          status: "active",
          trial_ends_at: "2026-11-27T09:01:00Z",
          subscription_ends_at: "2027-11-27T09:00:00Z",
        }}
      />,
    );
    expect(screen.queryByText(/trial|expired/)).not.toBeInTheDocument();
  });
  it("fails closed for invalid dates and ignores old trial dates on paid accounts", () => {
    expect(daysLeft("invalid")).toBe(0);
    expect(effectiveStatus({ status: "trial", trial_ends_at: "invalid" })).toBe("expired");
    expect(
      effectiveStatus({
        status: "active",
        trial_ends_at: "2020-01-01",
        subscription_ends_at: "2030-01-01",
      }),
    ).toBe("active");
  });
});
