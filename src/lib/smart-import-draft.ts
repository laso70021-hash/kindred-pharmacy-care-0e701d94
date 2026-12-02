import { z } from "zod";
import { smartRowSchema } from "./smart-import";
import { transformationSchema } from "./smart-import-transforms";

const draftSchema = z
  .object({
    rows: z
      .array(
        smartRowSchema.transform((row) =>
          Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value ?? ""])),
        ),
      )
      .min(1)
      .max(5000),
    sources: z.array(z.string().max(300)).max(5000),
    changes: z
      .array(
        z.object({
          row: z.number().int(),
          field: z.string().max(80),
          original: z.string().max(4000),
          value: z.string().max(4000),
          source: z.string().max(4000),
        }),
      )
      .max(5000),
    excluded: z.array(z.number().int().nonnegative()).max(5000),
    mode: z.enum(["receive", "catalogue"]),
    task: z.string().max(1200),
    operations: z.array(transformationSchema).max(1200),
    updatedAt: z.string().datetime(),
    ownedCells: z.record(z.string().regex(/^\d+:[a-z_]+$/), z.string().max(4000)).optional(),
  })
  .strict();
export type SmartImportDraft = z.infer<typeof draftSchema>;
export function smartDraftKey(user: string, pharmacy: string, branch: string) {
  return `afyadawa:smart-import-draft:v1:${user}:${pharmacy}:${branch}`;
}
export function readSmartDraft(
  storage: Pick<Storage, "getItem">,
  key: string,
): SmartImportDraft | null {
  try {
    const raw = storage.getItem(key);
    if (!raw || raw.length > 6000000) return null;
    const parsed = draftSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
export function writeSmartDraft(
  storage: Pick<Storage, "setItem">,
  key: string,
  draft: SmartImportDraft,
) {
  const text = JSON.stringify(draftSchema.parse(draft));
  if (text.length > 6000000) throw new Error("Draft exceeds session storage limit.");
  storage.setItem(key, text);
}
