import { expect, it, vi } from "vitest";
import { adminListNeeds, shareAdminRead } from "@/lib/admin-list-needs";
it("requests only dashboard features, recommendations and activity; reports retain financial dependencies", () => {
  expect(adminListNeeds("dashboard")).toEqual(["features", "recommendations", "activity"]);
  expect(adminListNeeds("products")).toEqual(["products"]);
  expect(adminListNeeds("reports")).toEqual(["sales", "purchases", "expenses"]);
  expect(adminListNeeds("businesses")).toEqual([]);
});
it("shares concurrent reads for one actor and retires results before a later refresh", async () => {
  const pending = new Map<string, Promise<unknown>>();
  let finish!: (value: string[]) => void;
  const read = vi.fn(
    () =>
      new Promise<string[]>((resolve) => {
        finish = resolve;
      }),
  );
  const a = shareAdminRead(pending, "actor", "users", read),
    b = shareAdminRead(pending, "actor", "users", read);
  expect(read).toHaveBeenCalledTimes(1);
  finish(["ready"]);
  expect(await a).toEqual(["ready"]);
  expect(await b).toEqual(["ready"]);
  expect(pending.size).toBe(0);
  await shareAdminRead(pending, "actor", "users", async () => ["fresh"]);
});
it("does not share in-flight results between different actors", async () => {
  const pending = new Map<string, Promise<unknown>>();
  const read = vi.fn(async () => []);
  await Promise.all([
    shareAdminRead(pending, "one", "users", read),
    shareAdminRead(pending, "two", "users", read),
  ]);
  expect(read).toHaveBeenCalledTimes(2);
});
