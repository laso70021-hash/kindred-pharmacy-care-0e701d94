/** CloudHike's transaction pooler rejects arbitrary PostgreSQL startup GUCs.
 * Local/direct development keeps its existing 15s timeout; production uses the
 * pooler's server-configured statement timeout (currently 30s).
 */
/** Keep this a runtime check: bundlers replace a direct NODE_ENV access at build time. */
export function isProductionNodeRuntime() {
  return Reflect.get(process.env, "NODE_ENV") === "production";
}

export function primaryConnectionParameters(applicationName: string, localMode: boolean) {
  return {
    application_name: applicationName,
    ...(localMode ? { statement_timeout: 15000 } : {}),
  };
}
