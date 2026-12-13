import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { AdminBusinessTypeDialog } from "@/components/dashboard/AdminBusinessTypeDialog";
import type { Pharmacy } from "@/lib/pharmacy-types";
const mock = vi.hoisted(() => ({ change: vi.fn(), success: vi.fn() }));
vi.mock("@/lib/pharmacy-service", () => ({ PharmacyService: { changeBusinessType: mock.change } }));
vi.mock("sonner", () => ({ toast: { success: mock.success } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function setup(type: "pharmacy" | "supplier" = "pharmacy") {
  const close = vi.fn(),
    saved = vi.fn();
  const client = new QueryClient();
  for (const key of [
    ["admin-business-registry"],
    ["admin-enterprise-elite"],
    ["ws", "a", "products"],
    ["ws", "b", "products"],
  ])
    client.setQueryData(key, []);
  render(
    <QueryClientProvider client={client}>
      <AdminBusinessTypeDialog
        business={{ id: "a", name: "Business A", business_type: type } as Pharmacy}
        onClose={close}
        onSaved={saved}
      />
    </QueryClientProvider>,
  );
  return { close, saved, client };
}
it("saves the selected business type and refreshes its data without changing another business", async () => {
  mock.change.mockResolvedValue(undefined);
  const { close, saved, client } = setup();
  const button = screen.getByRole("button", { name: "Save business type" });
  expect(button).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Business type"), { target: { value: "supplier" } });
  fireEvent.click(button);
  await waitFor(() =>
    expect(mock.change).toHaveBeenCalledWith("a", "pharmacy", "supplier", expect.any(String)),
  );
  await waitFor(() => expect(saved).toHaveBeenCalledOnce());
  expect(close).toHaveBeenCalledOnce();
  expect(client.getQueryState(["ws", "a", "products"])?.isInvalidated).toBe(true);
  expect(client.getQueryState(["ws", "b", "products"])?.isInvalidated).toBe(false);
});
it("retains the same request on retry and keeps errors visible", async () => {
  mock.change
    .mockRejectedValueOnce(new Error("Connection interrupted"))
    .mockResolvedValueOnce(undefined);
  setup("supplier");
  fireEvent.change(screen.getByLabelText("Business type"), { target: { value: "pharmacy" } });
  fireEvent.click(screen.getByRole("button", { name: "Save business type" }));
  await screen.findByText("Connection interrupted");
  const request = mock.change.mock.calls[0]![3];
  fireEvent.click(screen.getByRole("button", { name: "Save business type" }));
  await waitFor(() => expect(mock.change).toHaveBeenCalledTimes(2));
  expect(mock.change.mock.calls[1]![3]).toBe(request);
});
