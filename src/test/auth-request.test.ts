import { afterEach, expect, it, vi } from "vitest";
import { authRequest } from "@/lib/auth-request";

afterEach(() => vi.useRealTimers());

it("bounds an SDK request that never settles and clears the timer", async () => {
  vi.useFakeTimers();
  const result = authRequest(new Promise(() => {}));
  const rejected = expect(result).rejects.toThrow("Sign-in is taking too long");
  await vi.advanceTimersByTimeAsync(20000);
  await rejected;
  expect(vi.getTimerCount()).toBe(0);
});

it("preserves successful responses and clears the deadline", async () => {
  vi.useFakeTimers();
  const response = { error: null };
  expect(await authRequest(Promise.resolve(response))).toBe(response);
  expect(vi.getTimerCount()).toBe(0);
});
