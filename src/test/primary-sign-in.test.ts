import { expect, it, vi } from "vitest";
import { retryPrimarySignIn } from "@/lib/primary-sign-in";
it("recovers a primary transport timeout without entering backup verification", async () => {
  const success = { data: { session: "verified" }, error: null };
  const attempt = vi
    .fn()
    .mockResolvedValueOnce({ error: { name: "TimeoutError" } })
    .mockResolvedValueOnce(success);
  expect(await retryPrimarySignIn(attempt)).toBe(success);
  expect(attempt).toHaveBeenCalledTimes(2);
});
it.each([400, 401, 403, 422, 429])(
  "does not retry or bypass a primary authentication denial (%s)",
  async (status) => {
    const denied = { error: { status, message: "Denied" } };
    const attempt = vi.fn().mockResolvedValue(denied);
    expect(await retryPrimarySignIn(attempt)).toBe(denied);
    expect(attempt).toHaveBeenCalledOnce();
  },
);
it("treats a credential rejection after a transient outage as final", async () => {
  const denied = { error: { status: 400, message: "Invalid login credentials" } };
  const attempt = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("fetch failed"))
    .mockResolvedValueOnce(denied);
  expect(await retryPrimarySignIn(attempt)).toBe(denied);
  expect(attempt).toHaveBeenCalledTimes(2);
});
it("bounds repeated provider failures to two attempts", async () => {
  const error = { error: { status: 503 } };
  const attempt = vi.fn().mockResolvedValue(error);
  expect(await retryPrimarySignIn(attempt)).toBe(error);
  expect(attempt).toHaveBeenCalledTimes(2);
});
