import { expect, it } from "vitest";
import { adminOverviewRecordsSchema } from "@/lib/admin-overview-records";
const valid = {
  pharmacyCount:3,pharmaciesInPeriod:1,userCount:16,usersInPeriod:2,planBusinesses:[],
  salesAll: 2480140,
  salesPeriod: 10000,
  ordersAll: 873,
  stockAlerts: 1834,
  ocr: 27,
  daily: [{ day: "2026-12-05", sales: 10000, orders: 5 }],
  businesses: [],
  products: [],
};
it("keeps all-time totals separate from the selected reporting period", () => {
  expect(adminOverviewRecordsSchema.parse(valid)).toMatchObject({
    salesAll: 2480140,
    salesPeriod: 10000,
    ordersAll: 873,
  });
});
it("accepts real zero totals but rejects absent or invalid reporting data", () => {
  expect(
    adminOverviewRecordsSchema.parse({ ...valid, salesAll: 0, ordersAll: 0, stockAlerts: 0 }),
  ).toMatchObject({ salesAll: 0, ordersAll: 0 });
  expect(() => adminOverviewRecordsSchema.parse({ ...valid, salesAll: undefined })).toThrow();
  expect(() => adminOverviewRecordsSchema.parse({ ...valid, salesAll: NaN })).toThrow();
});

it("keeps historical deleted products in the ranking without losing all metrics", () => {
  expect(
    adminOverviewRecordsSchema.parse({
      ...valid,
      products: [{ id: null, name: "Deleted product", amount: 50 }],
    }).products[0]?.id,
  ).toBe("deleted-product");
});
