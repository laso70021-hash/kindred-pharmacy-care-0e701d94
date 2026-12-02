import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PosMode } from "@/components/workspace/PosMode";
import { PosExitButton } from "@/components/workspace/PosExitButton";
import { AppInstallPrompt } from "@/components/pwa/AppInstallPrompt";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

it("isolates POS from the surrounding workspace and restores it on exit", () => {
  const background = document.createElement("section");
  background.textContent = "Admin banner";
  document.body.appendChild(background);
  const previous = document.body.style.overflow;
  const view = render(
    <PosMode>
      <input aria-label="Product search" />
      <p>Current sale</p>
    </PosMode>,
  );
  const pos = screen.getByRole("main", { name: "POS mode" });
  expect(pos.closest(".pos-focus-mode")?.parentElement).toBe(document.body);
  expect(background.inert).toBe(true);
  expect(document.body.style.overflow).toBe("hidden");
  expect(screen.getByRole("textbox", { name: "Product search" })).toHaveFocus();
  view.unmount();
  expect(background.inert).not.toBe(true);
  expect(document.body.style.overflow).toBe(previous);
  expect(document.querySelector(".pos-focus-mode")).toBeNull();
  background.remove();
});

it("keeps install popups outside the selling flow", () => {
  const app = render(<AppInstallPrompt enabled />);
  const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
    prompt: vi.fn(),
  });
  act(() => {
    window.dispatchEvent(event);
  });
  expect(screen.getByRole("dialog", { name: "Install AfyaDawa" })).toBeTruthy();
  const pos = render(
    <PosMode>
      <p>Current sale</p>
    </PosMode>,
  );
  expect(screen.queryByRole("dialog", { name: "Install AfyaDawa" })).toBeNull();
  pos.unmount();
  expect(screen.getByRole("dialog", { name: "Install AfyaDawa" })).toBeTruthy();
  app.unmount();
});

it("requires a deliberate discard before leaving a populated cart", () => {
  const exit = vi.fn();
  render(<PosExitButton hasCart busy={false} onExit={exit} />);
  fireEvent.click(screen.getByRole("button", { name: "Exit POS" }));
  expect(exit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Keep selling" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Exit POS" }));
  fireEvent.click(screen.getByRole("button", { name: "Discard cart & exit" }));
  expect(exit).toHaveBeenCalledTimes(1);
});

it("leaves an empty cart directly and disables exit while charging", () => {
  const exit = vi.fn();
  const view = render(<PosExitButton hasCart={false} busy onExit={exit} />);
  expect(screen.getByRole("button", { name: "Exit POS" })).toBeDisabled();
  view.rerender(<PosExitButton hasCart={false} busy={false} onExit={exit} />);
  fireEvent.click(screen.getByRole("button", { name: "Exit POS" }));
  expect(exit).toHaveBeenCalledTimes(1);
});
