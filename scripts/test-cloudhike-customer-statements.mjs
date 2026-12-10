import postgres from "postgres";
import { readFile } from "node:fs/promises";
const target = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if (
  !target ||
  process.env.CLOUDHIKE_AUTH_DEVELOPMENT !== "1" ||
  [process.env.CLOUDHIKE_DATABASE_URL, process.env.CLOUDHIKE_DIRECT_URL].includes(target)
)
  throw Error("Explicit development database required");
const db = postgres(target, {
    max: 1,
    prepare: false,
    connect_timeout: 15,
    connection: { statement_timeout: 180000 },
    onnotice() {},
  }),
  rollback = Error("Verified statement rollback");
try {
  if (
    (await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0]
      ?.runtime_environment !== "development"
  )
    throw Error("Development marker required");
  try {
    await db.begin(async (tx) => {
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      const file = "0088_supplier_customer_statements.sql";
      if (
        process.argv.includes("--candidate") &&
        !(await tx`select 1 from afyadawa_primary.extension_migrations where name=${file}`).length
      )
        await tx.unsafe(await readFile("cloudhike/migrations/" + file, "utf8")).simple();
      for (const test of ["supplier-sales.sql", "sales-returns.sql", "customer-statements.sql"])
        await tx.unsafe(await readFile("cloudhike/tests/" + test, "utf8")).simple();
      throw rollback;
    });
  } catch (e) {
    if (e !== rollback) throw e;
  }
  console.log(
    "PASS customer statements: invoices, partial payments, returned goods, refunds, opening/running balances, duplicate retries, same-name separation and tenant denial. All fixtures rolled back.",
  );
} catch (e) {
  console.error({ code: e.code, message: e.message, where: e.where });
  process.exitCode = 1;
} finally {
  await db.end({ timeout: 2 });
}
