import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BusinessHoursDashboard } from "@/components/workspace/BusinessHoursDashboard";
import type { BusinessHoursDraft, BusinessHoursSnapshot } from "@/lib/business-hours-contract";
import type { Workspace } from "@/lib/pharmacy-types";

const service = vi.hoisted(() => ({
  load: vi.fn(),
  preview: vi.fn(),
  save: vi.fn(),
  blocker: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({ BusinessHoursService: service }));
vi.mock("@tanstack/react-router", () => ({
  useBlocker: (options: unknown) => service.blocker(options),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const configuration: BusinessHoursDraft = {
  enabled: true,
  timezone: "Africa/Dar_es_Salaam",
  report_mode: "calendar",
  turnover_time: "00:00",
  weekly: Array.from({ length: 7 }, () => ({
    enabled: true,
    open: "08:00",
    close: "20:00",
    always_open: false,
  })),
};
const status = {
  status: "open" as const,
  available: true,
  server_time: "2026-11-28T09:00:00Z",
  timezone: configuration.timezone,
  local_time: "2026-11-28T12:00:00",
  today: 6,
  today_schedule: configuration.weekly[6]!,
  active_window: null,
  next_window: null,
  next_opening_at: null,
  next_closing_at: "2026-11-28T17:00:00Z",
  next_change_at: "2026-11-28T17:00:00Z",
  progress: 33,
  continuous_hours: false,
};
let persisted: BusinessHoursSnapshot;
beforeEach(() => {
  vi.clearAllMocks();
  persisted = {
    configuration: structuredClone(configuration),
    status,
    server_time: status.server_time,
    can_edit: true,
    centralized: false,
    updated_at: null,
    updated_by: null,
    reporting_history: [],
  };
  service.load.mockImplementation(async () => structuredClone(persisted));
  service.preview.mockResolvedValue(status);
  service.save.mockImplementation(async (_id, draft) => {
    persisted = { ...persisted, configuration: structuredClone(draft) };
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
async function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BusinessHoursDashboard ws={{ id: "isolated", role: "owner" } as Workspace} />
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "Weekly Schedule" });
  return client;
}
it("copies a selected overnight schedule, preserves closed-day values and cancels without saving", async () => {
  await mount();
  fireEvent.change(screen.getByLabelText("Monday opening time"), { target: { value: "20:00" } });
  fireEvent.change(screen.getByLabelText("Monday closing time"), { target: { value: "06:00" } });
  fireEvent.click(screen.getByRole("button", { name: "Copy to all days" }));
  expect(screen.getByLabelText("Sunday closing time")).toHaveValue("06:00");
  expect(screen.getAllByText("Next day")).toHaveLength(7);
  fireEvent.click(screen.getByRole("switch", { name: "Sunday open" }));
  expect(screen.getByLabelText("Sunday closing time")).toBeDisabled();
  expect(screen.getByLabelText("Sunday closing time")).toHaveValue("06:00");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByLabelText("Sunday closing time")).toHaveValue("20:00");
  expect(service.save).not.toHaveBeenCalled();
});
it("applies presets only to the draft and confirms reset without changing reporting boundaries", async () => {
  await mount();
  fireEvent.change(screen.getByLabelText("Daily sales period (Report day)"), {
    target: { value: "custom" },
  });
  fireEvent.change(screen.getByLabelText("Report day from"), { target: { value: "06:00" } });
  expect(screen.getByLabelText("Report day to")).toHaveValue("05:59");
  fireEvent.click(screen.getByRole("button", { name: "Open 24/7" }));
  expect(screen.getByLabelText("Monday opening time")).toBeDisabled();
  expect(screen.getAllByText("24 hours", { selector: "span" })).toHaveLength(7);
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  fireEvent.click(screen.getByRole("button", { name: "Reset to default" }));
  expect(confirm).toHaveBeenCalledOnce();
  expect(screen.getByLabelText("Monday opening time")).toBeDisabled();
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Reset to default" }));
  expect(screen.getByLabelText("Monday opening time")).toHaveValue("08:00");
  expect(screen.getByLabelText("Report day from")).toHaveValue("06:00");
  fireEvent.click(screen.getByRole("button", { name: "Mon – Fri (08:00 – 20:00)" }));
  expect(screen.getByRole("switch", { name: "Saturday open" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  expect(service.save).not.toHaveBeenCalled();
});
it("rejects invalid breaks and persists the validated owner draft", async () => {
  await mount();
  fireEvent.change(screen.getByLabelText("Monday break start"), { target: { value: "12:00" } });
  expect(screen.getByRole("button", { name: "Save Changes" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Monday break end"), { target: { value: "13:00" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() =>
    expect(service.save).toHaveBeenCalledWith(
      "isolated",
      expect.objectContaining({
        weekly: expect.arrayContaining([
          expect.objectContaining({ break_start: "12:00", break_end: "13:00" }),
        ]),
      }),
    ),
  );
  await waitFor(() => expect(screen.getByRole("button", { name: "Save Changes" })).toBeDisabled());
  expect(persisted.configuration.weekly[1]!.break_start).toBe("12:00");
});
it("warns before workspace-local navigation and blocks it when discard is refused", async () => {
  await mount();
  fireEvent.click(screen.getByRole("switch", { name: "Enable business hours" }));
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  const outside = document.createElement("button");
  outside.textContent = "Other workspace tab";
  document.body.append(outside);
  const navigate = vi.fn();
  outside.addEventListener("click", navigate);
  fireEvent.click(outside);
  expect(confirm).toHaveBeenCalledOnce();
  expect(navigate).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  fireEvent.click(outside);
  expect(navigate).toHaveBeenCalledOnce();
  outside.remove();
});
it("exposes no write controls when server permission is denied", async () => {
  persisted.can_edit = false;
  await mount();
  expect(screen.getByRole("button", { name: "Open 24/7" })).toBeDisabled();
  expect(screen.getByRole("switch", { name: "Enable business hours" })).toBeDisabled();
  expect(service.preview).not.toHaveBeenCalled();
  expect(screen.getByRole("heading", { name: "Schedule Preview" })).toBeTruthy();
  expect(screen.getByText("Open now")).toBeTruthy();
});
it("renders server time and refreshes preview at the next schedule boundary", async () => {
  service.preview.mockResolvedValue({ ...status, next_change_at: "2026-11-28T09:00:01Z" });
  await mount();
  expect(await screen.findByText("Open now")).toBeTruthy();
  expect(screen.getByText(/Saturday.*12:00:00/)).toBeTruthy();
  expect(screen.getByText(/Closes Sat.*20:00/)).toBeTruthy();
  await waitFor(() => expect(service.preview.mock.calls.length).toBeGreaterThan(1), {
    timeout: 3000,
  });
});
it("retains unsaved changes after save failure", async () => {
  service.save.mockRejectedValue(new Error("Connection lost"));
  await mount();
  fireEvent.click(screen.getByRole("switch", { name: "Enable business hours" }));
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Save Changes" })).toBeEnabled());
  expect(screen.getByText("Unsaved changes")).toBeTruthy();
});
