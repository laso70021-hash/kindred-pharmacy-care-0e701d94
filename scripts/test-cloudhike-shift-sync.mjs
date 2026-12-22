// node --env-file=.env.local --import tsx scripts/test-cloudhike-shift-sync.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
    if (process.argv.includes("--rehearse")) {
      await tx.unsafe(
        await readFile("cloudhike/migrations/0152_shift_duration_permissions.sql", "utf8"),
      );
    }
    const [p] =
      await tx`SELECT p.pharmacy_id, h.owner_id, b.branch_id, p.id, p.selling_price, m.user_id AS cashier
      FROM public.products p JOIN public.pharmacies h ON h.id=p.pharmacy_id
      JOIN public.inventory_batches b ON b.product_id=p.id
      JOIN public.pharmacy_memberships m ON m.pharmacy_id=h.id AND m.is_active
      JOIN public.pharmacy_access_roles r ON r.id=m.access_role_id
      WHERE h.business_type='pharmacy' AND public.pharmacy_is_current(h.id)
        AND 'sales.create'=ANY(r.permissions) AND 'shifts.view'=ANY(r.permissions)
        AND NOT ('shifts.manage'=ANY(r.permissions))
        AND CASE WHEN cardinality(m.branch_ids)>0 THEN b.branch_id=ANY(m.branch_ids)
           ELSE m.branch_id IS NULL OR b.branch_id=m.branch_id END
        AND p.is_active AND p.selling_price>0 AND b.quantity>1
        AND b.expiry_date>=current_date AND b.quality_status='released'
        ORDER BY (m.role='cashier') DESC, b.id LIMIT 1`;
    assert.ok(p, "Need a stocked development pharmacy");
    const actor = {
      id: p.cashier,
      email: "test@example.invalid",
      version: "1",
      method: "password",
    };
    const manager = { ...actor, id: p.owner_id };
    const asActor = (user) =>
      tx`SELECT set_config('request.jwt.claim.sub',${user.id},true),set_config('request.jwt.claim.role','authenticated',true)`;
    await asActor(actor);
    const denied = { code: "42501" };
    await assert.rejects(
      tx.savepoint((t) => t`SELECT save_shift_duration(${p.pharmacy_id},${p.branch_id},600)`),
      denied,
    );
    await assert.rejects(
      tx.savepoint((t) => t`SELECT save_shift_duration(${p.pharmacy_id},NULL,600)`),
      denied,
    );
    const [defaults] =
      await tx`SELECT shift_rules(${p.pharmacy_id})->>'default_shift_minutes' AS minutes`;
    assert.equal(defaults.minutes, "750");
    await asActor(manager);
    await tx`SELECT save_shift_duration(${p.pharmacy_id},NULL,750)`;
    await assert.rejects(
      tx.savepoint((t) => t`SELECT save_shift_duration(${p.pharmacy_id},gen_random_uuid(),600)`),
      denied,
    );
    const undoDuration = new Error("rollback delegated timing");
    await assert.rejects(
      tx.savepoint(async (t) => {
        await t`UPDATE pharmacy_memberships SET branch_ids=ARRAY[${p.branch_id}::uuid],
        branch_permissions=jsonb_build_object(${p.branch_id}::text,'["shifts.view","shifts.manage"]'::jsonb)
        WHERE user_id=${actor.id} AND pharmacy_id=${p.pharmacy_id}`;
        await t`SELECT set_config('request.jwt.claim.sub',${actor.id},true)`;
        await t`SELECT save_shift_duration(${p.pharmacy_id},${p.branch_id},600)`;
        await assert.rejects(
          t.savepoint((q) => q`SELECT save_shift_duration(${p.pharmacy_id},NULL,900)`),
          denied,
        );
        await assert.rejects(
          t.savepoint((q) => q`SELECT save_shift_duration(gen_random_uuid(),${p.branch_id},900)`),
          denied,
        );
        const [custom] =
          await t`INSERT INTO employee_shifts(pharmacy_id,user_id,branch_id,status,started_at,scheduled_minutes)
        VALUES(${p.pharmacy_id},${manager.id},${p.branch_id},'active',now()-interval '601 minutes',960)
        RETURNING id, scheduled_minutes`;
        assert.equal(custom.scheduled_minutes, 600);
        await t`SELECT afyadawa_private.end_due_shifts()`;
        const [closed] =
          await t`SELECT ended_at=started_at+interval '600 minutes' AS correct FROM employee_shifts WHERE id=${custom.id}`;
        assert.equal(closed.correct, true);
        throw undoDuration;
      }),
      (e) => e === undoDuration,
    );
    await asActor(actor);
    const [policy] = await tx`SELECT coalesce((afyadawa_private.operation_policy(
      ${p.pharmacy_id},${actor.id},${p.branch_id})->>'maximum_hours')::int,24) AS hours`;
    let [shift] =
      await tx`UPDATE public.employee_shifts SET started_at=now()-make_interval(hours=>${policy.hours},mins=>5),
      extended_minutes=0,status='active',branch_id=${p.branch_id}
      WHERE pharmacy_id=${p.pharmacy_id} AND user_id=${actor.id} AND ended_at IS NULL RETURNING id`;
    if (!shift)
      [shift] =
        await tx`INSERT INTO public.employee_shifts(pharmacy_id,user_id,branch_id,status,started_at)
      VALUES(${p.pharmacy_id},${actor.id},${p.branch_id},'active',now()-make_interval(hours=>${policy.hours},mins=>5)) RETURNING id`;
    const deadline = async () =>
      (
        await tx`SELECT afyadawa_private.shift_deadline(id,started_at,extended_minutes)::text AS limit_at FROM employee_shifts WHERE id=${shift.id}`
      )[0].limit_at;
    const setAge = async (minutes) =>
      tx`UPDATE employee_shifts SET started_at=clock_timestamp()-make_interval(mins=>${minutes}) WHERE id=${shift.id}`;
    const keepWorking = async (when) =>
      tx.savepoint((t) => t`SELECT public.extend_own_shift(${shift.id},${when}::timestamptz)`);
    await tx`SET LOCAL afyadawa.rpc_definer='off'`;
    assert.equal(
      (await tx`UPDATE employee_shifts SET scheduled_minutes=900 WHERE id=${shift.id} RETURNING id`)
        .length,
      0,
    );
    await tx`SET LOCAL afyadawa.rpc_definer='on'`;
    assert.equal(
      (await tx`SELECT scheduled_minutes FROM employee_shifts WHERE id=${shift.id}`)[0]
        .scheduled_minutes,
      750,
    );
    await setAge(725);
    const initial = await deadline();
    await assert.rejects(keepWorking(initial), denied);
    await assert.rejects(
      tx.savepoint((t) => t`SELECT approve_shift_extension(${shift.id},30,'Self approval')`),
      /permission|access|denied/i,
    );
    await asActor(manager);
    await assert.rejects(keepWorking(initial), /Own assigned/);
    await tx`SELECT approve_shift_extension(${shift.id},30,'Approved extra time')`;
    await asActor(actor);
    assert.equal(Date.parse(await deadline()) - Date.parse(initial), 1800000);
    await setAge(755);
    await tx`SELECT afyadawa_private.end_due_shifts()`;
    assert.equal(
      (await tx`SELECT ended_at FROM employee_shifts WHERE id=${shift.id}`)[0].ended_at,
      null,
    );
    for (const user of [manager, actor]) {
      const undo = new Error("undo end test");
      await assert.rejects(
        tx.savepoint(async (t) => {
          await t`SELECT set_config('request.jwt.claim.sub',${user.id},true)`;
          const [first] = await t`SELECT public.end_shift_now(${shift.id})::text AS at`;
          assert.ok(first.at);
          assert.equal(
            (await t`SELECT public.end_shift_now(${shift.id})::text AS at`)[0].at,
            first.at,
          );
          throw undo;
        }),
        (e) => e === undo,
      );
    }
    await setAge(785);
    const cutoff = await deadline();
    await tx`SELECT afyadawa_private.end_due_shifts()`;
    await tx`SELECT afyadawa_private.end_due_shifts()`;
    const [ended] =
      await tx`SELECT ended_at::text AS at, counted_cash, review_status FROM employee_shifts WHERE id=${shift.id}`;
    assert.equal(ended.at, cutoff);
    assert.equal(ended.counted_cash, null);
    assert.equal(ended.review_status, "pending");
    assert.equal(
      (await tx`SELECT id FROM shift_events WHERE shift_id=${shift.id} AND action='auto_end'`)
        .length,
      1,
    );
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
      _captured_at: new Date(Date.parse(cutoff) - 60_000).toISOString(),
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
    await assert.rejects(send(), /Request receipt approval/);
    assert.equal(await stock(), before);
    await tx`SET LOCAL afyadawa.rpc_definer='off'`;
    const extend = async (request = null, user = actor, target = shift.id) =>
      (
        await executeCloudQuery(scoped, user, {
          kind: "rpc",
          name: "resolve_shift_close_extension",
          requestId: crypto.randomUUID(),
          args: {
            _shift: target,
            _receipts: request ? null : [args._id],
            _request: request,
            _note: request ? "Verify saved receipt" : null,
          },
        })
      ).data;
    const stranger = { ...actor, id: crypto.randomUUID() };
    await assert.rejects(extend(null, stranger));
    await assert.rejects(extend(null, actor, crypto.randomUUID()));
    const request = await extend();
    assert.equal(request.approved, false);
    assert.deepEqual(request.receipts, [args._id]);
    assert.deepEqual(await extend(), request);
    await assert.rejects(send(), /Request receipt approval/);
    await assert.rejects(extend(request.id, stranger));
    await assert.rejects(extend(request.id), /Access denied/);
    await assert.rejects(extend(crypto.randomUUID(), manager), /request changed/);
    const snapshot = async () =>
      (await tx`SELECT public.shift_snapshot(${p.pharmacy_id},${p.branch_id}) AS state`)[0].state;
    const pending = await snapshot();
    assert.equal(pending.mine, null);
    assert.equal(pending.shifts.find((s) => s.id === shift.id).closing_extension.id, request.id);
    await asActor(manager);
    const team = await snapshot();
    assert.equal(team.shifts.find((s) => s.id === shift.id).closing_extension.approved, false);
    assert.equal((await extend(request.id, manager)).approved, true);
    assert.equal((await extend(request.id, manager)).approved, true);
    await asActor(actor);
    assert.equal(
      (await snapshot()).shifts.find((s) => s.id === shift.id).closing_extension.approved,
      true,
    );
    await assert.rejects(
      tx.savepoint(
        (t) => t`SELECT public.submit_blind_shift_close(${shift.id},0,0,0,0,
      'Premature close',${crypto.randomUUID()})`,
      ),
      /Sync the approved receipts/,
    );
    const original = args._id;
    args._id = crypto.randomUUID();
    await assert.rejects(send(), /Request receipt approval/);
    args._id = original;
    await assert.rejects(send(crypto.randomUUID()), /original shift is no longer active/);
    await tx`SET LOCAL afyadawa.rpc_definer='on'`;
    assert.equal(await stock(), before);
    const saved = await send();
    assert.ok(saved.data.id);
    assert.equal(saved.data.kind, "sale");
    assert.equal(Date.parse(saved.data.captured_at), Date.parse(args._captured_at));
    const closeId = crypto.randomUUID();
    const close =
      () => tx`SELECT public.submit_blind_shift_close(${shift.id},${p.selling_price},0,0,0,
      'Rollback receipt sync test',${closeId})`;
    await close();
    await close();
    const [current] = await tx`SELECT public.my_open_shift() AS active`;
    assert.equal(current.active, null);
    const replay = await send();
    assert.deepEqual(replay.data, saved.data);
    await tx`SET LOCAL afyadawa.rpc_definer='on'`;
    assert.equal(await stock(), before - 1);
    const [timing] = await tx`SELECT extended_minutes,ended_at::text AS at
      FROM public.employee_shifts WHERE id=${shift.id}`;
    assert.equal(timing.extended_minutes, 30);
    assert.equal(timing.at, cutoff);
    const events = await tx`SELECT action FROM public.shift_events WHERE shift_id=${shift.id}
      AND action LIKE 'close_extension_%' ORDER BY created_at`;
    assert.deepEqual(
      events.map((e) => e.action),
      ["close_extension_requested", "close_extension_authorized", "close_extension_used"],
    );
    const [row] =
      await tx`SELECT count(*) AS n FROM public.sales s JOIN public.sale_payments sp ON sp.sale_id=s.id
      WHERE s.id=${saved.data.id} AND s.shift_id=${shift.id} AND s.cashier_id=${actor.id}
        AND s.branch_id=${p.branch_id} AND s.pharmacy_id=${p.pharmacy_id} AND sp.amount=${p.selling_price}`;
    assert.equal(Number(row.n), 1);
    throw rollback;
  });
} catch (error) {
  if (error !== rollback) {
    console.error(
      error.code,
      error.message,
      error.where?.slice(0, 350),
      error.stack?.split("\n")[1],
    );
    process.exitCode = 1;
  } else
    console.log(
      "Shift rejection, account isolation, rollback, retry after close, payment and stock verified. Fixtures rolled back.",
    );
} finally {
  await db.end({ timeout: 2 });
}
