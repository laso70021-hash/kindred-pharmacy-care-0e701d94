// Activation requires persisted evidence and live consistency checks; never bypass the gate.
import postgres from "postgres";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { parseEnv } from "node:util";
import { digest } from "./production-reconciliation.mjs";
import { openIdentity, identityVersion } from "../src/lib/continuity-identity.server.ts";
const json = async (path) => JSON.parse(await readFile(path, "utf8"));
const manifest = await json("tmp/production-cutover-manifest.json.local");
const applied = await json("tmp/production-cutover-applied.json.local");
const workflows = await json("tmp/production-workflow-verification.json.local");
const accounts = await json("tmp/production-account-verification.json.local");
const backup = await json("tmp/production-remote-backup.json.local");
assert.equal(applied.backupSha256, manifest.backupSha256);
assert.equal(applied.dryRun, false);
assert.equal(backup.backupSha256, manifest.backupSha256);
assert.equal(backup.verified, true);
assert.equal(backup.anonymousStatus, 403);
assert.equal(workflows.production, true);
assert.equal(workflows.rollbackOnly, true);
assert.equal(workflows.passed.length, 7);
assert.equal(accounts.production, true);
assert.equal(accounts.passwordLogin, true);
assert.equal(accounts.passwordRecovery, true);
assert.equal(accounts.sessionCsrf, true);
assert.ok(accounts.checks >= 20);
const bytes = await readFile(manifest.path);
assert.equal(digest(bytes), manifest.backupSha256);
const capture = JSON.parse(gunzipSync(bytes));
const service = parseEnv(await readFile(".env.cloudhike.production.source", "utf8"));
assert.ok([service.DIRECT_URL, service.DATABASE_URL].includes(process.env.CLOUDHIKE_DIRECT_URL));
assert.notEqual(process.env.CLOUDHIKE_DIRECT_URL, process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL);
const db = postgres(process.env.CLOUDHIKE_DIRECT_URL, { max: 1, prepare: false });
const evidence = {
  backupSha256: manifest.backupSha256,
  workflows: workflows.passed,
  accountChecks: accounts.checks,
  filesVerified: applied.files,
  anonymousStorageDenied: true,
};
try {
  await db.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext('afyadawa-production-native-cutover'))`;
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    const [marker] =
      await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton for update`;
    assert.equal(marker.runtime_environment, "production");
    const [gate] =
      await tx`select * from afyadawa_primary.migration_state where singleton for update`;
    assert.equal(gate.mode, "preparing");
    assert.equal(gate.source_manifest_sha256, manifest.backupSha256);
    assert.equal(gate.source_project, process.env.CLOUDHIKE_SOURCE_PROJECT_ID);
    const [record] =
      await tx`select backup_sha256 from afyadawa_primary.production_cutovers where backup_sha256=${manifest.backupSha256}`;
    assert.ok(record);
    const [totals] =
      await tx`select (select count(*)::int from sales) sales,(select count(*)::int from inventory_batches) batches,(select coalesce(sum(quantity),0) from inventory_batches) units,(select count(*)::int from products) products,(select count(*)::int from auth.users) users,(select count(*)::int from afyadawa_primary.file_links) files,(select count(*)::int from storage.buckets where public) public_buckets,(select count(*)::int from wholesale_orders where order_number='WO-261203-DC20F') removed_demo`;
    assert.equal(totals.sales, capture.target["public.sales"].length);
    assert.equal(totals.batches, capture.target["public.inventory_batches"].length);
    assert.equal(totals.products, capture.target["public.products"].length);
    assert.equal(
      Number(totals.units),
      capture.target["public.inventory_batches"].reduce((n, r) => n + Number(r.quantity), 0),
    );
    assert.equal(totals.users, capture.target["auth.users"].length);
    assert.equal(totals.files, applied.files);
    assert.equal(totals.public_buckets, 0);
    assert.equal(totals.removed_demo, 0);
    const credentials =
      await tx`select c.user_id,c.envelope,c.security_version,u.email from afyadawa_primary.credentials c join auth.users u on u.id=c.user_id`;
    assert.equal(credentials.length, totals.users);
    for (const c of credentials) {
      const identity = openIdentity(
        c.envelope,
        process.env.CLOUDHIKE_SOURCE_PROJECT_ID,
        c.user_id,
        process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,
        "primary",
      );
      assert.equal(identityVersion(identity), c.security_version);
      assert.equal(identity.email, c.email);
    }
    const retired = [
      "cloudhike_mirror_changes",
      "cloudhike_mirror_snapshot",
      "configure_shift_start_delivery",
      "continuity_source_sale",
    ];
    assert.equal(
      (
        await tx`select count(*)::int n from pg_proc where pronamespace='public'::regnamespace and proname=any(${retired})`
      )[0].n,
      0,
    );
    assert.equal(
      (
        await tx`select count(*)::int n from afyadawa_primary.source_metadata s,jsonb_array_elements(s.document->'functions') f where f->>'name'=any(${retired})`
      )[0].n,
      0,
    );
    assert.equal(
      (
        await tx`select count(*)::int n from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','afyadawa_private') and not t.tgisinternal and t.tgenabled='D'`
      )[0].n,
      0,
    );
    await tx`update afyadawa_primary.migration_state set mode='validated',destination_restore_verified=true,authorization_tests_passed=true,stock_reconciled=true,files_verified=true,legacy_cleanup_verified=true,updated_at=clock_timestamp() where singleton`;
    await tx`update afyadawa_primary.workspace_state set operational_ready=true where singleton`;
    await tx`update afyadawa_primary.production_cutovers set evidence=evidence||${tx.json({ ...evidence, totals, mode: "active" })} where backup_sha256=${manifest.backupSha256}`;
    await tx`update afyadawa_primary.migration_state set mode='active',updated_at=clock_timestamp() where singleton`;
    evidence.totals = totals;
  });
  await writeFile(
    "tmp/production-activation-verification.json.local",
    JSON.stringify({ ...evidence, mode: "active" }, null, 2),
  );
  console.log(
    JSON.stringify({
      productionGate: "active",
      accounts: evidence.totals.users,
      sales: evidence.totals.sales,
      files: evidence.filesVerified,
    }),
  );
} finally {
  await db.end({ timeout: 1 });
}
