import { trialCountdown } from "@/lib/daily-dashboard";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TrialCountdownBadge } from "@/components/workspace/TrialCountdownBadge";
import type { Workspace } from "@/lib/pharmacy-types";
vi.mock("@/hooks/useShiftState", () => ({
  useShiftState: () => ({ now: Date.parse("2026-11-29T12:00:00Z"), stale: false }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => (
    <a href="/account#subscription">{children}</a>
  ),
}));
afterEach(cleanup);
it("shows a real countdown and never a negative trial balance", () => {
  expect(trialCountdown("2026-11-30T13:01:01Z", Date.parse("2026-11-29T12:00:00Z"))).toBe(
    "1d 01:01:01 left",
  );
  expect(trialCountdown("2026-11-28T12:00:00Z", Date.parse("2026-11-29T12:00:00Z"))).toBe(
    "Trial ended",
  );
  expect(trialCountdown(null, null)).toBe("Expiry unavailable");
});
it("only gives authorized billing roles a payment link and hides trial badges for paid businesses", () => {
  const ws = {
    id: "p",
    role: "owner",
    status: "trial",
    trial_ends_at: "2026-11-30T13:01:01Z",
  } as Workspace;
  const view = render(<TrialCountdownBadge ws={ws} userId="actor" />);
  expect(screen.getByRole("link", { name: "Complete payment" })).toBeTruthy();
  view.rerender(<TrialCountdownBadge ws={{ ...ws, role: "cashier" }} userId="actor" />);
  expect(screen.queryByRole("link", { name: "Complete payment" })).toBeNull();
  view.rerender(<TrialCountdownBadge ws={{ ...ws, status: "active" }} userId="actor" />);
  expect(screen.queryByText(/In Trial/)).toBeNull();
});

it("opens payment in place without navigating away from the dashboard", () => {
  const open = vi.fn();
  render(
    <TrialCountdownBadge
      ws={
        {
          id: "supplier",
          role: "owner",
          status: "trial",
          trial_ends_at: "2026-11-30T13:01:01Z",
        } as Workspace
      }
      userId="owner"
      onCompletePayment={open}
    />,
  );
  screen.getByRole("button", { name: "Complete payment" }).click();
  expect(open).toHaveBeenCalledOnce();
  expect(screen.queryByRole("link", { name: "Complete payment" })).toBeNull();
});
