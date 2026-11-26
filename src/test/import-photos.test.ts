import { describe, expect, it } from "vitest";
import { matchPhotosToRows } from "@/lib/import-photos";

describe("matchPhotosToRows", () => {
  it("matches unique SKU and barcode filenames without case or punctuation differences", () => {
    const rows = [
      { name: "Paracetamol", sku: "PCM-500", barcode: "", brand_name: "" },
      { name: "Ibuprofen", sku: "IBU-200", barcode: "12345", brand_name: "" },
    ];
    const files = [{ name: "pcm500.PNG" }, { name: "123-45.jpg" }];

    expect([...matchPhotosToRows(rows, files)]).toEqual([
      [0, files[0]],
      [1, files[1]],
    ]);
  });

  it("skips ambiguous product names and duplicate photo filenames", () => {
    const rows = [
      { name: "Panadol", sku: "PAN-500", barcode: "", brand_name: "" },
      { name: "Panadol", sku: "PAN-EXTRA", barcode: "", brand_name: "" },
      { name: "Ibuprofen", sku: "IBU-200", barcode: "", brand_name: "" },
    ];
    const files = [{ name: "Panadol.jpg" }, { name: "IBU200.png" }, { name: "ibu-200.webp" }];

    expect([...matchPhotosToRows(rows, files)]).toEqual([]);
  });

  it("uses a unique SKU even when the product name is shared", () => {
    const rows = [
      { name: "Panadol", sku: "PAN-500", barcode: "", brand_name: "" },
      { name: "Panadol", sku: "PAN-EXTRA", barcode: "", brand_name: "" },
    ];
    const files = [{ name: "pan500.jpg" }];

    expect([...matchPhotosToRows(rows, files)]).toEqual([[0, files[0]]]);
  });

  it("does not treat a brand-only filename as a product match", () => {
    const rows = [{ name: "Medicine A", sku: "MED-A", barcode: "", brand_name: "Acme" }];
    const files = [{ name: "Acme.jpg" }];

    expect([...matchPhotosToRows(rows, files)]).toEqual([]);
  });
});
