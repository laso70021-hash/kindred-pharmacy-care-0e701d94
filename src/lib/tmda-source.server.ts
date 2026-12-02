import { z } from "zod";
import {
  TMDA_API_URL,
  TMDA_INFORMATION_URL,
  mapTmdaMedicine,
  tmdaCatalogue,
  type TmdaCatalogue,
} from "./tmda-reference.ts";

export async function boundedTmdaText(
  url: string,
  request: typeof fetch,
  signal: AbortSignal,
  maxBytes = 10000000,
) {
  const response = await request(url, {
    signal,
    redirect: "error",
    headers: { Accept: "application/json,text/html" },
  });
  if (!response.ok || !response.body) throw new Error("TMDA source unavailable.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0,
    output = "";
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > maxBytes) throw new Error("TMDA response limit exceeded.");
      output += decoder.decode(part.value, { stream: true });
    }
    return output + decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
  }
}
const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, code: string) => {
      const number = code[0]?.toLowerCase() === "x" ? parseInt(code.slice(1), 16) : Number(code);
      return number >= 0 && number <= 0x10ffff ? String.fromCodePoint(number) : "";
    })
    .replace(
      /&(nbsp|amp|quot|apos|lt|gt|reg|trade|ndash|mdash);/gi,
      (_, code: string) =>
        ({
          nbsp: " ",
          amp: "&",
          quot: '"',
          apos: "'",
          lt: "<",
          gt: ">",
          reg: "®",
          trade: "™",
          ndash: "–",
          mdash: "—",
        })[code.toLowerCase()] ?? "",
    )
    .replace(/\s+/g, " ")
    .trim();

/** Only the named medicine tables and official TMDA document URLs are accepted. */
export function parseTmdaPublications(html: string): TmdaCatalogue["publications"] {
  const publications: TmdaCatalogue["publications"] = [];
  for (const table of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
    const header = plain(table[1]!.match(/<tr\b[^>]*>([\s\S]*?)<\/tr>/i)?.[1] ?? "");
    if (!/generic\s*name/i.test(header) || !/(?:product|brand)\s*name/i.test(header)) continue;
    const kind = /brand\s*name/i.test(header) ? ("TPAR" as const) : ("SmPC" as const);
    for (const row of table[1]!.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells = [...row[1]!.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => cell[1]!);
      if (cells.length < 3) continue;
      const href = row[1]!.match(/href\s*=\s*["']([^"']+\.pdf(?:\?[^"']*)?)["']/i)?.[1];
      if (!href) continue;
      const url = new URL(href.replaceAll("&amp;", "&"), TMDA_INFORMATION_URL);
      if (
        url.protocol !== "https:" ||
        url.hostname !== "www.tmda.go.tz" ||
        !url.pathname.startsWith("/uploads/")
      )
        continue;
      const product = plain(cells[1]!);
      const generic = plain(cells[2]!);
      if (product && generic) publications.push({ product, generic, url: url.href, kind });
    }
  }
  if (!publications.length) throw new Error("TMDA publication table format changed.");
  return [
    ...new Map(
      publications.map((item) => [`${item.product}|${item.generic}|${item.url}`, item]),
    ).values(),
  ];
}

/** Read every public registry page; incomplete/duplicate snapshots fail closed. No tenant data is sent. */
export async function fetchTmdaCatalogue(
  request: typeof fetch = fetch,
  signal = AbortSignal.timeout(90000),
): Promise<TmdaCatalogue> {
  const page = z.object({
    success: z.literal(true),
    data: z.array(z.record(z.string(), z.unknown())),
    totalCount: z.number().int().positive().max(50000),
  });
  const load = async (skip: number) => {
    const query = new URLSearchParams({
      skip: String(skip),
      take: "500",
      section_id: "2",
      sub_modulesin: "7,8,9,20",
      extra_paramsdata: "{}",
    });
    return page.parse(
      JSON.parse(await boundedTmdaText(`${TMDA_API_URL}?${query}`, request, signal)),
    );
  };
  const first = await load(0);
  const all = [...first.data];
  let reachedEnd = first.data.length < 500;
  for (let from = 500; from < first.totalCount; from += 1500) {
    const pages = await Promise.all(
      [from, from + 500, from + 1000].filter((skip) => skip < first.totalCount).map(load),
    );
    for (const value of pages) {
      if (value.totalCount !== first.totalCount)
        throw new Error("TMDA registry changed during synchronization. Retry later.");
      if (reachedEnd && value.data.length)
        throw new Error("TMDA registry returned a gap in pagination.");
      all.push(...value.data);
      if (value.data.length < 500) reachedEnd = true;
    }
  }
  if (!all.length || all.length > first.totalCount)
    throw new Error("TMDA registry snapshot is invalid.");
  const medicines = all.map(mapTmdaMedicine);
  if (new Set(medicines.map((item) => item.id)).size !== medicines.length)
    throw new Error("TMDA returned duplicate registration records.");
  const publications = parseTmdaPublications(
    await boundedTmdaText(TMDA_INFORMATION_URL, request, signal, 3000000),
  );
  const coverageNote =
    all.length === first.totalCount
      ? "All rows reported by the public registry were retrieved."
      : `TMDA reports ${first.totalCount} records, but public pagination exposes ${all.length} rows. The reference catalogue includes every retrievable row; completeness is not asserted.`;
  return tmdaCatalogue.parse({
    version: 1,
    retrievedAt: new Date().toISOString(),
    registryTotal: first.totalCount,
    coverageNote,
    medicines,
    publications,
  });
}
