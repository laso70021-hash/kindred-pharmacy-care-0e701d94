import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { ProductImage } from "@/components/common/ProductImage";

vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/public-product-images.functions", () => ({ detectPublicProductImages: vi.fn() }));
afterEach(cleanup);

it("shows uploaded photos and falls back for missing or broken photos", () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ProductImage product={{ name: "Uploaded medicine" }} src="/signed-photo" discover={false} />
      <ProductImage product={{ name: "Missing medicine" }} discover={false} />
    </QueryClientProvider>,
  );
  const uploaded = screen.getByRole("img", { name: "Uploaded medicine" });
  expect(uploaded).toHaveAttribute("src", "/signed-photo");
  expect(screen.getByRole("img", { name: "Default product image for Missing medicine" }))
    .toHaveAttribute("src", "/images/default-medicine.jpg");
  fireEvent.error(uploaded);
  expect(screen.getByRole("img", { name: "Default product image for Uploaded medicine" }))
    .toHaveAttribute("src", "/images/default-medicine.jpg");
});
