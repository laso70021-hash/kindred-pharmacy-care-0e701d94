import { expect, it } from "vitest";
import { compactAxis, rankRecordedSales } from "@/lib/admin-overview";
it("aggregates ranking by stable id without merging distinct products with the same name", () => {
  expect(
    rankRecordedSales([
      { id: "a", name: "Medicine", amount: 100 },
      { id: "b", name: "Medicine", amount: 200 },
      { id: "a", name: "Medicine", amount: 150 },
    ]),
  ).toEqual([
    { id: "a", name: "Medicine", amount: 250 },
    { id: "b", name: "Medicine", amount: 200 },
  ]);
});
it("formats distinct small revenue ticks without rounding each value to the same 0.2M label", () => {
  expect([150000, 180000, 200000].map(compactAxis)).toEqual(["150K", "180K", "200K"]);
});
