import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AppInstallPrompt } from "@/components/pwa/AppInstallPrompt";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});
function offer(outcome = "accepted") {
  const event = new Event("beforeinstallprompt", { cancelable: true });
  const prompt = vi.fn().mockResolvedValue({ outcome });
  Object.assign(event, { prompt });
  act(() => {
    window.dispatchEvent(event);
  });
  return { event, prompt };
}

it("opens the install offer but only invokes the native prompt on a click", async () => {
  render(<AppInstallPrompt enabled />);
  const { event, prompt } = offer();
  expect(event.defaultPrevented).toBe(true);
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(prompt).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Install app" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(prompt).toHaveBeenCalledTimes(1);
});

it("remembers Not now across mounts", () => {
  const view = render(<AppInstallPrompt enabled />);
  offer();
  fireEvent.click(screen.getByRole("button", { name: "Not now" }));
  view.unmount();
  render(<AppInstallPrompt enabled />);
  offer();
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("retains an early browser offer while sign-in is loading and hides after installation", () => {
  const view = render(<AppInstallPrompt enabled={false} />);
  offer();
  expect(screen.queryByRole("dialog")).toBeNull();
  view.rerender(<AppInstallPrompt enabled />);
  expect(screen.getByRole("dialog")).toBeTruthy();
  act(() => {
    window.dispatchEvent(new Event("appinstalled"));
  });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("does not offer installation in the installed app", () => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  render(<AppInstallPrompt enabled />);
  offer();
  expect(screen.queryByRole("dialog")).toBeNull();
  vi.unstubAllGlobals();
});
