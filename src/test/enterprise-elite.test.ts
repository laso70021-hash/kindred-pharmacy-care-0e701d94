import { describe, it, expect } from "vitest";
import {
  emptyEnterprise,
  hasEnterpriseAgreement,
  enterpriseEnabled,
  priceFromMarkup,
  markupFromPrice,
  ENTERPRISE_IMPORT_COLUMNS,
} from "@/lib/enterprise-elite";
describe("Enterprise Elite pricing and entitlements", () => {
  it("assigns agreements from requested services, dates, pricing or capacity including zero", () => {
    const empty = emptyEnterprise("business");
    expect(hasEnterpriseAgreement(empty)).toBe(false);
    expect(hasEnterpriseAgreement({ ...empty, active: true })).toBe(false);
    expect(hasEnterpriseAgreement({ ...empty, features: ["custom_imports"] })).toBe(true);
    expect(hasEnterpriseAgreement({ ...empty, price_tzs: 0 })).toBe(true);
    expect(hasEnterpriseAgreement({ ...empty, ai_monthly_tokens: 0 })).toBe(true);
    expect(hasEnterpriseAgreement({ ...empty, max_branches: 2 })).toBe(true);
    expect(hasEnterpriseAgreement({ ...empty, max_employees: 5 })).toBe(true);
    expect(hasEnterpriseAgreement({ ...empty, ends_at: "2027-01-01T00:00:00Z" })).toBe(true);
    expect(hasEnterpriseAgreement({ ...empty, note: "retained", retail_markup: 20 })).toBe(false);
  });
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
