import { describe, expect, it } from "vitest";
import { posAvailableStock, stockBusinessDay } from "@/lib/pos-stock";
import type { WsBatch, WsProduct } from "@/lib/pharmacy-types";
const product: WsProduct = {
  id: "p",
  name: "Fixture product",
  generic_name: "",
  sku: "FIXTURE",
  barcode: "",
  dosage_form: "",
  strength: "",
  cost_price: 1,
  selling_price: 2,
  min_stock_level: 0,
  is_prescription_required: false,
  image_path: null,
  image_src: null,
  branch_ids: ["HQ"],
  nearest_expiry: null,
  created_at: "2026-01-01T00:00:00Z",
  is_active: true,
  stock: 999,
  stock_by_branch: { HQ: 999 },
  reserved_by_branch: {},
};
const batch = (patch: Partial<WsBatch> = {}) =>
  ({
    product_id: "p",
    branch_id: "HQ",
    quantity: 3,
    expiry_date: "2030-01-01",
    days_to_expiry: 99,
    ...patch,
  }) as WsBatch;
describe("POS branch availability", () => {
  it("uses the Tanzania expiry day before UTC midnight", () => {
    expect(stockBusinessDay(new Date("2026-12-03T21:01:00Z"))).toBe("2026-12-04");
  });
  it("hides zero stock even when cached product totals say stock remains", () => {
    expect(
      posAvailableStock([product], [batch({ quantity: 0 })], "HQ", "2026-12-02").get("p"),
    ).toBe(0);
    expect(posAvailableStock([product], [], "HQ", "2026-12-02").get("p")).toBe(0);
  });
  it("excludes expired stock, other branches, inactive products and fully reserved stock", () => {
    expect(
      posAvailableStock(
        [product],
        [batch({ expiry_date: "2026-12-01", days_to_expiry: 99 }), batch({ branch_id: "OTHER" })],
        "HQ",
        "2026-12-02",
      ).get("p"),
    ).toBe(0);
    expect(
      posAvailableStock([{ ...product, is_active: false }], [batch()], "HQ", "2026-12-02").get("p"),
    ).toBe(0);
    expect(
      posAvailableStock(
        [{ ...product, reserved_by_branch: { HQ: 3 } }],
        [batch()],
        "HQ",
        "2026-12-02",
      ).get("p"),
    ).toBe(0);
    expect(posAvailableStock([product], [batch()], "", "2026-12-02").get("p")).toBe(0);
  });
  it("keeps sellable stock, including today, and reflects depletion on the next snapshot", () => {
    expect(
      posAvailableStock(
        [{ ...product, reserved_by_branch: { HQ: 1 } }],
        [batch({ expiry_date: "2026-12-02" })],
        "HQ",
        "2026-12-02",
      ).get("p"),
    ).toBe(2);
    expect(
      posAvailableStock([product], [batch({ quantity: 0 })], "HQ", "2026-12-02").get("p"),
    ).toBe(0);
  });
});
