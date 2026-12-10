import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AdminWorkspaceBanner } from "@/components/workspace/AdminWorkspaceBanner";
const auth = vi.hoisted(() => ({ isSuperAdmin: false, isLoading: false }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...props }: React.ComponentProps<"a"> & { to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
afterEach(cleanup);
it.each(["pharmacy owner", "supplier owner"])(
  "hides the banner and admin return link for a normal %s",
  (account) => {
    auth.isSuperAdmin = false;
    auth.isLoading = false;
    render(<AdminWorkspaceBanner businessName={`Normal ${account}`} viewingAsAdmin={false} />);
    expect(
      screen.queryByRole("complementary", { name: "Platform administrator view" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/as platform administrator/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Return to admin dashboard" }),
    ).not.toBeInTheDocument();
  },
);
it.each([
  [false, false, true, false],
  [false, false, false, false],
  [true, true, true, false],
  [true, false, false, false],
  [true, false, true, true],
])(
  "gates the banner by verified platform access and admin viewing mode (%s, %s, %s)",
  (admin, loading, viewing, visible) => {
    auth.isSuperAdmin = admin;
    auth.isLoading = loading;
    render(<AdminWorkspaceBanner businessName="Example Supplier" viewingAsAdmin={viewing} />);
    expect(!!screen.queryByRole("complementary", { name: "Platform administrator view" })).toBe(
      visible,
    );
    if (visible)
      expect(screen.getByRole("link", { name: "Return to admin dashboard" })).toHaveAttribute(
        "href",
        "/admin",
      );
  },
);
