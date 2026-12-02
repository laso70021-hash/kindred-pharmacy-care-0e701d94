import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { smartScope, smartRequest } from "./smart-import";
import { tmdaName, TMDA_REGISTER_URL, TMDA_INFORMATION_URL } from "./tmda-reference";

export const enrichTmdaImport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    smartRequest.extend({ rows: smartRequest.shape.rows.max(250) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { requireCovloScope } = await import("./covlo-scope.server");
    const access = await requireCovloScope(
      context.supabase,
      context.userId,
      data.pharmacyId,
      data.branchId,
    );
    if (!access.canImport) throw new Error("Inventory import permission denied for this branch.");
    const { requirePlanFeature } = await import("./plan-access.server");
    await requirePlanFeature(context.supabase, data.pharmacyId, "import_ai");
    const { completeTmdaMedicineDetails } = await import("./tmda-reference.server");
    const result = {
      rows: data.rows.map((row) => ({ ...row })) as import("./entry-model").EntryRow[],
      evidence: [] as import("./inventory-import").ImportEvidence[],
      warnings: [] as string[],
    };
    await completeTmdaMedicineDetails(result, true);
    return result;
  });

export const searchTmdaMedicines = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    smartScope
      .extend({
        query: z.string().trim().max(120).default(""),
        page: z.number().int().min(0).max(2500).default(0),
      })
      .strict()
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { requireCovloScope } = await import("./covlo-scope.server");
    const access = await requireCovloScope(
      context.supabase,
      context.userId,
      data.pharmacyId,
      data.branchId,
    );
    if (!access.canImport)
      throw new Error("Medicine reference access requires inventory import permission.");
    const { getTmdaReference } = await import("./tmda-reference.server");
    const { catalogue, warnings } = await getTmdaReference();
    const terms = tmdaName(data.query).split(" ").filter(Boolean);
    const medicines = catalogue.medicines.filter((item) =>
      terms.every((term) =>
        tmdaName(
          [
            item.brand,
            item.generic,
            item.activeIngredient,
            item.manufacturer,
            item.registrationNumber,
          ].join(" "),
        ).includes(term),
      ),
    );
    const publications = terms.length
      ? catalogue.publications
          .filter((item) =>
            terms.every((term) => tmdaName(`${item.product} ${item.generic}`).includes(term)),
          )
          .slice(0, 12)
      : [];
    return {
      rows: medicines.slice(data.page * 20, (data.page + 1) * 20),
      publications,
      total: medicines.length,
      catalogueCount: catalogue.medicines.length,
      registryReportedCount: catalogue.registryTotal,
      publicationCount: catalogue.publications.length,
      retrievedAt: catalogue.retrievedAt,
      coverageNote: catalogue.coverageNote,
      warnings,
      registryUrl: TMDA_REGISTER_URL,
      informationUrl: TMDA_INFORMATION_URL,
    };
  });
