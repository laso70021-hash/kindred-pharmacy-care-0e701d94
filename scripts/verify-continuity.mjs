// CloudHike concurrency checks run in an isolated, private scratch schema.
// No application inventory, sale, account or reservation is used or changed.
import { readFile } from "node:fs/promises";
import { randomBytes, randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import postgres from "postgres";
const schema = `afyadawa_continuity_test_${randomBytes(6).toString("hex")}`;
if (!/^afyadawa_continuity_test_[a-f0-9]{12}$/.test(schema)) throw new Error("Unsafe test schema");
const db = postgres(process.env.CLOUDHIKE_DATABASE_URL, {
  max: 2,
  prepare: false,
  connect_timeout: 15,
  onnotice: () => {},
});
const uid = [randomUUID(), randomUUID()],
  pharmacy = randomUUID(),
  branch = randomUUID(),
  product = randomUUID();
const uuid = () => {
  const v = randomUUID();
  return v.slice(0, 14) + "8" + v.slice(15);
};
const payload = (
  items = [{ product_id: product, quantity: 1, unit_price: 100 }],
  discount = 0,
) => ({ items, method: "cash", discount, reference: "" });
const op = async (user = uid[0], body = payload(), backend = "cloudhike") => {
  const id = uuid();
  await db.unsafe(
    `INSERT INTO ${schema}.operations(id,user_id,pharmacy_id,branch_id,payload,captured_at,backend) VALUES($1,$2,$3,$4,$5::text::jsonb,clock_timestamp(),$6)`,
    [id, user, pharmacy, branch, JSON.stringify(body), backend],
  );
  return id;
};
const commit = (id, user = uid[0]) =>
  db.unsafe(`SELECT ${schema}.commit_reserved_sale($1,$2) receipt`, [id, user]);
const stock = async (id = product, quantity = 1, expiry = "2099-01-01") => {
  const slot = randomUUID();
  await db.unsafe(
    `INSERT INTO ${schema}.stock VALUES($1,$2,$3,$4,$5,$6,100,50,'Synthetic test product',$7,clock_timestamp())`,
    [slot, randomUUID(), pharmacy, branch, id, quantity, expiry],
  );
  return slot;
};
let checks = 0;
try {
  const migration = await readFile(
    new URL("../supabase/migrations/cloudhike/0003_continuity.sql", import.meta.url),
    "utf8",
  );
  await db.unsafe(migration.replaceAll("afyadawa_continuity", schema)).simple();
  await db.unsafe(`UPDATE ${schema}.control SET enabled=true,pool_ready=true`);
  for (const user of uid)
    await db.unsafe(
      `INSERT INTO ${schema}.certificates VALUES($1,$2,$3,$4,NULL,clock_timestamp()-interval '1 minute',clock_timestamp()+interval '1 hour',true,'Fixture business','Fixture branch','FIX',false)`,
      [randomUUID(), user, pharmacy, branch],
    );
  await stock();
  const ids = [await op(), await op(uid[1])];
  const results = await Promise.allSettled([commit(ids[0]), commit(ids[1], uid[1])]);
  if (results.every((r) => r.status === "rejected")) throw results[0].reason;
  assert.equal(
    results.filter((r) => r.status === "fulfilled").length,
    1,
    "Only one cashier may sell the last reserved unit",
  );
  checks++;
  const winning = results[0].status === "fulfilled" ? 0 : 1;
  const before = (
    await db.unsafe(
      `SELECT sum(remaining)::int remaining,(SELECT count(*)::int FROM ${schema}.operations WHERE state='confirmed') confirmed FROM ${schema}.stock`,
    )
  )[0];
  assert.equal(before.remaining, 0);
  assert.equal(before.confirmed, 1);
  checks++;
  const first = await commit(ids[winning], uid[winning]),
    again = await commit(ids[winning], uid[winning]);
  assert.deepEqual(first[0].receipt, again[0].receipt, "Retry returns the original receipt");
  checks++;
  await assert.rejects(() =>
    db.unsafe(`UPDATE ${schema}.operations SET backend='supabase' WHERE id=$1`, [ids[winning]]),
  );
  checks++;
  const uncertain = await op(uid[0], payload(), "supabase");
  await assert.rejects(
    () => commit(uncertain),
    (e) => e.code === "42501",
    "An uncertain source sale can never execute on standby",
  );
  checks++;
  await assert.rejects(
    () => commit(ids[winning], uid[1 - winning]),
    (e) => e.code === "42501",
    "A receipt cannot be accessed by another cashier",
  );
  checks++;
  await stock(product, 2);
  const absent = randomUUID();
  const incomplete = await op(
    uid[0],
    payload([
      { product_id: product, quantity: 1, unit_price: 100 },
      { product_id: absent, quantity: 1, unit_price: 100 },
    ]),
  );
  await assert.rejects(
    () => commit(incomplete),
    (e) => e.code === "PST01",
  );
  assert.equal(
    (await db.unsafe(`SELECT sum(remaining)::int n FROM ${schema}.stock`))[0].n,
    2,
    "Partial allocation rolls back",
  );
  checks++;
  const wrongPrice = await op(
    uid[0],
    payload([{ product_id: product, quantity: 1, unit_price: 1 }]),
  );
  await assert.rejects(
    () => commit(wrongPrice),
    (e) => e.code === "PST01",
  );
  checks++;
  const expired = randomUUID();
  await stock(expired, 1, "2000-01-01");
  const expiredOp = await op(
    uid[0],
    payload([{ product_id: expired, quantity: 1, unit_price: 100 }]),
  );
  await assert.rejects(
    () => commit(expiredOp),
    (e) => e.code === "PST01",
  );
  checks++;
  const discount = await op(uid[0], payload(undefined, 101));
  await assert.rejects(() => commit(discount));
  checks++;
  const noPermission = await op();
  await db.unsafe(`UPDATE ${schema}.certificates SET closed=true`);
  await assert.rejects(
    () => commit(noPermission),
    (e) => e.code === "42501",
  );
  checks++;
  console.log(
    JSON.stringify({
      checks,
      concurrency: "passed",
      deduplication: "passed",
      atomicRollback: "passed",
      sourceRouting: "preserved",
    }),
  );
} finally {
  await db.unsafe(`DROP SCHEMA IF EXISTS ${schema} CASCADE`).simple();
  const absent = await db.unsafe("SELECT 1 FROM pg_namespace WHERE nspname=$1", [schema]);
  assert.equal(absent.length, 0, "Scratch schema must be removed");
  await db.end();
}
