import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { usePosMode } from "@/hooks/usePosMode";
afterEach(cleanup);
function Sale() {
  const [quantity, setQuantity] = useState("2");
  return (
    <input
      aria-label="Cart quantity"
      value={quantity}
      onChange={(e) => setQuantity(e.target.value)}
    />
  );
}
function Frame() {
  const mode = usePosMode("pos");
  return (
    <div>
      <button aria-pressed={mode.focused} onClick={mode.toggle}>
        {mode.focused ? "Exit POS" : "POS mode"}
      </button>
      <Sale />
    </div>
  );
}
it("restores the workspace frame without discarding the sale", () => {
  render(<Frame />);
  fireEvent.change(screen.getByLabelText("Cart quantity"), { target: { value: "4" } });
  fireEvent.click(screen.getByRole("button", { name: "POS mode" }));
  expect(screen.getByRole("button", { name: "Exit POS" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "Exit POS" }));
  expect(screen.getByLabelText("Cart quantity")).toHaveValue("4");
});
it("lets Escape close a dialog before leaving POS mode", () => {
  render(<Frame />);
  fireEvent.click(screen.getByRole("button", { name: "POS mode" }));
  const dialog = document.createElement("div");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  document.body.append(dialog);
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.getByRole("button", { name: "Exit POS" })).toBeInTheDocument();
  dialog.remove();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.getByRole("button", { name: "POS mode" })).toBeInTheDocument();
});
