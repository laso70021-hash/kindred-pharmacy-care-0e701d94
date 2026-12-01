import { beforeEach, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({
  from: vi.fn(),
  pages: [] as unknown[][],
  error: null as { message: string } | null,
  count: 0,
  eq: vi.fn(),
  in: vi.fn(),
  range: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: db.from } }));
vi.mock("@/lib/management.functions", () => ({ sendRecordEmail: vi.fn() }));
import { PharmacyService } from "@/lib/pharmacy-service";
beforeEach(() => {
  vi.clearAllMocks();
  db.pages = [];
  db.error = null;
  db.count = 0;
  db.from.mockImplementation(() => {
    const query = {
      select: vi.fn(() => query),
      order: vi.fn(() => query),
      eq: db.eq.mockImplementation(() => query),
      in: db.in.mockImplementation(() => query),
      range: db.range.mockImplementation(async () => ({
        data: db.pages.shift() ?? [],
        error: db.error,
      })),
      then: (resolve: (result: unknown) => unknown) =>
        Promise.resolve({ count: db.count, error: db.error }).then(resolve),
    };
    return query;
  });
});
it("pages beyond the API row cap and requests confirmed payments only", async () => {
  db.pages = [
    Array.from({ length: 1000 }, (_, i) => ({
      id: `${i}`,
      amount_tzs: "100",
      reviewed_at: "2026-11-29T12:00:00Z",
    })),
    [{ id: "last", amount_tzs: "250", reviewed_at: "2026-11-29T12:00:00Z" }],
  ];
  const records = await PharmacyService.getConfirmedSubscriptionRevenue();
  expect(records).toHaveLength(1001);
  expect(records.at(-1)?.amount).toBe(250);
  expect(db.eq).toHaveBeenCalledWith("status", "confirmed");
  expect(db.range).toHaveBeenNthCalledWith(2, 1000, 1999);
});
it("fails visibly on missing confirmation data and database failures instead of returning zero", async () => {
  db.pages = [[{ id: "bad", amount_tzs: "100", reviewed_at: null }]];
  await expect(PharmacyService.getConfirmedSubscriptionRevenue()).rejects.toThrow("incomplete");
  db.error = { message: "Cannot read metrics" };
  await expect(PharmacyService.getRecordedCovloRequests()).rejects.toThrow("Cannot read metrics");
});
it("counts recorded completed Covlo requests and exact pending recommendations", async () => {
  db.pages = [[{ id: "completed", created_at: "2026-11-29T12:00:00Z" }]];
  expect(await PharmacyService.getRecordedCovloRequests()).toHaveLength(1);
  expect(db.eq).toHaveBeenCalledWith("status", "completed");
  db.count = 3;
  expect(await PharmacyService.getPendingRecommendationCounts()).toEqual({ safety: 3, restock: 3 });
  expect(db.eq).toHaveBeenCalledWith("status", "pending");
  expect(db.in).toHaveBeenCalledWith('category',['safety','expiry']);
  db.error = { message: "Count unavailable" };
  await expect(PharmacyService.getPendingRecommendationCounts()).rejects.toThrow(
    "Count unavailable",
  );
});
it('normalizes sale-item relations for the product ranking and rejects incomplete rows', async () => {
  db.pages = [[
    { id: 'line-a', product_id: 'p', total_price: '150', products: { name: 'Medicine' }, sales: { created_at: '2026-11-29T12:00:00Z' } },
    { id: 'line-b', product_id: 'p', total_price: '200', products: [{ name: 'Medicine' }], sales: [{ created_at: '2026-11-29T13:00:00Z' }] },
  ]];
  expect((await PharmacyService.getAdminProductSales()).map(row => row.amount)).toEqual([150, 200]);
  db.pages = [[{ id: 'broken', product_id: 'p', total_price: null, sales: null }]];
  await expect(PharmacyService.getAdminProductSales()).rejects.toThrow('incomplete');
});
