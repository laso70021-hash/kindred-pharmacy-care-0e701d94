import { describe, it, expect } from "vitest";
import { businessHostSlug, businessOrigin, businessSubdomainBase } from "@/lib/business-domain";
import { configuredAuthOrigin } from "@/lib/auth-origin.server";
describe("business addresses", () => {
  it.each([
    ["Issa", "issa"],
    ["Issa Pharmacy", "issa-pharmacy"],
    [" ADMIN ", "business"],
    ["---", "business"],
    ["你好", "business"],
  ])("normalizes %s on the client like the database", (name, expected) =>
    expect(businessSubdomainBase(name)).toBe(expected),
  );
  it("accepts only a single first-party tenant label", () => {
    expect(businessHostSlug("issa.afyadawa.co.tz")).toBe("issa");
    expect(businessHostSlug("www.afyadawa.co.tz")).toBeNull();
    expect(businessHostSlug("afyadawa.co.tz.evil.invalid")).toBeNull();
    expect(() => businessHostSlug("admin.afyadawa.co.tz")).toThrow();
    expect(() => businessHostSlug("a.b.afyadawa.co.tz")).toThrow();
    expect(() => businessOrigin("issa.evil")).toThrow();
  });
  it("requires an explicit first-party zone to expand the auth origin", () => {
    const request = new URL("https://issa.afyadawa.co.tz/api/cloudhike-auth");
    expect(() => configuredAuthOrigin("https://www.afyadawa.co.tz", request)).toThrow();
    expect(configuredAuthOrigin("https://www.afyadawa.co.tz", request, "afyadawa.co.tz")).toBe(
      request.origin,
    );
    for (const url of [
      "http://issa.afyadawa.co.tz",
      "https://issa.afyadawa.co.tz:444",
      "https://admin.afyadawa.co.tz",
      "https://issa.afyadawa.co.tz.evil.invalid",
    ])
      expect(() =>
        configuredAuthOrigin("https://www.afyadawa.co.tz", new URL(url), "afyadawa.co.tz"),
      ).toThrow();
    expect(() =>
      configuredAuthOrigin("https://app.other.invalid", request, "afyadawa.co.tz"),
    ).toThrow();
  });
});
