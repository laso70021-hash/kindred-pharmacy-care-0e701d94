export const BUSINESS_PROFILE_KEYS = [
  "website",
  "whatsapp",
  "instagram",
  "facebook",
  "landmarks",
  "latitude",
  "longitude",
] as const;
export const PROFILE_GROUPS = [
  {
    title: "Business & Registration",
    keys: ["name", "owner_name", "registration_number", "tax_number", "country", "city"],
  },
  {
    title: "Contact & Social Links",
    keys: ["email", "phone", "website", "whatsapp", "instagram", "facebook"],
  },
  { title: "Location & Delivery Details", keys: ["address", "landmarks", "latitude", "longitude"] },
];
export function safeBusinessUrl(value: string): string | null {
  try {
    if (/[\s\\]/.test(value)) return null;
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      url.hostname
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export function businessProfileValues(settings: unknown): Record<string, string> {
  const profile =
    settings && typeof settings === "object"
      ? "business_profile" in settings
        ? settings.business_profile
        : null
      : null;
  return Object.fromEntries(
    BUSINESS_PROFILE_KEYS.map((key) => [
      key,
      profile && typeof profile === "object" && key in profile
        ? String((profile as Record<string, unknown>)[key] ?? "")
        : "",
    ]),
  );
}
export function profileValidation(
  row: Record<string, string>,
): { column: string; reason: string }[] {
  const errors: { column: string; reason: string }[] = [];
  for (const key of ["website", "instagram", "facebook"]) {
    const value = (row[key] ?? "").trim();
    if (!value) continue;
    const url = safeBusinessUrl(value);
    if (!url || value.length > 2048)
      errors.push({
        column: key,
        reason: "Enter a full http:// or https:// link without spaces or sign-in credentials",
      });
    else if (
      key !== "website" &&
      !new URL(url).hostname.toLowerCase().endsWith(`.${key}.com`) &&
      new URL(url).hostname.toLowerCase() !== `${key}.com`
    )
      errors.push({ column: key, reason: `Use a ${key}.com profile link` });
  }
  if (row["whatsapp"]?.trim() && !/^\+[1-9]\d{7,14}$/.test(row["whatsapp"].trim()))
    errors.push({
      column: "whatsapp",
      reason: "Include the country code, for example +255712345678",
    });
  if ((row["landmarks"] ?? "").length > 1000)
    errors.push({ column: "landmarks", reason: "Use no more than 1000 characters" });
  const lat = (row["latitude"] ?? "").trim(),
    lon = (row["longitude"] ?? "").trim();
  if (Boolean(lat) !== Boolean(lon))
    errors.push({
      column: "latitude",
      reason: "Enter both latitude and longitude, or leave both blank",
    });
  for (const [key, value, max] of [
    ["latitude", lat, 90],
    ["longitude", lon, 180],
  ] as const)
    if (
      value &&
      (!/^-?\d+(\.\d+)?$/.test(value) ||
        value.length > 32 ||
        !Number.isFinite(Number(value)) ||
        Math.abs(Number(value)) > max)
    )
      errors.push({ column: key, reason: `Enter a coordinate between -${max} and ${max}` });
  return errors;
}
