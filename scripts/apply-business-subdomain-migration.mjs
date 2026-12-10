import postgres from "postgres";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { parseEnv } from "node:util";
const sourceEnv = parseEnv(await readFile(".env.cloudhike.development.source", "utf8"));
const url = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if (
  !url ||
  process.env.CLOUDHIKE_AUTH_DEVELOPMENT !== "1" ||
  ![sourceEnv.DATABASE_URL, sourceEnv.DIRECT_URL].includes(url) ||
  url === process.env.CLOUDHIKE_DATABASE_URL
)
  throw new Error("Required CloudHike development project only");
const db = postgres(url, { max: 1, prepare: false, onnotice() {} });
try {
  const [state] =
    await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
  if (state?.runtime_environment !== "development") throw new Error("Development marker required");
  const name = process.argv[2] || "0096_business_subdomains.sql";
  if (!["0096_business_subdomains.sql", "0097_business_login_binding.sql"].includes(name))
    throw new Error("Unexpected migration");
  const source = await readFile("cloudhike/migrations/" + name, "utf8"),
    sha = createHash("sha256").update(source).digest("hex");
  await db.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext('afyadawa-feature-migrations'))`;
    const [prior] =
      await tx`select sha256 from afyadawa_primary.extension_migrations where name=${name}`;
    if (prior) {
      if (prior.sha256 !== sha) throw new Error("Applied migration bytes changed");
      return;
    }
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    await tx.unsafe(source).simple();
    await tx`insert into afyadawa_primary.extension_migrations(name,sha256) values(${name},${sha})`;
  });
  console.log("Verified business subdomain migration on required CloudHike development project.");
} catch (e) {
  console.error({ code: e.code, message: e.message });
  process.exitCode = 1;
} finally {
  await db.end({ timeout: 2 });
}
