import { expect, it } from "vitest";
import { isShiftReportPath } from "@/lib/shift-report-link";
it("only retains internal shift report links across sign-in", () => {
  expect(
    isShiftReportPath(
      "/pharmacy?id=11111111-1111-1111-1111-111111111111#shifts/22222222-2222-2222-2222-222222222222",
    ),
  ).toBe(true);
  for (const path of [
    "https://evil.test",
    "//evil.test",
    "/admin",
    "/pharmacy?id=bad#shifts/bad",
    "/pharmacy?id=11111111-1111-1111-1111-111111111111&redirect=https://evil.test#shifts/22222222-2222-2222-2222-222222222222",
  ])
    expect(isShiftReportPath(path)).toBe(false);
});
