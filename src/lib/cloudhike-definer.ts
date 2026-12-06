/** Free-plan scalar permission wrapper. ALTER FUNCTION SET custom-GUC requires
 * privileges unavailable to a Free owner. A scoped PL/pgSQL wrapper restores the
 * flag on success AND exception; the unmodified source body stays private.
 * This compiler intentionally refuses table/set/trigger functions.
 */
export function compileScalarPermissionDefiner(
  f: {
    name: string;
    schema: string;
    arguments: string;
    identityArguments: string;
    returnType: string;
    definition: string;
    securityDefiner: boolean;
  },
  implementation: string,
) {
  const safe = /^[a-z_][a-z0-9_]*$/;
  if (
    !safe.test(f.name) ||
    !safe.test(f.schema) ||
    !safe.test(implementation) ||
    !(
      [
        "boolean",
        "text[]",
        "jsonb",
        "json",
        "uuid",
        "integer",
        "numeric",
        "text",
        "void",
        "timestamp with time zone",
      ].includes(f.returnType) ||
      /^SETOF [a-z_][a-z0-9_]*$/.test(f.returnType) ||
      /^TABLE\([a-zA-Z0-9_, \[\]]+\)$/.test(f.returnType)
    ) ||
    !f.securityDefiner
  )
    throw new Error("Unsupported permission function");
  const source = `CREATE OR REPLACE FUNCTION ${f.schema}.${f.name}(`;
  if (!f.definition.startsWith(source)) throw new Error("Unexpected source function header");
  const count = f.identityArguments ? f.identityArguments.split(",").length : 0;
  if (count > 64) throw new Error("Unsupported permission arguments");
  const args = Array.from({ length: count }, (_, i) => "$" + (i + 1)).join(",");
  const setReturning = /^(SETOF |TABLE\()/.test(f.returnType);
  const isVoid = f.returnType === "void";
  const volatility = /\n (?:STABLE|IMMUTABLE)\n/.test(f.definition) ? "STABLE" : "VOLATILE";
  return {
    implementation: f.definition.replace(
      source,
      `CREATE OR REPLACE FUNCTION afyadawa_auth_impl.${implementation}(`,
    ),
    wrapper: `CREATE OR REPLACE FUNCTION ${f.schema}.${f.name}(${f.arguments}) RETURNS ${f.returnType}
LANGUAGE plpgsql ${volatility} SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); ${setReturning || isVoid ? "" : `answer ${f.returnType};`}
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    ${setReturning ? "RETURN QUERY SELECT * FROM" : isVoid ? "PERFORM" : "answer:="} afyadawa_auth_impl.${implementation}(${args});
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN${setReturning || isVoid ? "" : " answer"};
END $afya_scope$;`,
  };
}

export function permissionFunctionClosure<
  T extends { name: string; definition: string; securityDefiner: boolean },
>(functions: T[], policyExpressions: string[]) {
  const wanted = new Set([
    "has_business_permission",
    "can_access_branch",
    "business_permission_codes",
  ]);
  const references = (body: string, name: string) =>
    new RegExp("\\b" + name + "\\s*\\(").test(body);
  for (const f of functions)
    if (policyExpressions.some((body) => references(body, f.name))) wanted.add(f.name);
  let previous = -1;
  while (previous !== wanted.size) {
    previous = wanted.size;
    for (const f of functions.filter((f) => wanted.has(f.name))) {
      const body = f.definition.slice(f.definition.indexOf("AS "));
      for (const dependency of functions)
        if (references(body, dependency.name)) wanted.add(dependency.name);
    }
  }
  return functions.filter((f) => wanted.has(f.name) && f.securityDefiner);
}
