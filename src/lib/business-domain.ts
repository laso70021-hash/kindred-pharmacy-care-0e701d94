export const BUSINESS_DOMAIN = "afyadawa.co.tz";
export function businessSubdomainBase(name: string) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 48)
    .replace(/^-+|-+$/g, "");
  return !slug || RESERVED.has(slug) ? "business" : slug;
}
const RESERVED = new Set([
  "www",
  "admin",
  "api",
  "app",
  "auth",
  "mail",
  "email",
  "smtp",
  "ftp",
  "support",
  "help",
  "status",
  "cdn",
  "assets",
  "static",
  "docs",
  "billing",
  "account",
  "signup",
  "login",
  "register",
  "dashboard",
  "root",
  "localhost",
]);
export function businessHostSlug(hostname: string, domain = BUSINESS_DOMAIN): string | null {
  const host = hostname.toLowerCase();
  if (host === domain || host === "www." + domain || !host.endsWith("." + domain)) return null;
  const slug = host.slice(0, -domain.length - 1);
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug) || RESERVED.has(slug))
    throw new Error("Invalid business address");
  return slug;
}
export function businessOrigin(slug: string, domain = BUSINESS_DOMAIN) {
  if (businessHostSlug(slug + "." + domain, domain) !== slug)
    throw new Error("Invalid business address");
  return "https://" + slug + "." + domain;
}
