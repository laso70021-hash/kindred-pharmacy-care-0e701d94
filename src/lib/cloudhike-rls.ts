/** Migration-only translation of source RLS for a Free database's single owner.
 * Normal app queries MUST set the verified actor's claims inside a transaction,
 * enforce the original table/function grants, and set the definer flag off.
 * Only original SECURITY DEFINER routines may temporarily enable that flag.
 * No client-controlled SQL, claims or settings may reach this compiler.
 */
export interface SourcePolicy {
  schemaname: string;
  tablename: string;
  policyname: string;
  permissive: "PERMISSIVE" | "RESTRICTIVE";
  roles: string[];
  cmd: "ALL" | "SELECT" | "INSERT" | "UPDATE" | "DELETE";
  qual: string | null;
  with_check: string | null;
}
export const NATIVE_DEFINER_SETTING = "afyadawa.rpc_definer";
const bypass = `(current_setting('${NATIVE_DEFINER_SETTING}',true)='on')`;
const identifier = (value: string) => '"' + value.replaceAll('"', '""') + '"';
const literal = (value: string) => "'" + value.replaceAll("'", "''") + "'";
const tableName = (schema: string, table: string) => `${identifier(schema)}.${identifier(table)}`;

export function compileNativePolicy(policy: SourcePolicy, targetSchema = policy.schemaname) {
  if (
    !["ALL", "SELECT", "INSERT", "UPDATE", "DELETE"].includes(policy.cmd) ||
    !["PERMISSIVE", "RESTRICTIVE"].includes(policy.permissive) ||
    !policy.roles.length
  )
    throw new Error("Unsupported source policy");
  if (policy.policyname === "afyadawa_primary_definer")
    throw new Error("Reserved native policy name");
  const roleMatch = policy.roles.includes("public")
    ? "true"
    : `(auth.role() = ANY(ARRAY[${policy.roles.map(literal).join(",")}]::text[]))`;
  const expression = (source: string | null) =>
    `(${bypass} OR (${roleMatch} AND (${source ?? "true"})))`;
  const using = policy.cmd === "INSERT" ? "" : ` USING (${expression(policy.qual)})`;
  const check = ["ALL", "UPDATE", "INSERT"].includes(policy.cmd)
    ? ` WITH CHECK (${expression(policy.with_check ?? (policy.cmd === "INSERT" ? null : policy.qual))})`
    : "";
  return `CREATE POLICY ${identifier(policy.policyname)} ON ${tableName(targetSchema, policy.tablename)} AS ${policy.permissive} FOR ${policy.cmd} TO PUBLIC${using}${check};`;
}

export function compileNativeTableGuard(schema: string, table: string) {
  const name = tableName(schema, table);
  return `ALTER TABLE ${name} ENABLE ROW LEVEL SECURITY;
ALTER TABLE ${name} FORCE ROW LEVEL SECURITY;
CREATE POLICY afyadawa_primary_definer ON ${name} FOR ALL TO PUBLIC USING (${bypass}) WITH CHECK (${bypass});`;
}
