// Exports an ignored local secret file, never prints values or uploads to Git.
import postgres from "postgres";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
const source = parseEnv(await readFile(".env.local", "utf8"));
const production = parseEnv(await readFile(".env.cloudhike.production.source", "utf8"));
source.CLOUDHIKE_AUTH_URL = production.AUTH_URL;
source.CLOUDHIKE_AUTH_PUBLISHABLE_KEY = production.AUTH_PUBLISHABLE_KEY;
source.JOBS_API_URL = production.JOBS_API_URL;
source.JOBS_API_KEY = production.JOBS_API_KEY;
source.EMAIL_API_URL = production.EMAIL_API_URL;
source.EMAIL_API_KEY = production.EMAIL_API_KEY;
assert.ok([production.DATABASE_URL, production.DIRECT_URL].includes(source.CLOUDHIKE_DATABASE_URL));
assert.ok([production.DATABASE_URL, production.DIRECT_URL].includes(source.CLOUDHIKE_DIRECT_URL));
assert.notEqual(source.CLOUDHIKE_DATABASE_URL, source.CLOUDHIKE_DEVELOPMENT_DATABASE_URL);
for (const name of ['ENDPOINT','REGION','BUCKET','ACCESS_KEY_ID','SECRET_ACCESS_KEY']) assert.equal(source['CLOUDHIKE_S3_'+name], production['S3_'+name]);
const canonicalOrigin=process.env.CLOUDHIKE_CUTOVER_ORIGIN||'https://www.afyadawa.co.tz';
assert.ok(['https://www.afyadawa.co.tz','https://kindred-pharmacy-care-0e701d94.vercel.app'].includes(canonicalOrigin));
const required = [
  "CLOUDHIKE_SOURCE_PROJECT_ID",
  "CLOUDHIKE_DATABASE_URL",
  "CLOUDHIKE_DIRECT_URL",
  "CLOUDHIKE_PRIMARY_IDENTITY_KEY",
  "CLOUDHIKE_PRIMARY_LOOKUP_KEY",
  "CLOUDHIKE_S3_ENDPOINT",
  "CLOUDHIKE_S3_REGION",
  "CLOUDHIKE_S3_BUCKET",
  "CLOUDHIKE_S3_ACCESS_KEY_ID",
  "CLOUDHIKE_S3_SECRET_ACCESS_KEY",
  "OPENROUTER_API_KEY",
  "EMAIL_API_URL",
  "EMAIL_API_KEY",
  "CRON_SECRET",
  "VITE_MAPBOX_PUBLIC_TOKEN",
  "CLOUDHIKE_AUTH_URL",
  "CLOUDHIKE_AUTH_PUBLISHABLE_KEY",
];
const missing = required.filter((key) => !source[key]);
if (missing.length)
  throw Error("Add these settings privately to .env.local before exporting: " + missing.join(", "));
const db = postgres(source.CLOUDHIKE_DIRECT_URL, { max: 1, prepare: false });
try {
  const [state] =
    await db`select g.mode,g.source_project,w.runtime_environment,w.operational_ready from afyadawa_primary.migration_state g cross join afyadawa_primary.workspace_state w where g.singleton and w.singleton`;
  assert.equal(state.mode, "active");
  assert.equal(state.runtime_environment, "production");
  assert.equal(state.operational_ready, true);
  assert.equal(state.source_project, source.CLOUDHIKE_SOURCE_PROJECT_ID);
} finally {
  await db.end({ timeout: 1 });
}
const values = {
  CLOUDHIKE_PROJECT_ID: "8d809c8f-b170-4bad-a3e9-bdd6a330a550",
  ...Object.fromEntries(required.map((key) => [key, source[key]])),
  CLOUDHIKE_AUTH_DEVELOPMENT: "0",
  CLOUDHIKE_AUTH_LOCAL_PREVIEW: "0",
  CLOUDHIKE_PRIMARY_ENABLED: "1",
  CLOUDHIKE_AUTH_ORIGIN: canonicalOrigin,
  CLOUDHIKE_BUSINESS_DOMAIN: 'afyadawa.co.tz',
  CLOUDHIKE_BUSINESS_DOMAINS_ENABLED: canonicalOrigin==='https://www.afyadawa.co.tz'?'1':'0',
  VITE_CLOUDHIKE_WORKSPACE: "1",
  VITE_PERFORMANCE_SAMPLE_RATE: source.VITE_PERFORMANCE_SAMPLE_RATE ?? "0.1",
  PERFORMANCE_LOG_ENABLED: "0",
};
for (const key of ["CLOUDHIKE_VAPID_PUBLIC_KEY", "JOBS_API_URL","JOBS_API_KEY","GOOGLE_SHEETS_CLIENT_ID","GOOGLE_SHEETS_CLIENT_SECRET","BULK_IMPORT_SCAN_URL","BULK_IMPORT_SCAN_TOKEN","OPENROUTER_MODEL"]) if (source[key]) values[key] = source[key];
const output =
  "# PRIVATE: import into Vercel Production, then redeploy. Never commit.\n# Application credentials copied from .env.local; managed Auth settings from this CloudHike production project.\n# Google credentials remain managed in CloudHike Auth Providers.\n# CloudHike Auth must allow return to "+canonicalOrigin+"\n\n" +
  Object.entries(values)
    .map(([key, value]) => key + "=" + JSON.stringify(value))
    .join("\n") +
  "\n";
assert.deepEqual(parseEnv(output), values);
assert.ok(!output.includes("CLOUDHIKE_DEVELOPMENT_DATABASE_URL="));
await writeFile(".env.vercel.production", output, { mode: 0o600 });
console.log(
  JSON.stringify({
    file: ".env.vercel.production",
    settings: Object.keys(values).length,
    secretsPrinted: false,
    productionGateVerified: true,
  }),
);
