export const DEFAULT_PRODUCT_PHOTO = "/images/default-medicine.jpg";

/** Public catalogue identity only: never send tenant, stock, price or patient data. */
export interface ImageIdentity {
  name: string;
  strength?: string | undefined;
  dosage_form?: string | undefined;
}
export interface PublicProductImage {
  url: string;
  source: string;
  author: string;
  license: string;
  licenseUrl: string;
  title: string;
}
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[µμ]g/g, "mcg")
    .replace(/(\d)[.,](\d)/g, "$1decimal$2")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export const imageIdentityKey = (p: ImageIdentity) =>
  [p.name, p.strength ?? "", p.dosage_form ?? ""].map(normalize).join("|");
export const imageQuery = (p: ImageIdentity) =>
  [p.name, p.strength, p.dosage_form].filter(Boolean).join(" ").slice(0, 250);
const forms =
  /\b(tablets?|tabs?|pills?|capsules?|caps?|syrups?|suspensions?|creams?|ointments?|injections?|solutions?|drops?|gels?)\b/g;
const canonical = (s: string) =>
  normalize(s)
    .replace(/\bacetaminophen\b/g, "paracetamol")
    .replace(/\b(\d+(?:decimal\d+)?)\s*(mg|mcg|ml|g|iu)\b/g, "$1$2")
    .replace(
      forms,
      (x) =>
        ({
          pills: "tablet",
          pill: "tablet",
          tabs: "tablet",
          tab: "tablet",
          caps: "capsule",
          cap: "capsule",
        })[x] ?? x.replace(/s$/, ""),
    );

/** Reject other medicines, strengths, combinations, diagrams and ambiguous pack identities. */
export function matchesProductImage(
  product: ImageIdentity,
  title: string,
  description = "",
): boolean {
  const text = canonical(title.replace(/^File:/i, "").replace(/\.(jpe?g|png|webp)$/i, ""));
  if (/\b(structure|diagram|graph|chart|synthesis|molecule|reaction|logo|pdf)\b/.test(text))
    return false;
  const wanted = canonical(imageQuery(product)).split(" ").filter(Boolean);
  if (!wanted.length || !/[a-z]{3}/.test(product.name.toLowerCase())) return false;
  const tokens = new Set(text.split(" "));
  const descriptionTokens = new Set(canonical(description).split(" "));
  const formTokens = new Set(
    canonical(product.dosage_form ?? "")
      .split(" ")
      .filter(Boolean),
  );
  if (!wanted.every((t) => tokens.has(t) || (formTokens.has(t) && descriptionTokens.has(t))))
    return false;
  const knownForms = new Set([
    "tablet",
    "capsule",
    "syrup",
    "suspension",
    "cream",
    "ointment",
    "injection",
    "solution",
    "drop",
    "gel",
  ]);
  if (formTokens.size && [...tokens].some((t) => knownForms.has(t) && !formTokens.has(t)))
    return false;
  // Only harmless packaging/photo words may appear in addition to the supplied identity.
  const allowed = new Set([
    ...wanted,
    "pack",
    "package",
    "packaging",
    "box",
    "bottle",
    "blister",
    "front",
    "back",
    "photo",
    "photograph",
    "tablet",
    "capsule",
  ]);
  return [...tokens].every((t) => allowed.has(t) || /^\d+$/.test(t));
}

export const publicImageQueryKey = (p: ImageIdentity) =>
  ["public-product-image-v1", imageIdentityKey(p)] as const;
