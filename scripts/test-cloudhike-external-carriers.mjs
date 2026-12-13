import postgres from "postgres";
import { readFile } from "node:fs/promises";
const target = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if (
  !target ||
  process.env.CLOUDHIKE_AUTH_DEVELOPMENT !== "1" ||
  [process.env.CLOUDHIKE_DATABASE_URL, process.env.CLOUDHIKE_DIRECT_URL].includes(target)
)
  throw Error("Explicit development target required");
const db = postgres(target, {
    max: 1,
    prepare: false,
    connect_timeout: 15,
    connection: { statement_timeout: 60000 },
    onnotice() {},
  }),
  rollback = Error("verified rollback");
try {
  const [marker] =
    await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
  if (marker?.runtime_environment !== "development") throw Error("Development marker required");
  try {
    await db.begin(async (tx) => {
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      if (process.argv.includes("--candidate"))
        await tx
          .unsafe(
            await readFile("cloudhike/migrations/0148_wholesale_carrier_order_timeline.sql", "utf8"),
          )
          .simple();
      await tx.unsafe(await readFile("cloudhike/tests/external-carriers.sql", "utf8")).simple();
      throw rollback;
    });
  } catch (e) {
    if (e !== rollback) throw e;
  }
  console.log(
    "PASS external carriers, customer and supplier transport history, duplicate/stale rejection, audited status corrections, receipt locks, permissions, buyer status sync, stock invariance and tracking privacy; fixtures rolled back",
  );
} catch (e) {
  console.error({ code: e.code, message: e.message, where: e.where });
  process.exitCode = 1;
} finally {
  await db.end({ timeout: 2 });
}
