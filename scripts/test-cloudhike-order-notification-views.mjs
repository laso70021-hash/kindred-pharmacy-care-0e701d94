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
      if (process.argv.includes("--candidate")) {
        for (const file of ["0064_order_notification_views.sql", "0065_order_notification_title_matching.sql"])
          await tx.unsafe(await readFile(`cloudhike/migrations/${file}`, "utf8")).simple();
      }
      await tx.unsafe(await readFile("cloudhike/tests/order-notification-views.sql", "utf8")).simple();
      throw rollback;
    });
  } catch (e) {
    if (e !== rollback) throw e;
  }
  console.log(
    "PASS per-user order alert acknowledgement, subsequent updates, clear, tenant denial, retries and preserved orders; fixtures rolled back",
  );
} catch (e) {
  console.error({ code: e.code, message: e.message, where: e.where });
  process.exitCode = 1;
} finally {
  await db.end({ timeout: 2 });
}
