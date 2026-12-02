import snapshot from "../data/tmda-medicines.json";
import { tmdaCatalogue, completeTmdaDetails, type TmdaCatalogue } from "./tmda-reference";
import type { EntryRow } from "./entry-model";
import type { ImportEvidence } from "./inventory-import";

// Shared cache holds public regulatory facts only, never user uploads or tenant inventory.
let catalogue: TmdaCatalogue | undefined;
let refresh: Promise<void> | undefined;
let retryAfter = 0;
let unavailable = false;
const maxAge = 24 * 60 * 60 * 1000;

export async function getTmdaReference() {
  catalogue ??= tmdaCatalogue.parse(snapshot);
  if (Date.now() - Date.parse(catalogue.retrievedAt) > maxAge && Date.now() > retryAfter) {
    refresh ??= (async () => {
      try {
        const { fetchTmdaCatalogue } = await import("./tmda-source.server");
        const next = await fetchTmdaCatalogue(fetch, AbortSignal.timeout(18000));
        // Do not replace a working reference with a suspiciously truncated upstream response.
        if (next.medicines.length < catalogue!.medicines.length * 0.8)
          throw new Error("TMDA source coverage changed.");
        catalogue = next;
        unavailable = false;
      } catch {
        unavailable = true;
        retryAfter = Date.now() + 5 * 60 * 1000;
      } finally {
        refresh = undefined;
      }
    })();
    await refresh;
  }
  const warnings: string[] = [];
  if (unavailable || Date.now() - Date.parse(catalogue.retrievedAt) > maxAge)
    warnings.push(
      `TMDA live refresh unavailable or overdue. Using reference snapshot from ${catalogue.retrievedAt}; confirm current registration with TMDA.`,
    );
  return { catalogue, warnings };
}

export async function completeTmdaMedicineDetails(
  result: {
    rows: EntryRow[];
    evidence: ImportEvidence[];
    warnings: string[];
  },
  replaceDescriptive = false,
) {
  const reference = await getTmdaReference();
  completeTmdaDetails(result, reference.catalogue, undefined, replaceDescriptive);
  result.warnings = [...new Set([...result.warnings, ...reference.warnings])];
}

/** Validation only: recoverable suggestions never silently change a reviewed draft. */
export async function validateTmdaMedicineDetails(rows: EntryRow[]) {
  const reference = await getTmdaReference();
  const result = {
    rows: rows.map((row) => ({ ...row })),
    evidence: [] as ImportEvidence[],
    warnings: [...reference.warnings],
  };
  completeTmdaDetails(result, reference.catalogue);
  return [...new Set(result.warnings)];
}
