import postgres from "postgres";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";

const production = process.argv.includes("--production");
if (production) {
  const source = parseEnv(await readFile(".env.cloudhike.production.source", "utf8"));
  assert.ok([source.DATABASE_URL, source.DIRECT_URL].includes(process.env.CLOUDHIKE_DIRECT_URL));
} else {
  assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT, "1");
  assert.notEqual(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL, process.env.CLOUDHIKE_DIRECT_URL);
}

const target = production ? process.env.CLOUDHIKE_DIRECT_URL : process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.ok(target, "Explicit CloudHike database URL required");
const db = postgres(target, { max: 3, prepare: false, connect_timeout: 15, onnotice() {} });
let release;
let announce;
const held = new Promise((resolve) => { announce = resolve; });
const releaseHold = new Promise((resolve) => { release = resolve; });
const lockKey = "afyadawa:create_registration:" + randomUUID();

try {
  const [marker] = await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
  assert.equal(marker?.runtime_environment, production ? "production" : "development");
  const [migration] = await db`select 1 from afyadawa_primary.extension_migrations where name='0149_registration_submission_lock.sql'`;
  assert.ok(migration, "Registration serialization migration must be applied");

  const first = db.begin("read only", async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtextextended(${lockKey},0))`;
    announce();
    await releaseHold;
  });
  await held;

  let secondAcquired = false;
  const second = db.begin("read only", async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtextextended(${lockKey},0))`;
    secondAcquired = true;
  });
  await new Promise((resolve) => setTimeout(resolve, 250));
  assert.equal(secondAcquired, false, "A second request for the same owner must wait for the first transaction");

  release();
  await Promise.all([first, second]);
  assert.equal(secondAcquired, true);
  console.log(`Registration lock concurrency check passed (${production ? "production" : "development"}); no rows changed.`);
} finally {
  release();
  await db.end({ timeout: 2 });
}
