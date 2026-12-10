import postgres from "postgres";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const target = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if (
  !target ||
  process.env.CLOUDHIKE_AUTH_DEVELOPMENT !== "1" ||
  [process.env.CLOUDHIKE_DATABASE_URL, process.env.CLOUDHIKE_DIRECT_URL].includes(target)
)
  throw Error("Explicit development database required");
const db = postgres(target, { max: 1, prepare: false, connect_timeout: 15, onnotice() {} }),
  received = [],
  token = randomUUID(),
  rollback = Error("Rollback notification test");
let listener, resolve;
const delivered = new Promise((r) => {
  resolve = r;
});
try {
  assert.equal(
    (await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0]
      .runtime_environment,
    "development",
  );
  listener = await db.listen("afyadawa_order_changes", (payload) => {
    if (payload === token) {
      received.push(payload);
      resolve();
    }
  });
  const emit = async (tx) => {
    await tx
      .unsafe(
        "CREATE TEMP TABLE wholesale_orders(supplier_id uuid) ON COMMIT DROP; CREATE TRIGGER native_push_test AFTER INSERT ON pg_temp.wholesale_orders FOR EACH ROW EXECUTE FUNCTION afyadawa_private.push_order_change()",
      )
      .simple();
    await tx`insert into pg_temp.wholesale_orders values(${token}),(${token})`;
  };
  try {
    await db.begin(async (tx) => {
      await emit(tx);
      throw rollback;
    });
  } catch (e) {
    if (e !== rollback) throw e;
  }
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(received.length, 0, "Rolled-back operations must not publish");
  await db.begin(emit);
  let timer;
  try {
    await Promise.race([
      delivered,
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(Error("CloudHike committed notification not delivered")),
          5000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(received.length, 1, "One transaction should produce one tenant signal");
  console.log(
    "PASS native CloudHike LISTEN/NOTIFY: rollback sends nothing; commit pushes one coalesced tenant signal. Temporary tables dropped; no business records changed.",
  );
} catch (e) {
  console.error({ code: e.code, message: e.message });
  process.exitCode = 1;
} finally {
  await listener?.unlisten();
  await db.end({ timeout: 2 });
}
