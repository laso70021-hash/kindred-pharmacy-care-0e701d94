import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import type { Workspace } from "@/lib/pharmacy-types";
const mocks = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn() }));
vi.mock("@/lib/pharmacy-service", () => ({
  WorkspaceService: { pettyCash: mocks.read, savePettyCash: mocks.save },
}));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({
    branch: "branch-a",
    ready: true,
    branches: [{ id: "branch-a", name: "Branch A" }],
    setBranch: vi.fn(),
    key: (kind: string, scope: string) => [
      "ws",
      "business",
      kind,
      "actor",
      "owner",
      "revision",
      scope,
    ],
  }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { PettyCashTab } from "@/components/workspace/PettyCashTab";
const ws = {
  id: "business",
  role: "owner",
  status: "active",
  business_type: "supplier",
} as Workspace;
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function setup(readOnly = false) {
  mocks.read.mockResolvedValue({ opening: 100, received: 0, paid_out: 0, total: 0, entries: [] });
  mocks.save.mockResolvedValue("entry");
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PettyCashTab ws={ws} readOnly={readOnly} />
    </QueryClientProvider>,
  );
}
it("previews a cash entry before saving and retains the request key on an uncertain retry", async () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Add cash entry" }));
  fireEvent.change(screen.getByLabelText("Amount (TZS)"), { target: { value: "50" } });
  fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Fund top-up" } });
  fireEvent.click(screen.getByRole("button", { name: "Preview" }));
  expect(mocks.save).not.toHaveBeenCalled();
  mocks.save.mockRejectedValueOnce(new TypeError("Connection lost"));
  fireEvent.click(screen.getByRole("button", { name: "Save entry" }));
  await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.getByRole("button", { name: "Save entry" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Save entry" }));
  await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(2));
  const first = mocks.save.mock.calls[0]!,
    second = mocks.save.mock.calls[1]!;
  expect(first.slice(0, 3)).toEqual(["business", "branch-a", null]);
  expect(first[3]).toMatchObject({ kind: "received", amount: 50, description: "Fund top-up" });
  expect(second[4]).toBe(first[4]);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
it("keeps accounting report mode read-only", async () => {
  setup(true);
  await waitFor(() => expect(mocks.read).toHaveBeenCalled());
  expect(screen.queryByRole("button", { name: "Add cash entry" })).toBeNull();
  expect(await screen.findByText("Closing balance")).toBeVisible();
});
