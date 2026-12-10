import postgres from "postgres";
import { readFile } from "node:fs/promises";
if (
  process.env.CLOUDHIKE_AUTH_DEVELOPMENT !== "1" ||
  !process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL
)
  throw Error("Explicit development target required");
if (
  [process.env.CLOUDHIKE_DATABASE_URL, process.env.CLOUDHIKE_DIRECT_URL].includes(
    process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL,
  )
)
  throw Error("Production target refused");
const db = postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL, {
  max: 1,
  prepare: false,
  connect_timeout: 15,
  onnotice() {},
  connection: { statement_timeout: 60000 },
});
const rollback = new Error("ROLLBACK_VERIFIED_FIXTURES");
try {
  const [marker] =
    await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
  if (marker?.runtime_environment !== "development")
    throw Error("Development database marker required");
  try {
    await db.begin(async (tx) => {
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      if (process.argv.includes("--candidate"))
        await tx
          .unsafe(await readFile("cloudhike/migrations/0057_supplier_order_amendments.sql", "utf8"))
          .simple();
      await tx.unsafe(await readFile("cloudhike/tests/order-amendments.sql", "utf8")).simple();
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
  console.log(
    "PASS CloudHike owner submission, chosen supplier, amendment acceptance/rejection/withdrawal, status, authorization, retries, revision and stock checks; all test data rolled back",
  );
} catch (error) {
  console.error({ code: error.code, message: error.message, where: error.where });
  process.exitCode = 1;
} finally {
  await db.end({ timeout: 2 });
}
