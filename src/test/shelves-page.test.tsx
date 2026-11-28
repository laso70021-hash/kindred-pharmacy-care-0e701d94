import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { ShelvesTab } from "@/components/workspace/ShelvesTab";
import type { Workspace } from "@/lib/pharmacy-types";
const mocks = vi.hoisted(() => ({ save: vi.fn(async () => "shelf") }));
vi.mock("@/lib/pharmacy-service", () => ({
  WorkspaceService: {
    getShelves: async () => [],
    getBranches: async () => [{ id: "branch", name: "Main", is_main: true, is_active: true }],
    saveShelf: mocks.save,
  },
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function mount(status = "active") {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ShelvesTab ws={{ id: "business", role: "owner", status } as Workspace} />
    </QueryClientProvider>,
  );
}
it("creates a shelf in the chosen business branch and cancels without saving", async () => {
  mount();
  await waitFor(() => expect(screen.getByRole("button", { name: "Add shelf" })).not.toBeDisabled());
  fireEvent.click(screen.getByRole("button", { name: "Add shelf" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(mocks.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Add shelf" }));
  fireEvent.change(screen.getByLabelText("Shelf name"), { target: { value: "Front counter" } });
  fireEvent.change(screen.getByLabelText("Shelf code"), { target: { value: "A1" } });
  fireEvent.click(screen.getByRole("button", { name: "Save shelf" }));
  await waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith(
      "business",
      { name: "Front counter", code: "A1", branch_id: "branch", description: "", is_active: true },
      undefined,
    ),
  );
});
it("keeps expired accounts read-only", () => {
  mount("expired");
  expect(screen.queryByRole("button", { name: "Add shelf" })).toBeNull();
});
