import { z } from "zod";
import type { EntryRow } from "./entry-model";
import type { ImportEvidence } from "./inventory-import";

const concept = z.object({
  rxcui: z.string().regex(/^\d+$/),
  name: z.string().min(1).max(500),
  tty: z.string(),
  suppress: z.string().optional(),
});
const lookup = z.object({
  idGroup: z.object({ rxnormId: z.array(z.string().regex(/^\d+$/)).optional() }).optional(),
});
const properties = z.object({ properties: concept.nullish() });
const related = z.object({
  relatedGroup: z
    .object({
      conceptGroup: z
        .array(z.object({ tty: z.string(), conceptProperties: z.array(concept).optional() }))
        .optional(),
    })
    .optional(),
});
const base = "https://rxnav.nlm.nih.gov/REST";
const labels = z.object({
  meta: z.object({ results: z.object({ total: z.number() }) }),
  results: z.array(
    z.object({
      openfda: z
        .object({
          generic_name: z.array(z.string()).optional(),
          brand_name: z.array(z.string()).optional(),
        })
        .optional(),
    }),
  ),
});

/** Exact active concepts only. Never uses approximate matches or chooses between variants. */
export async function completeVerifiedMedicineDetails(
  result: {
    rows: EntryRow[];
    evidence: ImportEvidence[];
    warnings: string[];
  },
  request: typeof fetch = fetch,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let rxnavUnavailable = false;
  const cache = new Map<
    string,
    Promise<{ generic: string; brand?: string; source: string } | null>
  >();
  const json = async (url: string) => {
    const response = await request(url, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(3500)]),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error("Reference service unavailable");
    return response.json();
  };
  const fda = async (name: string) => {
    // Phrase search is only candidate retrieval; exact full-field equality is mandatory below.
    const quoted = JSON.stringify(name);
    const source = `https://api.fda.gov/drug/label.json?search=${encodeURIComponent(`openfda.generic_name:${quoted} openfda.brand_name:${quoted}`)}&limit=3`;
    const response = await request(source, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(4000)]),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("Reference service unavailable");
    const data = labels.parse(await response.json());
    const exact = (value: string) => value.trim().toLowerCase() === name.toLowerCase();
    const generics = data.results
      .flatMap((label) => label.openfda?.generic_name ?? [])
      .filter(exact);
    if (generics.length) return { generic: generics[0]!, source };
    // Do not infer brand ingredients from a partial result set or combination label.
    if (data.meta.results.total > 3) return null;
    const matches = data.results.filter((label) => label.openfda?.brand_name?.some(exact));
    if (!matches.length || matches.some((label) => label.openfda?.generic_name?.length !== 1))
      return null;
    const ingredients = new Set(
      matches.map((label) => label.openfda!.generic_name![0]!.trim().toLowerCase()),
    );
    if (ingredients.size !== 1 || /[,;+/]|\band\b/i.test([...ingredients][0]!)) return null;
    return {
      generic: matches[0]!.openfda!.generic_name![0]!,
      brand: matches[0]!.openfda!.brand_name!.find(exact)!,
      source,
    };
  };
  const resolve = async (name: string) => {
    const url = `${base}/rxcui.json?name=${encodeURIComponent(name)}&search=0&allsrc=0`;
    const ids = lookup.parse(await json(url)).idGroup?.rxnormId ?? [];
    if (ids.length !== 1) return null;
    const item = properties.parse(await json(`${base}/rxcui/${ids[0]}/properties.json`)).properties;
    if (!item || (item.suppress && item.suppress !== "N")) return null;
    // Brand-only lookup cannot establish a formulation, strength, manufacturer or pack size.
    if (item.tty === "IN" || item.tty === "PIN")
      return { generic: item.name, source: `${base}/rxcui/${item.rxcui}/properties.json` };
    if (item.tty !== "BN") return null;
    const source = `${base}/rxcui/${item.rxcui}/related.json?tty=IN`;
    const ingredients =
      related
        .parse(await json(source))
        .relatedGroup?.conceptGroup?.filter((group) => group.tty === "IN")
        .flatMap((group) => group.conceptProperties ?? [])
        .filter((value) => value.tty === "IN" && (!value.suppress || value.suppress === "N")) ?? [];
    // Multi-ingredient brands need formulation-specific verification, not a guessed combination.
    if (ingredients.length !== 1) return null;
    return { generic: ingredients[0]!.name, brand: item.name, source };
  };
  try {
    for (let start = 0; start < result.rows.length && !controller.signal.aborted; start += 4) {
      await Promise.all(
        result.rows.slice(start, start + 4).map(async (row, offset) => {
          const original = row["name"]?.trim() ?? "";
          const replaceable = (field: string) => !row[field]?.trim() || row[field] === original;
          if (!original || !replaceable("generic_name")) return;
          // Remove only explicitly written forms and numeric pack parentheses. Do not remove
          // arbitrary words, strengths or suffixes such as 80H to force a match.
          const name = original
            .replace(/\(\s*\d+(?:\.\d+)?\s*(?:s|mls?|g|tabs?|tablets?|capsules?)?\s*\)/gi, " ")
            .replace(
              /\b(?:coated\s+)?(?:tabs?|tablets?|caps?|capsules?|syrup|cream|gel|ointment|suspension)\b/gi,
              " ",
            )
            .replace(/\s+/g, " ")
            .trim();
          if (!name) return;
          try {
            const key = name.toLowerCase();
            if (!cache.has(key))
              cache.set(
                key,
                rxnavUnavailable
                  ? fda(name)
                  : resolve(name).catch(async () => {
                      rxnavUnavailable = true;
                      return fda(name);
                    }),
              );
            const match = await cache.get(key);
            if (!match) return;
            for (const [field, value] of [
              ["generic_name", match.generic],
              ["brand_name", match.brand],
            ] as const) {
              if (!value || !replaceable(field) || row[field] === value) continue;
              const before = row[field] ?? "";
              row[field] = value;
              result.evidence.push({
                row: start + offset + 2,
                field,
                original: before,
                value,
                source: `${match.source.startsWith(base) ? "NLM RxNorm exact active concept" : "openFDA label with exact full-name match"}, retrieved ${new Date().toISOString().slice(0, 10)}: ${match.source}. Verify local formulation; prescription status is not inferred.`,
              });
            }
          } catch {
            result.warnings.push(
              "Medicine reference lookup unavailable or unverified; unresolved identities were retained for review.",
            );
          }
        }),
      );
    }
  } finally {
    clearTimeout(timer);
  }
  result.warnings = [...new Set(result.warnings)];
}
