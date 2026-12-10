import postgres from "postgres";
import assert from "node:assert/strict";
const target = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if (
  !target ||
  process.env.CLOUDHIKE_AUTH_DEVELOPMENT !== "1" ||
  target === process.env.CLOUDHIKE_DATABASE_URL
)
  throw Error("Development only");
const db = postgres(target, { max: 1, prepare: false });
const abort = new AbortController();
try {
  assert.equal(
    (await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0]
      .runtime_environment,
    "development",
  );
  const job = await db.begin(async (tx) => {
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    return (await tx`select id from delivery_jobs order by created_at limit 1`)[0]?.id;
  });
  assert.ok(job, "Existing shipment required; this test creates no records");
  const response = await fetch("http://127.0.0.1:5173/api/deliveries/events?job=" + job, {
    signal: abort.signal,
    headers: { Origin: "http://127.0.0.1:5173" },
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/event-stream/);
  const reader = response.body.getReader();
  async function event() {
    let text = "";
    const deadline = setTimeout(() => abort.abort(), 10000);
    try {
      while (!text.includes("tracking-changed")) {
        const chunk = await reader.read();
        assert.equal(chunk.done, false);
        text += new TextDecoder().decode(chunk.value);
      }
      assert.equal(text.includes("phone"), false);
      return text;
    } finally {
      clearTimeout(deadline);
    }
  }
  await event();
  await db`select pg_notify('afyadawa_delivery_changes',${job})`;
  await event();
  abort.abort();
  const denied = await fetch("http://127.0.0.1:5173/api/deliveries/events?job=" + job, {
    headers: { Origin: "https://unrelated.invalid" },
  });
  assert.equal(denied.status, 403);
  console.log(
    "PASS native HTTP SSE receives committed PostgreSQL delivery invalidation, no rider/customer data in stream, cross-origin request denied; no rows changed",
  );
} finally {
  abort.abort();
  await db.end({ timeout: 2 });
}
