import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, it, expect, vi } from "vitest";
import { SmartImportFillTools } from "@/components/workspace/SmartImportFillTools";
afterEach(cleanup);
describe("Manual fill preview", () => {
  it("does not change the draft until preview approval and supports undo without overwriting later edits", () => {
    const onApply = vi.fn();
    const props = {
      rows: [{ category_name: "Existing category" }, { category_name: "" }],
      sources: ["file", "file"],
      excluded: new Set<number>(),
      busy: false,
      onApply,
    };
    const view = render(<SmartImportFillTools {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Fill Down" }));
    expect(screen.getByRole("button", { name: "Apply Fill" })).toBeEnabled();
    expect(onApply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Apply Fill" }));
    expect(onApply.mock.calls[0]?.[0][1].category_name).toBe("Existing category");
    view.rerender(
      <SmartImportFillTools
        {...props}
        rows={[{ category_name: "Existing category" }, { category_name: "User changed this" }]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Undo Fill" }));
    expect(onApply.mock.calls[1]?.[0][1].category_name).toBe("User changed this");
  });
});
