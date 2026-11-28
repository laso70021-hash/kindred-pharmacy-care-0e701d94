import { expect, it } from "vitest";
import { businessProfileValues, profileValidation, safeBusinessUrl } from "@/lib/business-profile";
it("validates southern hemisphere coordinates, both coordinates and international WhatsApp", () => {
  expect(
    profileValidation({ latitude: "-6.7906", longitude: "39.2632", whatsapp: "+255712345678" }),
  ).toEqual([]);
  expect(profileValidation({ latitude: "0", longitude: "0" })).toEqual([]);
  for (const row of [
    { latitude: "91", longitude: "0" },
    { latitude: "0", longitude: "181" },
    { latitude: "-6.79", longitude: "" },
    { whatsapp: "0712345678" },
  ])
    expect(profileValidation(row).length).toBeGreaterThan(0);
});
it("rejects unsafe links, embedded credentials and deceptive social domains", () => {
  for (const url of [
    "javascript:alert(1)",
    "https://user:password@example.test",
    "https://example.test/with space",
    "data:text/html,x",
  ])
    expect(safeBusinessUrl(url)).toBeNull();
  expect(profileValidation({ instagram: "https://instagram.com.evil.test/shop" }).length).toBe(1);
  expect(
    profileValidation({
      website: "https://example.test",
      instagram: "https://www.instagram.com/shop",
      facebook: "https://m.facebook.com/shop",
    }),
  ).toEqual([]);
});
it("maps only known contact and location fields from business settings", () => {
  const result = businessProfileValues({
    business_profile: {
      website: "https://example.test",
      latitude: "-6.79",
      longitude: "39.26",
      owner_id: "fake",
      role: "super_admin",
    },
    shifts: { open: "08:00" },
  });
  expect(result["website"]).toBe("https://example.test");
  expect(result["role"]).toBeUndefined();
  expect(result["owner_id"]).toBeUndefined();
  expect(businessProfileValues(null)["website"]).toBe("");
});
