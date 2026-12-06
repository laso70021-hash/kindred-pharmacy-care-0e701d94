import { expect, it } from "vitest";
import { configuredAuthOrigin } from "@/lib/auth-origin.server";
const request = new URL("https://app.example.invalid/api/cloudhike-auth?ignored=private");
it("normalizes whitespace, root slash, host casing and default HTTPS port", () => {
  expect(configuredAuthOrigin("  https://APP.example.invalid:443/\r\n", request)).toBe(
    request.origin,
  );
});
it.each([undefined, "", "  "])(
  "identifies missing configuration without falling back to the request origin: %j",
  (value) => {
    expect(() => configuredAuthOrigin(value, request)).toThrow(
      expect.objectContaining({ code: "AUTH_ORIGIN_NOT_CONFIGURED" }),
    );
  },
);
it.each([
  "not-a-url",
  "https://user:secret@app.example.invalid",
  "https://app.example.invalid/path",
  "https://app.example.invalid/?secret=value",
  "https://app.example.invalid/#secret",
  "http://app.example.invalid",
])("rejects invalid configured origins without returning their contents: %s", (value) => {
  try {
    configuredAuthOrigin(value, request);
    throw Error("Expected rejection");
  } catch (error) {
    expect(error).toMatchObject({ code: "AUTH_ORIGIN_INVALID" });
    expect(error).not.toHaveProperty("website.configuredOrigin");
  }
});
it("distinguishes a mismatch and exposes only public origins, without paths or query strings", () => {
  expect(() => configuredAuthOrigin("https://other.example.invalid/", request)).toThrow(
    expect.objectContaining({
      code: "AUTH_ORIGIN_MISMATCH",
      website: { configuredOrigin: "https://other.example.invalid", requestOrigin: request.origin },
    }),
  );
});
it("accepts an explicitly configured loopback development origin", () => {
  expect(
    configuredAuthOrigin("http://127.0.0.1:8081/", new URL("http://127.0.0.1:8081/auth")),
  ).toBe("http://127.0.0.1:8081");
});
