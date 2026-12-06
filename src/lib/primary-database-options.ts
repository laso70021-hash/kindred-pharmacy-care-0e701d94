/** CloudHike's transaction pooler rejects arbitrary PostgreSQL startup GUCs.
 * Local/direct development keeps its existing 15s timeout; production uses the
 * pooler's server-configured statement timeout (currently 30s).
 */
export function primaryConnectionParameters(applicationName: string, localMode: boolean) {
  return {
    application_name: applicationName,
    ...(localMode ? { statement_timeout: 15000 } : {}),
  };
}
