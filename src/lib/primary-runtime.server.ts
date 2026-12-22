import postgres from "postgres";
import { CloudhikeAuthError } from "./cloudhike-auth.server";
import { createPrimarySessions } from "./primary-session.server";
import { createPrimaryGoogle } from "./primary-google.server";
import { createPrimaryPermissions } from "./primary-permissions.server";
import { nativeStaffInvitations } from "./native-staff-invitations.server";
import { sendAppEmail } from "./cloudhike-email.server";
import { nativeAccounts } from "./native-accounts.server";
import { primaryConnectionParameters, isProductionNodeRuntime } from "./primary-database-options";
import { createCloudhikeGoogle } from "./cloudhike-google.server";
import { configuredAuthOrigin } from "./auth-origin.server";
import { BUSINESS_DOMAIN, businessHostSlug } from './business-domain';
import { businessDomains } from './business-domain.server';
import { startShiftTimer } from "./shift-timer.server";

// Vite reloads server modules while editing; retain bounded pools rather than
// opening another set of database connections on every hot reload.
const runtimeGlobal = globalThis as typeof globalThis & {
  __afyadawaPrimaryPools?: Map<string, postgres.Sql>;
};
const pools = (runtimeGlobal.__afyadawaPrimaryPools ??= new Map<string, postgres.Sql>());
export function primaryRuntime(request: Request) {
  const preview = process.env["CLOUDHIKE_AUTH_LOCAL_PREVIEW"] === "1";
  const development = process.env["CLOUDHIKE_AUTH_DEVELOPMENT"] === "1";
  const requestUrl = new URL(request.url);
  // A Host header alone cannot select preview. Both the configured database and
  // origin must be loopback, and the preview database has a fixed isolated name.
  const configured = process.env["CLOUDHIKE_AUTH_ORIGIN"];
  let canonicalHost='';try{canonicalHost=new URL(configured??'').hostname}catch{/* The origin validator supplies the safe configuration error. */}
  const businessDomain = process.env['CLOUDHIKE_BUSINESS_DOMAIN'] ||
    ([BUSINESS_DOMAIN,'www.'+BUSINESS_DOMAIN].includes(canonicalHost) ? BUSINESS_DOMAIN : undefined);
  const businessDomainsEnabled=process.env['CLOUDHIKE_BUSINESS_DOMAINS_ENABLED']==='1'&&!!businessDomain&&[businessDomain,'www.'+businessDomain].includes(canonicalHost);
  configuredAuthOrigin(configured, requestUrl, businessDomainsEnabled?businessDomain:undefined);
  const origin = new URL(configured!.trim()).origin;
  const businessSlug = businessDomain ? businessHostSlug(requestUrl.hostname,businessDomain) : null;
  if (preview && development) throw new CloudhikeAuthError(503, "AMBIGUOUS_AUTH_ENVIRONMENT");
  const dbUrl = development
    ? process.env["CLOUDHIKE_DEVELOPMENT_DATABASE_URL"]
    : preview
      ? process.env["CLOUDHIKE_AUTH_LOCAL_DATABASE_URL"]
      : process.env["CLOUDHIKE_DATABASE_URL"];
  if (!dbUrl) throw new CloudhikeAuthError(503, "AUTH_DATABASE_NOT_CONFIGURED");
  const target = new URL(dbUrl);
  if (
    development &&
    (isProductionNodeRuntime() ||
      !["127.0.0.1", "localhost"].includes(requestUrl.hostname))
  )
    throw new CloudhikeAuthError(503, "DEVELOPMENT_LOCALHOST_ONLY");
  if (
    preview &&
    (isProductionNodeRuntime() ||
      !["127.0.0.1", "localhost"].includes(requestUrl.hostname) ||
      !["127.0.0.1", "localhost"].includes(target.hostname) ||
      target.pathname !== "/afyadawa_auth_preview")
  )
    throw new CloudhikeAuthError(503, "LOCAL_PREVIEW_ONLY");
  if (
    !preview &&
    !development &&
    (process.env["CLOUDHIKE_PRIMARY_ENABLED"] !== "1" || requestUrl.protocol !== "https:")
  )
    throw new CloudhikeAuthError(503, "MIGRATION_NOT_ACTIVATED");
  let db = pools.get(dbUrl);
  if (!db) {
    db = postgres(dbUrl, {
      max: 3,
      connect_timeout: 10,
      idle_timeout: 20,
      prepare: false,
      connection: primaryConnectionParameters("afyadawa-primary-auth", development || preview),
    });
    pools.set(dbUrl, db);
  }
  const project = process.env["CLOUDHIKE_SOURCE_PROJECT_ID"] ?? "";
  if (!preview && !development && project) startShiftTimer(db, project);
  const managedAuthUrl = process.env["CLOUDHIKE_AUTH_URL"] ?? process.env["AUTH_URL"] ?? "";
  const managedAuthKey =
    process.env["CLOUDHIKE_AUTH_PUBLISHABLE_KEY"] ?? process.env["AUTH_PUBLISHABLE_KEY"] ?? "";
  const identityKey = process.env["CLOUDHIKE_PRIMARY_IDENTITY_KEY"] ?? "";
  const lookupKey = process.env["CLOUDHIKE_PRIMARY_LOOKUP_KEY"] ?? "";
  let authDb = pools.get("auth:" + dbUrl);
  if (!authDb) {
    authDb = postgres(dbUrl, {
      max: 2,
      connect_timeout: 10,
      idle_timeout: 60,
      prepare: false,
      connection: primaryConnectionParameters("afyadawa-session-auth", development || preview),
    });
    pools.set("auth:" + dbUrl, authDb);
  }
  const database = authDb;
  const isActive = async () => {
    let gate;
    try {
      [gate] = development
        ? await database`SELECT g.mode,g.source_project,w.runtime_environment,w.operational_ready
          FROM afyadawa_primary.migration_state g CROSS JOIN afyadawa_primary.workspace_state w
          WHERE g.singleton AND w.singleton`
        : await database`SELECT mode,source_project FROM afyadawa_primary.migration_state WHERE singleton`;
    } catch (error) {
      // An uninitialized native schema is a deployment prerequisite, not a
      // transient connection failure. Keep SQL details out of public responses.
      if (["42P01", "3F000"].includes(String((error as { code?: unknown })?.code)))
        throw new CloudhikeAuthError(503, "NATIVE_BACKEND_NOT_READY");
      throw error;
    }
    if (development) {
      if (gate?.["runtime_environment"] !== "development" || !gate["operational_ready"])
        return false;
    }
    return (
      gate?.["source_project"] === project &&
      (preview || development ? gate["mode"] === "preparing" : gate["mode"] === "active")
    );
  };
  const sessions=createPrimarySessions({ db: authDb, project, identityKey, lookupKey, isActive });
  const businesses=businessDomainsEnabled&&businessDomain?businessDomains(db,businessDomain):null;
  return {
    preview,
    origin,businessDomain,businessSlug,businesses,businessDomainsEnabled,
    ensureBusinessHost: async()=>businessSlug?businesses!.resolve(businessSlug):null,
    db,
    isActive,
    sessions: {...sessions,async authenticate(...args: Parameters<typeof sessions.authenticate>){
      const actor=await sessions.authenticate(...args);
      if(businessSlug)await businesses!.authorize(actor,businessSlug);
      return actor;
    }},
    permissions: createPrimaryPermissions(authDb),
    accounts: nativeAccounts({ db, project, identityKey, lookupKey, origin, send: sendAppEmail }),
    staffInvitations: () =>
      nativeStaffInvitations({ db, project, identityKey, lookupKey, origin, send: sendAppEmail }),
    managedGoogle() {
      return createCloudhikeGoogle({
        db: database,
        origin,
        url: managedAuthUrl,
        publishableKey: managedAuthKey,
      });
    },
    usesManagedGoogle: Boolean(managedAuthUrl && managedAuthKey),
    google() {
      return createPrimaryGoogle({
        db: database,
        origin,
        clientId: process.env["CLOUDHIKE_GOOGLE_CLIENT_ID"] ?? "",
        clientSecret: process.env["CLOUDHIKE_GOOGLE_CLIENT_SECRET"] ?? "",
      });
    },
  };
}
