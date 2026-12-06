/** Original PostgREST grants are checked separately from row policies. A Free
 * database owner has broad SQL privileges, so FORCE RLS alone is insufficient.
 * Public request handlers call these authenticated-only checks after verifying
 * the session; client-supplied role names are never accepted here.
 */
export interface SourceGrantMetadata {
  tables: { schema: string; name: string; privileges: { grantee: string; privilege: string }[] }[];
  functions: { schema: string; signature: string; privileges: string[] }[];
}
export class NativeGrantError extends Error {
  readonly status = 403;
  constructor() {
    super("Your account is not permitted to perform this operation.");
  }
}
export function assertAuthenticatedTableGrant(
  metadata: SourceGrantMetadata,
  table: string,
  operation: "SELECT" | "INSERT" | "UPDATE" | "DELETE",
) {
  if (!["SELECT", "INSERT", "UPDATE", "DELETE"].includes(operation)) throw new NativeGrantError();
  const entry = metadata.tables.find((t) => t.schema === "public" && t.name === table);
  if (
    !entry?.privileges.some(
      (p) => ["public", "authenticated"].includes(p.grantee) && p.privilege === operation,
    )
  )
    throw new NativeGrantError();
}
export function assertAuthenticatedRpcGrant(metadata: SourceGrantMetadata, exactSignature: string) {
  // Resolve the exact overload before checking grants, never authorize by name.
  const entry = metadata.functions.find(
    (f) => f.schema === "public" && f.signature === exactSignature,
  );
  if (!entry?.privileges.some((role) => ["public", "authenticated"].includes(role)))
    throw new NativeGrantError();
}
