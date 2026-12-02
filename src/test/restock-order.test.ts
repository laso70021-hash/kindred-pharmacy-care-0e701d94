import { expect, it } from "vitest";
import {
  restockNeeds,
  exactRestockMatch,
  addOrderCart,
  orderCartTotal,
  stockValueSummary,
} from "@/lib/restock-order";
import { stockValueSheet, orderSheet } from "@/lib/inventory-download";
import type { WsProduct } from "@/lib/pharmacy-types";
import type { CatalogItem } from "@/lib/pharmacy-service";
const product = (patch: Partial<WsProduct> = {}) =>
  ({
    id: "own",
    name: "Medicine",
    strength: "500 mg",
    dosage_form: "Capsule",
    stock: 0,
    min_stock_level: 10,
    is_active: true,
    ...patch,
  }) as WsProduct;
const item = (patch: Partial<CatalogItem> = {}) =>
  ({
    product_id: "s1",
    supplier_id: "supplier",
    name: "Medicine",
    strength: "500 mg",
    dosage_form: "Capsule",
    unit_price: 12.5,
    stock: 20,
    ...patch,
  }) as CatalogItem;
it("suggests only real low-stock needs, preserving zero configured targets as unknown quantities", () => {
  const needs = restockNeeds([
    product(),
    product({ id: "low", stock: 3 }),
    product({ id: "zero", min_stock_level: 0 }),
    product({ id: "ok", stock: 10 }),
    product({ id: "inactive", is_active: false }),
  ]);
  expect(needs.map((row) => row.quantity)).toEqual([10, 7, null]);
  expect(needs[0]?.reason).toBe("Out of stock");
});
it("never substitutes a different strength, dosage form, or ambiguous supplier listing", () => {
  expect(exactRestockMatch(product(), [item()])?.product_id).toBe("s1");
  expect(exactRestockMatch(product(), [item({ strength: "250 mg" })])).toBeNull();
  expect(exactRestockMatch(product(), [item({ dosage_form: "Tablet" })])).toBeNull();
  expect(exactRestockMatch(product(), [item(), item({ product_id: "s2" })])).toBeNull();
});
it("combines cart quantities and validates numerical input without silently inventing quantities", () => {
  const lines = addOrderCart(addOrderCart([], item(), 2), item(), 3);
  expect(lines).toHaveLength(1);
  expect(lines[0]?.quantity).toBe(5);
  expect(orderCartTotal(lines)).toBe(62.5);
  expect(() => addOrderCart(lines, item(), 0)).toThrow();
  expect(() => addOrderCart(lines, item(), 1.5)).toThrow();
  expect(() => addOrderCart(lines, item(), 1000000)).toThrow();
  expect(orderCartTotal(addOrderCart([], item({ unit_price: 0 }), 2))).toBe(0);
});
it("keeps missing batch costs distinct from zero and marks the complete valuation unavailable", () => {
  const rows = [
    {
      product: "=not a formula",
      sku: "S",
      branch: "Branch",
      batch: "B",
      expiry: "2027-01-01",
      quantity: 2,
      unitCost: null,
      value: null,
      expired: false,
    },
    {
      product: "Zero cost",
      sku: "Z",
      branch: "Branch",
      batch: "Z",
      expiry: "2020-01-01",
      quantity: 3,
      unitCost: 0,
      value: 0,
      expired: true,
    },
  ];
  expect(stockValueSummary(rows)).toMatchObject({
    total: null,
    knownValue: 0,
    quantity: 5,
    missing: 1,
  });
  const sheet = stockValueSheet({
    rows,
    asOf: "2026-12-02T00:00:00Z",
    basis: "Recorded batch costs",
    currency: "TZS",
  });
  expect(sheet[3]?.[6]).toBe("Cost unavailable");
  expect(sheet[4]?.[6]).toBe(0);
  expect(sheet.some((row) => row.includes("Incomplete — costs unavailable"))).toBe(true);
  const draft = orderSheet(addOrderCart([], item(), 2), {
    buyer: "Buyer",
    supplier: "Supplier",
    branch: "Branch",
    reference: "Draft",
    status: "Not submitted",
  });
  expect(draft.at(-1)?.at(-1)).toBe(25);
});
