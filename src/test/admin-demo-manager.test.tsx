import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  admin: true,
  registry: vi.fn(),
  mark: vi.fn(),
  preview: vi.fn(),
  remove: vi.fn(),
  cleanup: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ isSuperAdmin: state.admin, user: { id: "admin" } }),
}));
vi.mock("@/lib/pharmacy-service", () => ({ AdminDemoService: state }));
import { AdminDemoManager } from "@/components/dashboard/AdminDemoManager";
const businesses = [
  { id: "a", name: "Supplier Demo", business_type: "supplier", status: "active", is_demo: true },
  { id: "b", name: "Pharmacy Demo", business_type: "pharmacy", status: "active", is_demo: true },
  { id: "c", name: "Demo name only", business_type: "pharmacy", status: "active", is_demo: false },
];
const preview = {
  targets: businesses.slice(0, 2),
  counts: [{ table: "sales", count: 4 }],
  total_rows: 20,
  files: 2,
  hash: "a".repeat(32),
  blockers: [],
};
beforeEach(() => {
  vi.clearAllMocks();
  state.admin = true;
  state.registry.mockResolvedValue({ businesses, jobs: [] });
  state.preview.mockResolvedValue(preview);
  state.mark.mockResolvedValue(undefined);
  state.remove.mockResolvedValue({ job_id: "job", deleted: true, pending_files: 0 });
});
afterEach(cleanup);
function open() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}
    >
      <AdminDemoManager onChanged={vi.fn()} />
    </QueryClientProvider>,
  );
  if (state.admin) fireEvent.click(screen.getByRole("button", { name: "Manage demo businesses" }));
}
it("hides all demo controls from ordinary accounts", () => {
  state.admin = false;
  open();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(state.registry).not.toHaveBeenCalled();
});
it("requires an explicit classification and exact business name, regardless of a Demo name", async () => {
  open();
  expect(await screen.findByRole("checkbox", { name: "Select Demo name only" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Mark as demo" }));
  expect(screen.getByRole("button", { name: "Confirm classification" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Type the exact business name"), {
    target: { value: "demo name only" },
  });
  expect(screen.getByRole("button", { name: "Confirm classification" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Type the exact business name"), {
    target: { value: "Demo name only" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Confirm classification" }));
  await waitFor(() => expect(state.mark).toHaveBeenCalledWith("c", true, "Demo name only"));
  expect(state.remove).not.toHaveBeenCalled();
});
it("requires a reviewed preview and typed confirmation, and freezes a failed deletion for safe retry", async () => {
  state.remove.mockRejectedValueOnce(new Error("Connection interrupted"));
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Select all marked demos" }));
  fireEvent.click(screen.getByRole("button", { name: "Preview deletion" }));
  expect(await screen.findByRole("region", { name: "Demo deletion preview" })).toHaveTextContent(
    "20",
  );
  expect(state.remove).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Permanently delete selected demos" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Type DELETE DEMOS to confirm"), {
    target: { value: "DELETE DEMOS" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Permanently delete selected demos" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Connection interrupted");
  expect(screen.getByRole("checkbox", { name: "Select Supplier Demo" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Retry same deletion" }));
  await waitFor(() => expect(state.remove).toHaveBeenCalledTimes(2));
  expect(state.remove.mock.calls[0]).toEqual(state.remove.mock.calls[1]);
  expect(state.remove.mock.calls[0]?.slice(0, 2)).toEqual([["a", "b"], "a".repeat(32)]);
});
it("blocks deletion of shared records and allows a fresh preview", async () => {
  state.preview.mockResolvedValue({
    ...preview,
    blockers: [
      {
        record_type: "orders",
        reason: "Linked records outside the selected demos must be preserved",
      },
    ],
  });
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Select all marked demos" }));
  fireEvent.click(screen.getByRole("button", { name: "Preview deletion" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Deletion blocked");
  expect(
    screen.queryByRole("button", { name: "Permanently delete selected demos" }),
  ).not.toBeInTheDocument();
  expect(state.remove).not.toHaveBeenCalled();
});
