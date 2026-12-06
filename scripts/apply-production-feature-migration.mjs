import postgres from "postgres";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { createHash } from "node:crypto";
const name = process.argv[2];
assert.match(name ?? "", /^\d{4}_[a-z0-9_]+\.sql$/);
const source = parseEnv(await readFile(".env.cloudhike.production.source", "utf8"));
assert.ok([source.DATABASE_URL, source.DIRECT_URL].includes(process.env.CLOUDHIKE_DIRECT_URL));
const bytes = await readFile("cloudhike/migrations/" + name);
const hash = createHash("sha256").update(bytes).digest("hex");
const db = postgres(process.env.CLOUDHIKE_DIRECT_URL, { max: 1, prepare: false });
try {
  await db.begin(async (tx) => {
    assert.equal(
      (
        await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`
      )[0]?.runtime_environment,
      "production",
    );
    await tx`select pg_advisory_xact_lock(hashtext('afyadawa-feature-migrations'))`;
    const [prior] =
      await tx`select sha256 from afyadawa_primary.extension_migrations where name=${name}`;
    if (prior) {
      assert.equal(prior.sha256, hash, "Applied migration bytes changed");
      return;
    }
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    await tx.unsafe(bytes.toString("utf8"));
    await tx`insert into afyadawa_primary.extension_migrations(name,sha256) values(${name},${hash})`;
  });
  console.log("Verified CloudHike production migration: " + name);
} finally {
  await db.end({ timeout: 2 });
}
