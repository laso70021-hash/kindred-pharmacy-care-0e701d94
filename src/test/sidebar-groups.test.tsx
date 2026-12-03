import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceSidebarGroup } from "@/components/workspace/WorkspaceSidebarGroup";
import { useSidebarGroups } from "@/hooks/useSidebarGroups";

function Navigation({
  user = "one",
  business = "hq",
  page = "overview",
  onDrawerClick = () => {},
}: {
  user?: string;
  business?: string;
  page?: string;
  onDrawerClick?: () => void;
}) {
  const preferences = useSidebarGroups(
    user,
    business,
    page,
    page === "staff" ? "Operations" : "Main",
  );
  return (
    <div onClick={onDrawerClick}>
      <WorkspaceSidebarGroup
        label="Main"
        open={preferences.isExpanded("Main")}
        onOpenChange={(open) => preferences.setExpanded("Main", open)}
      >
        <button>Dashboard</button>
      </WorkspaceSidebarGroup>
      <WorkspaceSidebarGroup
        label="Operations"
        open={preferences.isExpanded("Operations")}
        onOpenChange={(open) => preferences.setExpanded("Operations", open)}
      >
        <button>Staff &amp; Roles</button>
      </WorkspaceSidebarGroup>
    </div>
  );
}
beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
describe("workspace sidebar groups", () => {
  it("remembers collapsed groups after remount and opens the newly active page group", () => {
    const first = render(<Navigation />);
    fireEvent.click(screen.getByRole("button", { name: "Collapse Operations" }));
    expect(screen.queryByRole("button", { name: "Staff & Roles" })).not.toBeInTheDocument();
    first.unmount();
    const next = render(<Navigation />);
    expect(screen.getByRole("button", { name: "Expand Operations" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    next.rerender(<Navigation page="staff" />);
    expect(screen.getByRole("button", { name: "Collapse Operations" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByRole("button", { name: "Staff & Roles" })).toBeVisible();
  });
  it("keeps group clicks inside the mobile drawer while item clicks still reach its close handler", () => {
    const drawer = vi.fn();
    render(<Navigation onDrawerClick={drawer} />);
    fireEvent.click(screen.getByRole("button", { name: "Collapse Operations" }));
    fireEvent.click(screen.getByRole("button", { name: "Expand Operations" }));
    expect(drawer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Staff & Roles" }));
    expect(drawer).toHaveBeenCalledOnce();
  });
  it("isolates saved preferences between users and businesses", () => {
    const view = render(<Navigation />);
    fireEvent.click(screen.getByRole("button", { name: "Collapse Operations" }));
    view.rerender(<Navigation business="warehouse" />);
    expect(screen.getByRole("button", { name: "Staff & Roles" })).toBeVisible();
    view.rerender(<Navigation user="two" />);
    expect(screen.getByRole("button", { name: "Staff & Roles" })).toBeVisible();
    view.rerender(<Navigation />);
    expect(screen.getByRole("button", { name: "Expand Operations" })).toBeVisible();
  });
  it("still toggles when browser storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Storage blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage blocked");
    });
    render(<Navigation />);
    fireEvent.click(screen.getByRole("button", { name: "Collapse Operations" }));
    expect(screen.getByRole("button", { name: "Expand Operations" })).toBeVisible();
  });
});
