import { afterEach, describe, expect, it, vi } from "vitest";
import { matchesProductImage } from "@/lib/public-product-images";
import { findPublicProductImage, selectCommonsImage } from "@/lib/public-product-images.server";

const product = { name: "Panadol", strength: "500 mg", dosage_form: "Tablets" };
const page = (overrides: Record<string, unknown> = {}) => ({
  title: "File:Panadol 500mg tablets box.jpg",
  imageinfo: [
    {
      mime: "image/jpeg",
      thumburl: "https://upload.wikimedia.org/wikipedia/commons/a/photo.jpg",
      descriptionurl: "https://commons.wikimedia.org/wiki/File:Panadol.jpg",
      extmetadata: {
        LicenseShortName: { value: "CC BY-SA 4.0" },
        LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/4.0/" },
        Artist: { value: '<a href="/user">Example Author</a>' },
      },
      ...overrides,
    },
  ],
});
afterEach(() => vi.unstubAllGlobals());
describe("public product image matching", () => {
  it("preserves decimal strengths and microgram units instead of matching a different dose", () => {
    const lowDose = { name: "ExampleBrand", strength: "0.5 mg", dosage_form: "Tablets" };
    expect(matchesProductImage(lowDose, "File:ExampleBrand 0.5mg tablets.jpg")).toBe(true);
    expect(matchesProductImage(lowDose, "File:ExampleBrand 5mg tablets 0.jpg")).toBe(false);
    expect(
      matchesProductImage(
        { name: "ExampleBrand", strength: "500 μg" },
        "File:ExampleBrand 500mcg.jpg",
      ),
    ).toBe(true);
    expect(
      matchesProductImage(
        { name: "ExampleBrand", strength: "500 μg" },
        "File:ExampleBrand 500g.jpg",
      ),
    ).toBe(false);
  });
  it("uses source description for a missing form but never invents a strength match", () => {
    expect(
      matchesProductImage(product, "File:Panadol 500mg.jpg", "500mg tablets in original packaging"),
    ).toBe(true);
    expect(
      matchesProductImage(
        product,
        "File:Panadol tablets.jpg",
        "500mg tablets in original packaging",
      ),
    ).toBe(false);
    expect(
      matchesProductImage(product, "File:Panadol 500mg capsules.jpg", "Tablets and capsules"),
    ).toBe(false);
  });
  it("matches complete brand, strength and form while normalizing spaces and plurals", () => {
    expect(matchesProductImage(product, "File:Panadol 500mg tablets box.jpg")).toBe(true);
  });
  it.each([
    "File:Panadol 650mg tablets.jpg",
    "File:Panadol 500mg syrup.jpg",
    "File:Panadol Extra 500mg tablets.jpg",
    "File:Hydrocodone Panadol 500mg tablets.jpg",
    "File:Panadol 500mg tablets structure.png",
    "File:Panadol.jpg",
  ])("rejects incomplete or different identity: %s", (title) => {
    expect(matchesProductImage(product, title)).toBe(false);
  });
  it("requires a permitted license, attribution, source and an allowlisted HTTPS image", () => {
    expect(selectCommonsImage(product, [page()])).toMatchObject({
      author: "Example Author",
      license: "CC BY-SA 4.0",
    });
    expect(
      selectCommonsImage(product, [page({ thumburl: "http://127.0.0.1/internal" })]),
    ).toBeNull();
    expect(
      selectCommonsImage(product, [
        page({ thumburl: "https://upload.wikimedia.org.evil.test/photo.jpg" }),
      ]),
    ).toBeNull();
    expect(
      selectCommonsImage(product, [
        page({ extmetadata: { LicenseShortName: { value: "All rights reserved" } } }),
      ]),
    ).toBeNull();
    expect(selectCommonsImage(product, [page({ mime: "image/svg+xml" })])).toBeNull();
    expect(
      selectCommonsImage(product, [page({ descriptionurl: "javascript:alert(1)" })]),
    ).toBeNull();
  });
  it("deduplicates simultaneous public identities and reuses results across callers", async () => {
    const fetcher = vi.fn(async (_input: unknown) => ({
      ok: true,
      json: async () => ({
        query: { pages: { 1: { ...page(), title: "File:SharedBrand 500mg tablets.jpg" } } },
      }),
    }));
    vi.stubGlobal("fetch", fetcher);
    const identity = { ...product, name: "SharedBrand" };
    const [a, b] = await Promise.all([
      findPublicProductImage(identity),
      findPublicProductImage(identity),
    ]);
    expect(a).not.toBeNull();
    expect(b).toEqual(a);
    expect(await findPublicProductImage(identity)).toEqual(a);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(String(fetcher.mock.calls[0]?.[0])).not.toContain("pharmacy");
  });
  it("does not cache a provider outage as a successful unmatched result", async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error("Network offline"))
      .mockResolvedValueOnce({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetcher);
    const identity = { name: "RetryBrand", strength: "500mg" };
    await expect(findPublicProductImage(identity)).rejects.toThrow("Network offline");
    expect(await findPublicProductImage(identity)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
