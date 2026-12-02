import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProductImage } from "@/components/common/ProductImage";
import { PublicProductImageScan } from "@/components/common/PublicProductImageScan";
import { publicImageQueryKey } from "@/lib/public-product-images";
const detect = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/public-product-images.functions", () => ({ detectPublicProductImages: detect }));
const product = { name: "Panadol", strength: "500mg", dosage_form: "Tablet" };
const image = {
  url: "https://upload.wikimedia.org/photo.jpg",
  source: "https://commons.wikimedia.org/wiki/File:Photo.jpg",
  license: "CC BY 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  author: "Example",
  title: "Panadol 500mg Tablet",
};
const mount = (
  children: React.ReactNode,
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) => render(<QueryClientProvider client={client}>{children}</QueryClientProvider>);
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
describe("automatic product images", () => {
  it("uses an opt-in POS fallback at half opacity without replacing a supplied product photo", () => {
    detect.mockImplementationOnce(() => new Promise(() => {}));
    const fallback = (
      <img src="/images/pos-medicine-fallback.png" alt="POS fallback" className="opacity-50" />
    );
    const view = mount(<ProductImage product={product} fallback={fallback} />);
    expect(screen.getByAltText("POS fallback")).toHaveClass("opacity-50");
    view.unmount();
    mount(<ProductImage product={product} src="/actual-product.png" fallback={fallback} />);
    expect(screen.queryByAltText("POS fallback")).not.toBeInTheDocument();
    expect(screen.getByAltText(product.name)).toHaveAttribute("src", "/actual-product.png");
  });
  it("shows no default photo while automatic lookup is pending", () => {
    detect.mockImplementationOnce(() => new Promise(() => {}));
    mount(<ProductImage product={product} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
  it("removes a detected public image if it cannot load", async () => {
    detect.mockResolvedValue([{ image, error: null }]);
    mount(<ProductImage product={product} />);
    await waitFor(() => expect(screen.getByRole("img")).toHaveAttribute("src", image.url));
    fireEvent.error(screen.getByRole("img"));
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("resumes a full scan automatically after a temporary rate limit", async () => {
    detect
      .mockResolvedValueOnce([{ image: null, error: "Paused", retryAfterMs: 1 }])
      .mockResolvedValueOnce([{ image, error: null, retryAfterMs: 0 }]);
    mount(<PublicProductImageScan products={[product]} />);
    fireEvent.click(screen.getByRole("button", { name: /Detect missing images/ }));
    await screen.findByText(/Checked 1\/1 identities · 1 images found/);
    expect(detect).toHaveBeenCalledTimes(2);
  });
  it("automatically detects a missing photo and shows its attribution", async () => {
    detect.mockResolvedValue([{ image, error: null }]);
    mount(<ProductImage product={product} />);
    await waitFor(() =>
      expect(screen.getByRole("img", { name: "Panadol" })).toHaveAttribute("src", image.url),
    );
    expect(screen.getByRole("link")).toHaveAttribute("href", image.source);
    expect(detect).toHaveBeenCalledWith({ data: { products: [product] } });
  });
  it("preserves an uploaded photo without querying a third-party library", async () => {
    mount(<ProductImage product={product} src="https://our-storage.test/signed-photo" />);
    expect(screen.getByRole("img")).toHaveAttribute("src", "https://our-storage.test/signed-photo");
    expect(detect).not.toHaveBeenCalled();
  });
  it("keeps products usable on lookup failure and broken image URLs", async () => {
    detect.mockResolvedValue([{ image: null, error: "Library unavailable" }]);
    const { unmount } = mount(<ProductImage product={product} />);
    await waitFor(() => expect(detect).toHaveBeenCalledOnce());
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    unmount();
    mount(<ProductImage product={product} src="https://our-storage.test/broken" />);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
  it("scans old imports once per public identity, skips uploaded images, and fills the shared display cache", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    detect.mockResolvedValue([{ image, error: null }]);
    mount(
      <PublicProductImageScan
        products={[
          product,
          { ...product },
          { name: "Already uploaded", image_path: "tenant/photo" },
        ]}
      />,
      client,
    );
    fireEvent.click(screen.getByRole("button", { name: /Detect missing images/ }));
    await screen.findByText(/Checked 1\/1 identities · 1 images found/);
    expect(detect).toHaveBeenCalledWith({ data: { products: [product] } });
    expect(client.getQueryData(publicImageQueryKey(product))).toEqual(image);
  });
  it("reports unmatched separately from failures and offers original-source research links", async () => {
    detect.mockResolvedValue([
      { image: null, error: null },
      { image: null, error: "Provider down" },
    ]);
    mount(<PublicProductImageScan products={[product, { name: "Other" }]} />);
    fireEvent.click(screen.getByRole("button", { name: /Detect missing images/ }));
    await screen.findByText(/0 images found · 1 unmatched · 1 unavailable/);
    expect(screen.getByRole("link", { name: "Google Images" })).toHaveAttribute(
      "href",
      expect.stringContaining("google.com/search"),
    );
  });
});
