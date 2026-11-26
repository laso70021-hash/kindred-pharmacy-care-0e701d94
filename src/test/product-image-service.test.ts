import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const query = {
    update: vi.fn(),
    eq: vi.fn(),
    or: vi.fn(),
    select: vi.fn(),
    maybeSingle: vi.fn(),
  };
  query.update.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.or.mockReturnValue(query);
  query.select.mockReturnValue(query);
  const bucket = {
    upload: vi.fn(async () => ({ error: null })),
    remove: vi.fn(async () => ({ error: null })),
  };
  return {
    query,
    bucket,
    result: { data: null as { id: string } | null, error: null as Error | null },
  };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn(() => mocks.query),
    storage: { from: vi.fn(() => mocks.bucket) },
  },
}));

import { EntryService } from "@/lib/pharmacy-service";

afterEach(() => {
  vi.clearAllMocks();
  mocks.result.data = null;
  mocks.result.error = null;
  mocks.query.maybeSingle.mockImplementation(async () => mocks.result);
});

describe("EntryService.photoIfMissing", () => {
  it("uses a conditional update and removes the upload if the product already has an image", async () => {
    mocks.query.maybeSingle.mockImplementation(async () => ({ data: null, error: null }));
    const file = new File(["photo"], "product.jpg", { type: "image/jpeg" });

    await expect(EntryService.photoIfMissing("pharmacy-1", "product-1", file)).rejects.toThrow(
      "No existing photo was changed",
    );

    expect(mocks.query.or).toHaveBeenCalledWith("image_url.is.null,image_url.eq.");
    expect(mocks.bucket.remove).toHaveBeenCalledWith([expect.any(String)]);
  });
});
