import { describe, expect, it } from "vitest";
import { projectOfflineInventory } from "@/lib/offline-inventory";
import type { WsProduct, WsBatch } from "@/lib/pharmacy-types";
import type { OfflineOperation } from "@/lib/offline-store";
const product: WsProduct = {
  id: "p",
  name: "Medicine",
  sku: "SKU",
  generic_name: "",
  barcode: "",
  dosage_form: "Tablet",
  strength: "",
  cost_price: 10,
  selling_price: 20,
  min_stock_level: 0,
  is_active: true,
  is_prescription_required: false,
  image_path: null,
  image_src: null,
  stock: 10,
  stock_by_branch: { a: 10 },
  branch_ids: ["a"],
  nearest_expiry: null,
  created_at: new Date().toISOString(),
};
const batch: WsBatch = {
  id: "b",
  product_id: "p",
  product_name: "Medicine",
  branch_id: "a",
  batch_number: "B",
  quantity: 10,
  cost_per_unit: 10,
  expiry_date: "2030-01-01",
  days_to_expiry: 100,
  received_date: "2026-11-26",
  created_at: new Date().toISOString(),
};
const op = (extra: Partial<OfflineOperation>): OfflineOperation => ({
  id: "operation",
  userId: "u",
  pharmacyId: "org",
  branchId: "a",
  kind: "sale",
  payload: { items: [{ product_id: "p", quantity: 2, unit_price: 20 }] },
  capturedAt: new Date().toISOString(),
  summary: "Sale",
  status: "pending",
  attempts: 0,
  ...extra,
});
describe("offline stock projections", () => {
  it("does not subtract stock for a server-confirmed rejected sale", () => {
    const result=projectOfflineInventory([product],[batch],[],[op({status:'review',confirmedRejected:true,rejectionCode:'PST01'})],'org','a',0);
    expect(result.products[0]?.stock).toBe(10);
    expect(result.batches[0]?.quantity).toBe(10);
  });
  it("receives and sells against one local projection without changing cached server rows", () => {
    const receive = op({
      kind: "receive",
      payload: {
        product_sku: "SKU",
        batch_number: "NEW",
        quantity: "5",
        cost_per_unit: "10",
        expiry_date: "2030-01-01",
      },
    });
    const result = projectOfflineInventory(
      [product],
      [batch],
      [],
      [receive, op({})],
      "org",
      "a",
      0,
    );
    expect(result.products[0]?.stock).toBe(13);
    expect(batch.quantity).toBe(10);
  });
  it("never applies another tenant or branch queue to the current stock", () => {
    expect(
      projectOfflineInventory(
        [product],
        [batch],
        [],
        [op({ pharmacyId: "other" }), op({ branchId: "b" })],
        "org",
        "a",
        0,
      ).products[0]?.stock,
    ).toBe(10);
  });
  it("removes the optimistic projection after a fresh confirmed server snapshot", () => {
    const confirmed = op({ status: "synced", confirmedAt: 100 });
    expect(
      projectOfflineInventory([product], [batch], [], [confirmed], "org", "a", 50).products[0]
        ?.stock,
    ).toBe(8);
    expect(
      projectOfflineInventory(
        [product],
        [{ ...batch, quantity: 8 }],
        [],
        [confirmed],
        "org",
        "a",
        200,
      ).products[0]?.stock,
    ).toBe(8);
  });
  it("does not make rejected stock receipts available for selling", () => {
    const receive = op({
      kind: "receive",
      status: "review",
      payload: { product_sku: "SKU", quantity: 99, expiry_date: "2030-01-01" },
    });
    expect(
      projectOfflineInventory([product], [batch], [], [receive], "org", "a", 0).products[0]?.stock,
    ).toBe(10);
  });
});
