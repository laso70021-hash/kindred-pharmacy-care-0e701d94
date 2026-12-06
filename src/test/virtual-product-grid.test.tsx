import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createRef } from "react";
import { VirtualProductGrid } from "@/components/workspace/VirtualProductGrid";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it("keeps a large product catalogue bounded to visible rows and overscan", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(500);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
  const items = Array.from({ length: 10000 }, (_, id) => ({ id, name: `Product ${id}` }));
  const ref = createRef<HTMLElement>();
  render(
    <section ref={ref}>
      <VirtualProductGrid
        items={items}
        scrollElement={ref}
        renderItem={(item) => <button key={item.id}>{item.name}</button>}
      />
    </section>,
  );
  const buttons = screen.getAllByRole("button");
  expect(buttons.length).toBeGreaterThan(0);
  expect(buttons.length).toBeLessThan(80);
  expect(buttons[0]).toHaveTextContent("Product 0");
  const scroller = buttons[0]!.closest("section")!;
  scroller.scrollTop = 100000;
  fireEvent.scroll(scroller);
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: /^Product 0$/ })).not.toBeInTheDocument(),
  );
  expect(screen.getAllByRole("button").length).toBeLessThan(80);
});
