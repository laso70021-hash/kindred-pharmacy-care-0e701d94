import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SmartImportReadiness } from "@/components/workspace/SmartImportReadiness";
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
describe("Smart Import readiness", () => {
  it("shows actionable grouped blockers and excludes deselected rows", () => {
    const focus = vi.fn();
    render(
      <SmartImportReadiness
        rows={[{ name: "First" }, { name: "Second" }]}
        scope="scope"
        mode="receive"
        issues={[
          { row: 2, column: "expiry_date", reason: "Use a valid date" },
          { row: 3, column: "supplier_name", reason: "Unknown supplier" },
        ]}
        excluded={new Set([1])}
        busy={false}
        validating={false}
        reviewed={true}
        onValidate={vi.fn()}
        onFocus={focus}
      />,
    );
    expect(screen.getByRole("region", { name: "Import readiness" })).toHaveTextContent(
      "Import needs 1 corrections",
    );
    expect(screen.getByText(/Choose the exact date/)).toBeInTheDocument();
    expect(screen.queryByText(/Unknown supplier/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Go to row 1" }));
    expect(focus).toHaveBeenCalledWith(0, "expiry_date");
  });
  it("debounces changed data, uses the latest validator and does not loop for equivalent server rows", () => {
    vi.useFakeTimers();
    const previous = vi.fn(),
      latest = vi.fn();
    const props = {
      rows: [{ name: "First" }],
      scope: "scope",
      mode: "receive",
      issues: [],
      excluded: new Set<number>(),
      busy: false,
      validating: false,
      reviewed: true,
      onValidate: previous,
      onFocus: vi.fn(),
    };
    const view = render(<SmartImportReadiness {...props} />);
    view.rerender(
      <SmartImportReadiness {...props} rows={[{ name: "Latest edit" }]} onValidate={latest} />,
    );
    vi.advanceTimersByTime(351);
    expect(previous).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
    view.rerender(
      <SmartImportReadiness {...props} rows={[{ name: "Latest edit" }]} onValidate={vi.fn()} />,
    );
    vi.advanceTimersByTime(1000);
    expect(latest).toHaveBeenCalledTimes(1);
  });
});
