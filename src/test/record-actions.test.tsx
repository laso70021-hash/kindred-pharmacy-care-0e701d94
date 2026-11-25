import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, it, expect, vi } from "vitest";
const actions = vi.hoisted(() => ({
  manage: vi.fn().mockResolvedValue({ ok: true }),
  email: vi.fn().mockResolvedValue({ sent: true }),
  setPassword: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (f: unknown) => f }));
vi.mock("@/lib/management.functions", () => ({
  manageRecord: actions.manage,
  sendRecordEmail: actions.email,
  setPharmacyOwnerTemporaryPassword: actions.setPassword,
}));
import { RecordActions } from "../components/common/RecordActions";
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
describe("record action approval", () => {
  it("does not delete until the confirmation is approved", async () => {
    render(
      <RecordActions
        kind="suppliers"
        record={{ id: "supplier-1", name: "Supplier" }}
        onChanged={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete Supplier" }));
    expect(actions.manage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /^Delete$/ }));
    await waitFor(() =>
      expect(actions.manage).toHaveBeenCalledWith({
        data: { kind: "suppliers", id: "supplier-1", action: "delete", values: {} },
      }),
    );
  });
  it("sends confirmation without creating an account", async () => {
    render(
      <RecordActions
        kind="customers"
        record={{ id: "customer-1", full_name: "Customer", email: "customer@example.com" }}
        onChanged={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Email confirmation to Customer" }));
    await waitFor(() =>
      expect(actions.email).toHaveBeenCalledWith({
        data: { kind: "customers", id: "customer-1", invite: false },
      }),
    );
  });
  it("lets an admin set a temporary password for a registered pharmacy owner only", async () => {
    const pharmacyId = "a1798b6c-cc7a-4f4e-9f18-8cfdd8f22a10";
    render(
      <RecordActions
        kind="pharmacies"
        record={{ id: pharmacyId, name: "Pongwe Pharmacy" }}
        onChanged={() => {}}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Set temporary password for Pongwe Pharmacy" }),
    );
    fireEvent.change(screen.getByLabelText("Temporary password"), {
      target: { value: "Temporary!234" },
    });
    fireEvent.change(screen.getByLabelText("Confirm temporary password"), {
      target: { value: "Temporary!234" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Set temporary password" }));
    await waitFor(() =>
      expect(actions.setPassword).toHaveBeenCalledWith({
        data: { pharmacyId, temporaryPassword: "Temporary!234" },
      }),
    );
    expect(screen.getByText(/must choose a new password at their next sign-in/i)).toBeTruthy();
    cleanup();
    render(
      <RecordActions
        kind="profiles"
        record={{ id: "profile-1", full_name: "User" }}
        onChanged={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: "Set temporary password for User" })).toBeNull();
  });
});
