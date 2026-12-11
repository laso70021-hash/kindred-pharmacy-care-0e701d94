import { describe, expect, it } from "vitest";
import { formatDateDeterministic } from "@/lib/utils";

describe("business date display", () => {
  it("leaves missing or invalid dates empty instead of inventing a billing date", () => {
    for (const value of [undefined, null, "", "invalid", new Date(NaN)]) {
      expect(formatDateDeterministic(value)).toBe("");
    }
  });

  it("preserves a valid custom service end date", () => {
    expect(formatDateDeterministic("2031-12-12T12:00:00Z")).toBe("12 Dec 2031");
  });
});
