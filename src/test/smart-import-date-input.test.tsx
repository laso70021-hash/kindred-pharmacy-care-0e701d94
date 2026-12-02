import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SmartImportDateInput } from "@/components/workspace/SmartImportDateInput";
afterEach(cleanup);
it("offers a native calendar and keeps invalid source text visible instead of silently discarding it", () => {
  const change = vi.fn();
  const view = render(
    <SmartImportDateInput
      value="2031/1/12"
      label="Expiry"
      id="expiry"
      disabled={false}
      onChange={change}
    />,
  );
  expect(screen.getByLabelText("Expiry")).toHaveAttribute("type", "date");
  expect(screen.getByLabelText("Expiry")).toHaveValue("2031-01-12");
  expect(screen.getByLabelText("Expiry formatted")).toHaveTextContent("01/12/2031");
  expect(screen.getByText(/Entered: 2031\/1\/12/)).toBeInTheDocument();
  view.rerender(
    <SmartImportDateInput
      value="2031/2/30"
      label="Expiry"
      id="expiry"
      disabled={false}
      onChange={change}
    />,
  );
  expect(screen.getByLabelText("Expiry")).toHaveValue("");
  expect(screen.getByText(/Entered: 2031\/2\/30/)).toBeInTheDocument();
  expect(change).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Expiry"), { target: { value: "2032-04-05" } });
  expect(change).toHaveBeenCalledWith("2032-04-05");
});
