import { expect, it } from "vitest";
import { dailyProductProfit, type DailySale } from "@/lib/daily-dashboard";
const sale = (
  items: DailySale["items"],
  total = 100,
  patch: Partial<DailySale> = {},
): DailySale => ({
  id: "sale",
  number: "SALE",
  total,
  at: "2026-12-02T08:00:00Z",
  userId: "employee",
  customerId: null,
  method: "cash",
  status: "paid",
  shiftId: null,
  items,
  ...patch,
});
it("ranks actual product profit using sale snapshots and allocates invoice discounts", () => {
  const result = dailyProductProfit([
    sale(
      [
        { productId: "a", name: "A", amount: 100, quantity: 2, unitCost: 20 },
        { productId: "b", name: "B", amount: 100, quantity: 1, unitCost: 10 },
      ],
      180,
    ),
  ]);
  expect(result.products).toEqual([
    { id: "b", name: "B", revenue: 90, cost: 10, profit: 80 },
    { id: "a", name: "A", revenue: 90, cost: 40, profit: 50 },
  ]);
});
it("preserves zero costs, zero-sale losses and recorded wholesale total costs", () => {
  const result = dailyProductProfit([
    sale([{ productId: "free", amount: 100, quantity: 1, unitCost: 0 }]),
    sale([{ productId: "loss", amount: 10, quantity: 1, unitCost: 4 }], 0),
    sale([{ productId: "bulk", amount: 20, quantity: 3, totalCost: 7.25 }], 20),
  ]);
  expect(result.products.find((row) => row.id === "free")?.profit).toBe(100);
  expect(result.products.find((row) => row.id === "loss")?.profit).toBe(-4);
  expect(result.products.find((row) => row.id === "bulk")?.profit).toBe(12.75);
});
it("excludes the entire product if any line lacks recorded costs, never using today’s inventory price", () => {
  const result = dailyProductProfit([
    sale([{ productId: "a", amount: 100, quantity: 1, unitCost: 10 }]),
    sale(
      [
        { productId: "a", amount: 100, quantity: 1, unitCost: null },
        { productId: "b", amount: 50, quantity: 1, unitCost: 20 },
      ],
      150,
    ),
  ]);
  expect(result.products.map((row) => row.id)).toEqual(["b"]);
  expect(result.incompleteProducts).toBe(1);
});
it("excludes refunded and void bills and conserves discounted pennies", () => {
  const items = ["a", "b", "c"].map((productId) => ({
    productId,
    amount: 1,
    quantity: 1,
    unitCost: 0,
  }));
  const result = dailyProductProfit([
    sale(items, 1),
    sale(items, 100, { status: "refunded" }),
    sale(items, 100, { status: "void" }),
  ]);
  expect(result.products.reduce((sum, row) => sum + Math.round(row.revenue * 100), 0)).toBe(100);
});

it("excludes collected tax from product profit", () => {
  const result = dailyProductProfit([
    sale([{ productId: "a", amount: 100, quantity: 2, unitCost: 20 }], 118, { tax: 18 }),
  ]);
  expect(result.products[0]).toMatchObject({ revenue: 100, cost: 40, profit: 60 });
});
