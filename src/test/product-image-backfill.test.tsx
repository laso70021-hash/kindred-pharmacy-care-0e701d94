import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProductImageBackfill } from "@/components/workspace/ProductImageBackfill";
import { EntryService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";

vi.mock("@/lib/pharmacy-service", () => ({ EntryService: { photoIfMissing: vi.fn() } }));

const ws: Workspace = {
  id: "pharmacy-1",
  name: "Test pharmacy",
  business_type: "pharmacy",
  city: null,
  role: "admin",
  status: "active",
  plan_name: "Essential",
  plan_slug: "essential",
  limits: { max_branches: 1, max_employees: 3 },
  trial_ends_at: null,
  subscription_ends_at: null,
};
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ProductImageBackfill", () => {
  it("matches and applies photos to missing products without replacing existing photos", async () => {
    const file = new File(["image"], "PCM500.jpg", { type: "image/jpeg" });
    const onRefresh = vi.fn(async () => {});
    render(
      <ProductImageBackfill
        ws={ws}
        products={[
          { id: "product-1", name: "Paracetamol", sku: "PCM-500", image_url: "" },
          {
            id: "product-2",
            name: "Ibuprofen",
            sku: "IBU-200",
            image_url: "pharmacy-1/existing.jpg",
          },
        ]}
        loading={false}
        error={null}
        disabled={false}
        onRefresh={onRefresh}
      />,
    );

    fireEvent.change(screen.getByLabelText("Upload product photos for existing products"), {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply 1 matched photos" }));

    await waitFor(() =>
      expect(EntryService.photoIfMissing).toHaveBeenCalledWith("pharmacy-1", "product-1", file),
    );
    expect(EntryService.photoIfMissing).toHaveBeenCalledTimes(1);
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it("does not offer an automatic match for ambiguous product names", () => {
    const file = new File(["image"], "Panadol.jpg", { type: "image/jpeg" });
    render(
      <ProductImageBackfill
        ws={ws}
        products={[
          { id: "product-1", name: "Panadol", sku: "PAN-500", image_url: "" },
          { id: "product-2", name: "Panadol", sku: "PAN-EXTRA", image_url: "" },
        ]}
        loading={false}
        error={null}
        disabled={false}
        onRefresh={vi.fn(async () => {})}
      />,
    );

    fireEvent.change(screen.getByLabelText("Upload product photos for existing products"), {
      target: { files: [file] },
    });

    expect(screen.getByText(/No unique filename matches/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Apply .* matched photos/ }),
    ).not.toBeInTheDocument();
  });
});
