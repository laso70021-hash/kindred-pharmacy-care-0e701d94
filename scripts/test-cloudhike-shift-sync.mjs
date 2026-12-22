// node --env-file=.env.local --import tsx scripts/test-cloudhike-shift-sync.mjs
import assert from "node:assert/strict";
import postgres from "postgres";
import { executeCloudQuery } from "../src/lib/cloudhike-query.server.ts";

const url = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if (!url) throw new Error("Development database required");
const db = postgres(url, { max: 1, prepare: false, connect_timeout: 15, onnotice() {} });
const rollback = new Error("rollback fixtures");
try {
  await db.begin(async (tx) => {
    const [env] =
      await tx`SELECT runtime_environment FROM afyadawa_primary.workspace_state WHERE singleton`;
    assert.equal(env?.runtime_environment, "development");
    await tx`SET LOCAL afyadawa.rpc_definer='on'`;
    const [p] = await tx`SELECT p.pharmacy_id, h.owner_id, b.branch_id, p.id, p.selling_price
      FROM public.products p JOIN public.pharmacies h ON h.id=p.pharmacy_id
      JOIN public.inventory_batches b ON b.product_id=p.id
      WHERE h.business_type='pharmacy' AND public.pharmacy_is_current(h.id)
        AND p.is_active AND p.selling_price>0 AND b.quantity>1
        AND b.expiry_date>=current_date AND b.quality_status='released' ORDER BY b.id LIMIT 1`;
    assert.ok(p, "Need a stocked development pharmacy");
    const actor = {
      id: p.owner_id,
      email: "test@example.invalid",
      version: "1",
      method: "password",
    };
    await tx`SELECT set_config('request.jwt.claim.sub',${actor.id},true),set_config('request.jwt.claim.role','authenticated',true)`;
    const [policy] = await tx`SELECT coalesce((afyadawa_private.operation_policy(
      ${p.pharmacy_id},${actor.id},${p.branch_id})->>'maximum_hours')::int,24) AS hours`;
    let [shift] = await tx`UPDATE public.employee_shifts SET started_at=now()-make_interval(hours=>${policy.hours},mins=>5),
      extended_minutes=0,status='active',branch_id=${p.branch_id}
      WHERE pharmacy_id=${p.pharmacy_id} AND user_id=${actor.id} AND ended_at IS NULL RETURNING id`;
    if (!shift)
      [shift] =
        await tx`INSERT INTO public.employee_shifts(pharmacy_id,user_id,branch_id,status,started_at)
      VALUES(${p.pharmacy_id},${actor.id},${p.branch_id},'active',now()-make_interval(hours=>${policy.hours},mins=>5)) RETURNING id`;
    const stock = async () =>
      Number(
        (
          await tx`SELECT sum(quantity) AS n FROM public.inventory_batches
      WHERE product_id=${p.id} AND branch_id=${p.branch_id}`
        )[0].n,
      );
    const before = await stock();
    const args = {
      _id: crypto.randomUUID(),
      _pharmacy: p.pharmacy_id,
      _branch: p.branch_id,
      _kind: "sale",
      _captured_at: new Date().toISOString(),
      _payload: {
        method: "cash",
        discount: 0,
        reference: "ROLLBACK-SYNC",
        items: [{ product_id: p.id, quantity: 1, unit_price: Number(p.selling_price) }],
      },
    };
    // Route the native request transaction through a savepoint inside the rollback fixture.
    const scoped = { begin: (run) => tx.savepoint(run) };
    const send = (shiftId = shift.id, userId = actor.id) =>
      executeCloudQuery(scoped, actor, {
        kind: "rpc",
        name: "sync_offline_operation",
        requestId: crypto.randomUUID(),
        args,
        offline: { userId, shiftId },
      });
    await assert.rejects(send(shift.id, crypto.randomUUID()), /Sign-in could not be verified/);
    await assert.rejects(send(), /Maximum shift duration reached/);
    assert.equal(await stock(), before);
    await tx`SET LOCAL afyadawa.rpc_definer='off'`;
    await tx`SELECT public.approve_shift_extension(${shift.id},30,'Rollback test for delayed receipt')`;
    await assert.rejects(send(crypto.randomUUID()), /original shift is no longer active/);
    await tx`SET LOCAL afyadawa.rpc_definer='on'`;
    assert.equal(await stock(), before);
    const saved = await send();
    assert.ok(saved.data.id);
    assert.equal(saved.data.kind, "sale");
    assert.equal(Date.parse(saved.data.captured_at), Date.parse(args._captured_at));
    await tx`SELECT public.submit_blind_shift_close(${shift.id},${p.selling_price},0,0,0,
      'Rollback receipt sync test',${crypto.randomUUID()})`;
    const [current] = await tx`SELECT public.my_open_shift() AS active`;
    assert.equal(current.active,null);
    const replay = await send();
    assert.deepEqual(replay.data, saved.data);
    await tx`SET LOCAL afyadawa.rpc_definer='on'`;
    assert.equal(await stock(), before - 1);
    const [row] =
      await tx`SELECT count(*) AS n FROM public.sales s JOIN public.sale_payments sp ON sp.sale_id=s.id
      WHERE s.id=${saved.data.id} AND s.shift_id=${shift.id} AND s.cashier_id=${actor.id}
        AND s.branch_id=${p.branch_id} AND s.pharmacy_id=${p.pharmacy_id} AND sp.amount=${p.selling_price}`;
    assert.equal(Number(row.n), 1);
    throw rollback;
  });
} catch (error) {
  if (error !== rollback) {
    console.error(error.code, error.message);
    process.exitCode = 1;
  } else
    console.log(
      "Shift rejection, account isolation, rollback, retry after close, payment and stock verified. Fixtures rolled back.",
    );
} finally {
  await db.end({ timeout: 2 });
}
