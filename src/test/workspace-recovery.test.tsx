import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Route } from "@/routes/_authenticated/pharmacy";

const openWorkspace = vi.hoisted(() => vi.fn());
vi.mock("@/lib/pharmacy-service", () => ({ WorkspaceService: { openWorkspace } }));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "owner" }, isSuperAdmin: true, isLoading: false }),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options, useSearch: () => ({ id: "shop" }) }),
  useNavigate: () => vi.fn(),
  Link: () => null,
}));
vi.mock("@/components/workspace/PharmacyWorkspace", () => ({
  PharmacyWorkspace: () => <input aria-label="Draft" />,
}));
const data = { ws: { id: "shop", role: "owner" }, choices: [] };
const timeout = Object.assign(new Error("signal timed out"), { code: "NATIVE_CONNECTION_FAILED" });
const key = ["workspaces", "owner", true, "active", "shop", null];
const Page = Route.options.component!;
let client: QueryClient;

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } });
  openWorkspace.mockReset().mockResolvedValue(data);
});
afterEach(() => {
  cleanup();
  client.clear();
});
function mount() {
  render(
    <QueryClientProvider client={client}>
      <Page />
    </QueryClientProvider>,
  );
}
it("automatically recovers from a first-load timeout", async () => {
  openWorkspace.mockRejectedValueOnce(timeout);
  mount();
  expect(await screen.findByLabelText("Draft")).toBeVisible();
  expect(openWorkspace).toHaveBeenCalledTimes(2);
});
it("keeps the current draft through a failed poll and a successful manual retry", async () => {
  mount();
  const draft = await screen.findByLabelText("Draft");
  fireEvent.change(draft, { target: { value: "unsaved" } });
  openWorkspace.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout);
  void client.invalidateQueries({ queryKey: key });
  const retry = await screen.findByRole("button", { name: "Retry now" });
  expect(screen.getByLabelText("Draft")).toHaveValue("unsaved");
  fireEvent.click(retry);
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  expect(screen.getByLabelText("Draft")).toHaveValue("unsaved");
});
it("blocks the workspace immediately when access is denied", async () => {
  client.setQueryData(key, data, { updatedAt: Date.now() - 30000 });
  openWorkspace.mockRejectedValue(Object.assign(new Error("Access denied"), { code: "42501" }));
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent("Access denied");
  expect(screen.queryByLabelText("Draft")).toBeNull();
  expect(openWorkspace).toHaveBeenCalledTimes(1);
  openWorkspace.mockRejectedValue(timeout);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText(/connection to your business/);
  expect(screen.queryByLabelText("Draft")).toBeNull();
});
it("does not fall back to old access after a prolonged outage", async () => {
  client.setQueryData(key, data, { updatedAt: Date.now() - 100000 });
  openWorkspace.mockRejectedValue(timeout);
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent("connection");
  expect(screen.queryByLabelText("Draft")).toBeNull();
  expect(screen.queryByText("signal timed out")).toBeNull();
});
