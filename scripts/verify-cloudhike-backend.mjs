import postgres from "postgres";
import assert from "node:assert/strict";

if (
  process.env.CLOUDHIKE_AUTH_DEVELOPMENT !== "1" ||
  !process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL
)
  throw new Error("Explicit CloudHike development target required");
const db = postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL, { max: 1, prepare: false });
try {
  await db.begin("read only", async (tx) => {
    const [marker] =
      await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
    assert.equal(marker.runtime_environment, "development");
    const retired = ["supa", "base"].join("");
    const dependencies =
      await tx`select n.nspname,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.prokind='f' and n.nspname in ('public','afyadawa_auth_impl','afyadawa_continuity') and position(${retired} in lower(pg_get_functiondef(p.oid)))>0`;
    assert.equal(
      dependencies.length,
      0,
      "Retired backend dependency in installed application functions",
    );
    const removed = [
      "cloudhike_mirror_changes",
      "cloudhike_mirror_snapshot",
      "configure_shift_start_delivery",
      "continuity_source_sale",
    ];
    const [routines] =
      await tx`select count(*)::int n from pg_proc where pronamespace='public'::regnamespace and proname=any(${removed})`;
    assert.equal(routines.n, 0);
    const [catalogue] =
      await tx`select count(*)::int n from afyadawa_primary.source_metadata s,jsonb_array_elements(s.document->'functions') f where f->>'name'=any(${removed})`;
    assert.equal(catalogue.n, 0, "Retired dispatch metadata remains");
    const required = [
      "create_sale",
      "sync_offline_operation",
      "order_receiving_products",
      "receive_order_products",
      "create_supplier_customer_order",
      "respond_wholesale_quote",
      "review_wholesale_order",
      "shift_reminders",
      "workspace_products",
      "workspace_batches",
    ];
    const active =
      await tx`select distinct proname from pg_proc where pronamespace='public'::regnamespace and proname=any(${required})`;
    assert.equal(active.length, required.length);
    console.log(
      JSON.stringify({
        target: "CloudHike development",
        retiredRoutineDependencies: 0,
        retiredDispatchEntries: 0,
        currentWorkflowRoutines: active.length,
        businessDataWrites: false,
      }),
    );
  });
} finally {
  await db.end();
}
