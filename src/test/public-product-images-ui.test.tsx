import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProductImage } from "@/components/common/ProductImage";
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
  it("shows the catalogue fallback while automatic lookup is pending", () => {
    detect.mockImplementationOnce(() => new Promise(() => {}));
    mount(<ProductImage product={product} />);
    expect(screen.getByRole("img")).toHaveAttribute("src", "/images/default-medicine.jpg");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
  it("replaces a failed public image with the catalogue fallback and removes its credit", async () => {
    detect.mockResolvedValue([{ image, error: null }]);
    mount(<ProductImage product={product} />);
    await waitFor(() => expect(screen.getByRole("img")).toHaveAttribute("src", image.url));
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByRole("img")).toHaveAttribute("src", "/images/default-medicine.jpg");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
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
    expect(screen.getByRole("img")).toHaveAttribute("src", "/images/default-medicine.jpg");
    unmount();
    mount(<ProductImage product={product} src="https://our-storage.test/broken" />);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByRole("img")).toHaveAttribute("src", "/images/default-medicine.jpg");
  });
});
