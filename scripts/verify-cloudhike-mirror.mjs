// Destination-only integration checks. Every fixture is rolled back.
import postgres from "postgres";
import assert from "node:assert/strict";
const db = postgres(process.env.CLOUDHIKE_DATABASE_URL, {
  max: 1,
  connect_timeout: 15,
  prepare: false,
});
const id = "00000000-0000-0000-0000-000000000001";
const raw = `{"id":"${id}","amount":9007199254740993.1234,"label":"initial"}`;
try {
  await db.begin(async (sql) => {
    await sql.unsafe(
      "CREATE TABLE supabase_mirror.__cloudhike_verify(id uuid PRIMARY KEY,amount numeric(22,4),label text)",
    );
    await sql.unsafe(
      `INSERT INTO afyadawa_mirror.tables(source_schema,name,checksum,columns,row_count,primary_keys) VALUES('public','__cloudhike_verify','fixture','[]',0,'["id"]')`,
    );
    const apply = async (events) =>
      sql.unsafe("SELECT afyadawa_mirror.apply_events($1::text::jsonb) AS applied", [
        JSON.stringify(events),
      ]);
    const event = (suffix, seq, old, next) => ({
      id: `00000000-0000-0000-0000-${suffix.padStart(12, "0")}`,
      seq,
      table: "__cloudhike_verify",
      old,
      new: next,
    });
    const first = event("10", "10", null, raw);
    assert.equal((await apply([first]))[0].applied, 1);
    assert.equal((await apply([first]))[0].applied, 0);
    assert.equal(
      (await sql.unsafe("SELECT amount::text FROM supabase_mirror.__cloudhike_verify"))[0].amount,
      "9007199254740993.1234",
    );
    const newest = `{"id":"${id}","amount":500,"label":"latest"}`;
    await apply([event("12", "12", raw, newest)]);
    await apply([event("11", "11", raw, `{"id":"${id}","amount":999,"label":"stale"}`)]);
    assert.equal(
      (await sql.unsafe("SELECT label FROM supabase_mirror.__cloudhike_verify"))[0].label,
      "latest",
    );
    await apply([event("14", "14", newest, null)]);
    await apply([event("13", "13", null, raw)]);
    assert.equal(
      (await sql.unsafe("SELECT count(*)::int AS count FROM supabase_mirror.__cloudhike_verify"))[0]
        .count,
      0,
    );
    throw new Error("ROLLBACK_VERIFIED");
  });
} catch (error) {
  if (error.message !== "ROLLBACK_VERIFIED") throw error;
  const [after] = await db.unsafe(
    "SELECT to_regclass('supabase_mirror.__cloudhike_verify') IS NULL AS clean",
  );
  assert.equal(after.clean, true);
  console.log(
    "Verified: original IDs, exact numeric precision, duplicate delivery, reordered updates and delete tombstones. All fixtures rolled back.",
  );
} finally {
  await db.end({ timeout: 2 });
}
