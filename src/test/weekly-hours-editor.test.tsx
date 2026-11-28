import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { WeeklyHoursEditor } from "@/components/workspace/WeeklyHoursEditor";
import { DEFAULT_SHIFT_RULES, type OperatingHours } from "@/lib/shift-management";
afterEach(cleanup);
function Editor() {
  const [value, setValue] = useState<OperatingHours>(DEFAULT_SHIFT_RULES);
  return <WeeklyHoursEditor value={value} onChange={setValue} />;
}
it("copies Monday then permits individual day changes without mutating saved defaults", () => {
  render(<Editor />);
  fireEvent.change(screen.getByLabelText("Monday closes"), { target: { value: "23:00" } });
  fireEvent.click(screen.getByRole("button", { name: "Apply Monday to all days" }));
  expect(screen.getByLabelText("Sunday closes")).toHaveValue("23:00");
  fireEvent.change(screen.getByLabelText("Tuesday closes"), { target: { value: "21:00" } });
  expect(screen.getByLabelText("Monday closes")).toHaveValue("23:00");
  expect(DEFAULT_SHIFT_RULES.close).toBe("20:00");
});
it("marks all days explicitly 24 hours and disables ambiguous equal-time editing", () => {
  render(<Editor />);
  fireEvent.click(screen.getByRole("button", { name: "Mark as 24/7" }));
  expect(screen.getByLabelText("Sunday opens")).toBeDisabled();
  expect(screen.getByLabelText("Monday closes")).toBeDisabled();
  expect(
    screen.getAllByRole("checkbox").filter((c) => (c as HTMLInputElement).checked),
  ).toHaveLength(14);
});
