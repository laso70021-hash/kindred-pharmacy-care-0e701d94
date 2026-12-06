import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("@/lib/contact.functions", () => ({ submitContact: vi.fn() }));
vi.mock("@/components/account/AccountMenu", () => ({ AccountMenu: () => null }));
import LandingPage from "@/components/landing/LandingPage";
afterEach(cleanup);
it("offers AVIF with WebP fallbacks, keeps hero eager and defers lower-page photos", () => {
  const { container } = render(
    <LandingPage
      onOpenDashboard={() => {}}
      onChoosePlan={() => {}}
      onSignIn={() => {}}
      isSignedIn={false}
      plans={[]}
      stats={{ pharmacies: 0, suppliers: 0, medicines: "0", accuracy: "0" }}
    />,
  );
  const pictures = container.querySelectorAll("picture");
  expect(pictures).toHaveLength(4);
  for (const picture of pictures) {
    expect(picture.querySelector("source")?.type).toBe("image/avif");
    expect(picture.querySelector("img")?.src).toMatch(/\.webp$/);
  }
  expect(screen.getAllByAltText("Afyadawa Pharmacist")[0]).not.toHaveAttribute("loading", "lazy");
  expect(screen.getByAltText("Modern Afyadawa Pharmacy")).toHaveAttribute("loading", "lazy");
  expect(screen.getByAltText("Afyadawa Dashboard in Laptop")).toHaveAttribute("loading", "lazy");
});
