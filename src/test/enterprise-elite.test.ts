import { describe, it, expect } from "vitest";
import {
  emptyEnterprise,
  enterpriseEnabled,
  priceFromMarkup,
  markupFromPrice,
  ENTERPRISE_IMPORT_COLUMNS,
} from "@/lib/enterprise-elite";
describe("Enterprise Elite pricing and entitlements", () => {
  it("matches the supplied retail/wholesale example without rounding the driver to an integer", () => {
    expect(markupFromPrice(1500, 2500)).toBeCloseTo(66.6666667);
    expect(markupFromPrice(1500, 1897.5)).toBe(26.5);
    expect(priceFromMarkup(1500, 26.5)).toBe(1897.5);
    expect(priceFromMarkup(1500, 66.6666667)).toBe(2500);
    expect(markupFromPrice(0, 2500)).toBeNull();
  });
  it("requires active assigned unexpired services without affecting ordinary plans", () => {
    const cfg = emptyEnterprise("business");
    expect(enterpriseEnabled(cfg, "custom_imports")).toBe(false);
    cfg.active = true;
    expect(enterpriseEnabled(cfg, "custom_imports")).toBe(false);
    cfg.features = ["custom_imports"];
    expect(enterpriseEnabled(cfg, "custom_imports")).toBe(true);
    cfg.ends_at = "2026-12-01T00:00:00Z";
    expect(enterpriseEnabled(cfg, "custom_imports", Date.parse("2026-12-11"))).toBe(false);
  });
  it("retains exact supplied template column order", () => {
    expect(ENTERPRISE_IMPORT_COLUMNS.products).toEqual([
      "Product Name",
      "Barcode",
      "Category",
      "Min Stock",
      "Type",
    ]);
    expect(ENTERPRISE_IMPORT_COLUMNS.stock).toEqual([
      "Code",
      "Product Name",
      "Buy Price",
      "Sell Price",
      "Quantity",
    ]);
  });
});
