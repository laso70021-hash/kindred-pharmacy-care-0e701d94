import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { retryModule } from "@/lib/module-recovery";
import { WorkspaceModuleBoundary } from "@/components/workspace/WorkspaceModuleBoundary";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("reloads a failed lazy import because resetting a React lazy promise cannot retry it", () => {
  const reload = vi.fn(),
    reset = vi.fn();
  retryModule(
    new TypeError("Failed to fetch dynamically imported module: /assets/old.js"),
    reset,
    reload,
  );
  expect(reload).toHaveBeenCalledOnce();
  expect(reset).not.toHaveBeenCalled();
  retryModule(new Error("Temporary rendering issue"), reset, reload);
  expect(reset).toHaveBeenCalledOnce();
});
it("contains a module crash so workspace navigation remains available", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  function Broken(): never {
    throw new Error("Module crashed");
  }
  render(
    <>
      <nav>Workspace navigation</nav>
      <WorkspaceModuleBoundary>
        <Broken />
      </WorkspaceModuleBoundary>
    </>,
  );
  expect(screen.getByText("Workspace navigation")).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("This module could not open");
});
