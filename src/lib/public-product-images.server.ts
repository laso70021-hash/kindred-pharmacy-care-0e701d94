import {
  imageIdentityKey,
  imageQuery,
  matchesProductImage,
  type ImageIdentity,
  type PublicProductImage,
} from "./public-product-images";

type CommonsInfo = {
  url?: string;
  thumburl?: string;
  descriptionurl?: string;
  mime?: string;
  extmetadata?: Record<string, { value?: string }>;
};
type CommonsPage = { title?: string; imageinfo?: CommonsInfo[] };
const plain = (s: string) =>
  s
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim()
    .slice(0, 500);
const safeUrl = (value: string | undefined, hosts: string[]) => {
  try {
    const u = new URL(value ?? "");
    return u.protocol === "https:" && hosts.includes(u.hostname) && !u.username && !u.password
      ? u.href
      : null;
  } catch {
    return null;
  }
};
export function selectCommonsImage(
  product: ImageIdentity,
  pages: CommonsPage[],
): PublicProductImage | null {
  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (!info || !["image/jpeg", "image/png", "image/webp"].includes(info.mime ?? "")) continue;
    const meta = info.extmetadata ?? {};
    if (
      !page.title ||
      !matchesProductImage(product, page.title, plain(meta["ImageDescription"]?.value ?? ""))
    )
      continue;
    const license = plain(meta["LicenseShortName"]?.value ?? "");
    if (!/^(cc by(?:-sa)?(?: [0-9.]+)?|cc0(?: [0-9.]+)?|public domain)$/i.test(license)) continue;
    const url = safeUrl(info.thumburl ?? info.url, ["upload.wikimedia.org", "thumb.wikimedia.org"]);
    const source = safeUrl(info.descriptionurl, ["commons.wikimedia.org"]);
    const licenseUrl =
      safeUrl(meta["LicenseUrl"]?.value, ["creativecommons.org", "commons.wikimedia.org"]) ??
      source;
    const author = plain(meta["Artist"]?.value ?? "");
    if (url && source && licenseUrl && author)
      return {
        url,
        source,
        license,
        licenseUrl,
        author,
        title: plain(page.title.replace(/^File:/, "")),
      };
  }
  return null;
}

// Public identity/results only. Shared across tenants without sharing any tenant records.
const cache = new Map<string, { expires: number; image: PublicProductImage | null }>();
const pending = new Map<string, Promise<PublicProductImage | null>>();
const lanes: Promise<unknown>[] = [Promise.resolve(), Promise.resolve()];
let cursor = 0;
export function findPublicProductImage(product: ImageIdentity): Promise<PublicProductImage | null> {
  const key = imageIdentityKey(product),
    hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return Promise.resolve(hit.image);
  const running = pending.get(key);
  if (running) return running;
  if (pending.size >= 200)
    return Promise.reject(new Error("Image library queue is busy. Retry later."));
  const lane = cursor++ % lanes.length;
  const work = lanes[lane]!.catch(() => {})
    .then(async () => {
      const url = new URL("https://commons.wikimedia.org/w/api.php");
      url.search = new URLSearchParams({
        action: "query",
        format: "json",
        generator: "search",
        gsrsearch: `${imageQuery(product)} filetype:bitmap`,
        gsrnamespace: "6",
        gsrlimit: "8",
        prop: "imageinfo",
        iiprop: "url|mime|extmetadata",
        iiurlwidth: "400",
      }).toString();
      const response = await fetch(url, {
        headers: {
          "User-Agent": "AfyaDawa/1.0 (public product catalogue image lookup; Wikimedia Commons)",
        },
        signal: AbortSignal.timeout(12000),
        redirect: "error",
      });
      if (!response.ok) throw new Error(`Public image library unavailable (${response.status}).`);
      const body = (await response.json()) as {
        error?: unknown;
        query?: { pages?: Record<string, CommonsPage> };
      };
      if (body.error) throw new Error("Public image library could not complete this search.");
      const image = selectCommonsImage(product, Object.values(body.query?.pages ?? {}));
      if (cache.size >= 5000) cache.delete(cache.keys().next().value!);
      cache.set(key, { image, expires: Date.now() + (image ? 7 : 1) * 86400000 });
      return image;
    })
    .finally(() => pending.delete(key));
  pending.set(key, work);
  lanes[lane] = work;
  return work;
}
