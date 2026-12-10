import postgres from "postgres";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import { assertDeliveryTracking } from "./delivery-tracking-assertions.mjs";
registerHooks({
  resolve(s, c, next) {
    try {
      return next(s, c);
    } catch (e) {
      if (e.code === "ERR_MODULE_NOT_FOUND" && s.startsWith(".") && !s.endsWith(".ts"))
        return next(s + ".ts", c);
      throw e;
    }
  },
});
const { nativeAccounts } = await import("../src/lib/native-accounts.server.ts");
const { createPrimarySessions } = await import("../src/lib/primary-session.server.ts");
const { executeCloudQuery } = await import("../src/lib/cloudhike-query.server.ts");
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
  connection: { statement_timeout: 60000 },
  onnotice() {},
});
const rollback = Error("Verified delivery staff rollback"),
  identities = [],
  fixtures = [];
try {
  try {
    await db.begin(async (tx) => {
      assert.equal(
        (
          await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`
        )[0]?.runtime_environment,
        "development",
      );
      const nested = new Proxy(tx, {
        get(t, k) {
          return k === "begin" ? (fn) => tx.savepoint(fn) : Reflect.get(t, k);
        },
      });
      const config = {
        db: nested,
        project: process.env.CLOUDHIKE_SOURCE_PROJECT_ID,
        identityKey: process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,
        lookupKey: process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY,
      };
      const messages = [],
        accounts = nativeAccounts({
          ...config,
          origin: "http://127.0.0.1:5173",
          send: async (...a) => messages.push(a),
        }),
        sessions = createPrimarySessions({ ...config, isActive: async () => true });
      const actors = [];
      for (const name of [
        "Delivery finance delegate",
        "Restricted supplier staff",
        "Pharmacy receiving staff",
        "Assigned delivery rider",
      ]) {
        const email = `delivery-flow-${randomUUID()}@example.invalid`,
          password = randomBytes(24).toString("base64url");
        await accounts.signUp({ email, password, fullName: `Rollback ${name}` });
        await accounts.redeem(messages.at(-1)[2].split("#native_verify=")[1]);
        const login = await sessions.password(email, password, "rollback-delivery-flow");
        const actor = await sessions.authenticate(login.token, login.csrf);
        actors.push(actor);
        identities.push(actor.id);
      }
      const [staff, restricted, buyer, rider] = actors;
      const query = async (actor, input) =>
        executeCloudQuery(nested, actor, { ...input, requestId: randomUUID() });
      const call = async (actor, name, args) => {
        const r = await query(actor, { kind: "rpc", name, args });
        assert.equal(r.error, null, JSON.stringify(r.error));
        return r.data;
      };
      const denied = async (fn, label) => {
        let error;
        try {
          await fn();
        } catch (e) {
          error = e;
        }
        assert.ok(error, label);
      };
      for (const a of actors) assert.equal(await call(a, "is_platform_admin", {}), false);
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      const [s] =
        await tx`select p.id supplier,p.owner_id owner,b.id warehouse from pharmacies p join branches b on b.pharmacy_id=p.id and b.is_active where p.id='7df2d4e7-df3d-48ad-8a7c-381315edc574' order by b.is_main desc limit 1`;
      const [b] =
        await tx`select p.id buyer,p.owner_id owner,br.id receiving from pharmacies p join branches br on br.pharmacy_id=p.id and br.is_active where p.id='e4d9a6e3-ce6d-41e4-8ec4-acdd95e33200' order by br.is_main desc limit 1`;
      assert.ok(s && b, "Paman supplier and pharmacy required");
      for (const [a, pid, branch, permissions] of [
        [
          staff,
          s.supplier,
          s.warehouse,
          [
            "deliveries.view",
            "deliveries.manage",
            "dispatch.manage",
            "documents.label",
            "documents.delivery_note",
            "procurement.view",
            "prices.selling",
            "sales.create",
            "sales.payments",
            "finance.reconcile",
            "reports.finance",
            "shifts.finance",
            "inventory.receive",
          ],
        ],
        [restricted, s.supplier, s.warehouse, ["deliveries.view"]],
        [
          buyer,
          b.buyer,
          b.receiving,
          [
            "procurement.view",
            "procurement.manage",
            "procurement.receive",
            "prices.buying",
            "prices.selling",
            "inventory.receive",
            "products.view",
            "products.create",
            "products.edit",
            "deliveries.view",
          ],
        ],
      ]) {
        const role = randomUUID();
        await tx`select set_config('request.jwt.claim.sub',${pid === s.supplier ? s.owner : b.owner},true)`;
        await tx`insert into pharmacy_access_roles(id,pharmacy_id,name,code,legacy_role,permissions) values(${role},${pid},'Rollback delivery test',${"rollback-" + role},'manager',${permissions})`;
        await tx`insert into pharmacy_memberships(pharmacy_id,user_id,role,access_role_id,branch_ids,organization_access,is_active) values(${pid},${a.id},'manager',${role},${a.id === staff.id ? [] : [branch]}::uuid[],true,true)`;
      }
      assert.equal(
        (
          await tx`select count(*)::int n from user_roles where user_id=any(${identities}::uuid[]) and role in ('super_admin','supplier','pharmacy_owner')`
        )[0].n,
        0,
        "Fresh staff must not acquire global owner/admin roles",
      );
      const product = randomUUID(),
        batch = randomUUID(),
        name = "Rollback delivery " + product;
      await tx`select set_config('request.jwt.claim.sub',${s.owner},true)`;
      await tx`insert into products(id,pharmacy_id,name,sku,selling_price,cost_price,unit_of_measurement) values(${product},${s.supplier},${name},${"ROLLDEL-" + product},100,50,'box')`;
      await tx`insert into inventory_batches(id,pharmacy_id,branch_id,product_id,batch_number,expiry_date,quantity,cost_per_unit) values(${batch},${s.supplier},${s.warehouse},${product},${"ROLLDEL-" + batch},current_date+365,20,50)`;
      const totals = async () => {
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        const rows =
          await tx`select ib.pharmacy_id,sum(ib.quantity)::int quantity from inventory_batches ib join products p on p.id=ib.product_id where p.name=${name} group by ib.pharmacy_id order by ib.pharmacy_id`;
        const [money] =
          await tx`select count(*)::int rows,coalesce(sum(rf.amount),0)::text amount from afyadawa_private.sales_return_refunds rf join afyadawa_private.sales_returns r on r.id=rf.return_id where r.product_id=${product}`;
        return { stock: rows, money };
      };
      const tracked = async (job, carrier) => {
        // Exactly the anonymous tracking endpoint's database context; no session or private projection.
        const pub = await tx.savepoint(async (q) => {
          await q`select set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claim.role','anon',true),set_config('afyadawa.rpc_definer','off',true)`;
          return (await q`select get_public_delivery_tracking(${job}::uuid) data`)[0].data;
        });
        assert.equal(pub.carrier_status, carrier);
        for (const key of [
          "recipient_name",
          "recipient_phone",
          "carrier_phone",
          "carrier_name",
          "signed_name",
          "signature",
          "exception_reason",
        ])
          assert.equal(Object.hasOwn(pub, key), false, "Private tracking field: " + key);
        const rows = await query(buyer, {
          kind: "table",
          table: "delivery_jobs",
          operation: "SELECT",
          select: "id,status,carrier_status,tracking_number",
          filters: [{ column: "id", op: "eq", value: job }],
        });
        assert.equal(rows.error, null, JSON.stringify(rows.error));
        assert.equal(
          rows.data[0]?.carrier_status,
          carrier,
          "Pharmacy shipment view must show current status",
        );
        return pub;
      };
      const makeOrder = async (quantity, assignedRider = null) => {
        const order = await call(buyer, "request_wholesale_quote", {
          _buyer: b.buyer,
          _supplier: s.supplier,
          _branch: b.receiving,
          _items: [{ product_id: product, quantity }],
          _note: "Rollback normal-staff delivery",
        });
        fixtures.push(order);
        await call(buyer, "set_wholesale_order_delivery", {
          _order: order,
          _contact_name: "Rollback recipient",
          _contact_phone: "0000000000",
          _address: "Rollback delivery destination",
          _note: "Test only",
        });
        await tx`select set_config('request.jwt.claim.sub',${s.owner},true),set_config('afyadawa.rpc_definer','on',true)`;
        await tx`select send_wholesale_quote(${order}::uuid,(select jsonb_agg(jsonb_build_object('item_id',id,'unit_price',100)) from wholesale_order_items where order_id=${order}::uuid),'Rollback quotation',false)`;
        await call(buyer, "respond_wholesale_quote", {
          _order: order,
          _accept: true,
          _method: "bank",
          _reference: "ROLLBACK-PAYMENT",
          _receipt_path: null,
        });
        await tx`select set_config('request.jwt.claim.sub',${s.owner},true),set_config('afyadawa.rpc_definer','on',true)`;
        await tx`select review_wholesale_order(${order}::uuid,'accept','Rollback allocated once'),confirm_wholesale_packing(${order}::uuid)`;
        if (assignedRider) {
          const args = {
            _order: order,
            _pickup_branch: s.warehouse,
            _rider: assignedRider,
            _note: "Rollback staff dispatch",
            _packages: 1,
            _instructions: "Test only",
          };
          const job = await call(staff, "dispatch_supplier_shipment", args);
          assert.equal(await call(staff, "dispatch_supplier_shipment", args), job);
          return { order, job };
        }
        const args = {
          _order: order,
          _pickup_branch: s.warehouse,
          _kind: "transport_company",
          _name: "Rollback carrier",
          _phone: "0000000000",
          _note: "Rollback dispatch",
          _packages: 1,
          _instructions: "Test only",
        };
        await denied(
          () => call(restricted, "dispatch_external_supplier_shipment", args),
          "Restricted staff dispatched shipment",
        );
        const job = await call(staff, "dispatch_external_supplier_shipment", args);
        assert.equal(await call(staff, "dispatch_external_supplier_shipment", args), job);
        return { order, job };
      };
      assert.equal(
        await call(staff, "can_reconcile_shift", { _pharmacy: s.supplier, _branch: s.warehouse }),
        true,
        "Refund test role needs explicit finance reconciliation rights",
      );
      if (process.env.DELIVERY_TRACKING_ONLY === "1") {
        await assertDeliveryTracking({
          tx,
          staff,
          restricted,
          buyer,
          rider,
          s,
          call,
          denied,
          makeOrder,
          totals,
        });
        throw rollback;
      }
      const report = async (job, status) => {
        const before = await totals(),
          auditBefore = (
            await tx`select count(*)::int n from audit_logs where entity_id=${job} and action='external_transport_update' and details->>'carrier_status'=${status}`
          )[0].n,
          args = {
            _job: job,
            _status: status,
            _note: "Rollback report " + status,
            _recipient: status === "delivered" ? "Rollback recipient" : "",
            _proof: status === "delivered" ? "ROLLBACK-PROOF" : "",
          };
        if (status === "ready_for_pickup")
          await denied(
            () => call(restricted, "update_external_shipment", args),
            "Restricted supplier staff updated delivery",
          );
        await call(staff, "update_external_shipment", args);
        await call(staff, "update_external_shipment", args);
        assert.deepEqual(await totals(), before, "Tracking update/retry changed stock or refunds");
        await tracked(job, status);
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        assert.equal(
          (
            await tx`select count(*)::int n from audit_logs where entity_id=${job} and action='external_transport_update' and details->>'carrier_status'=${status}`
          )[0].n,
          auditBefore + 1,
          "Repeated identical status duplicated audit",
        );
        console.log("PASS normal-staff tracking report and retry: " + status);
      };
      const first = await makeOrder(3);
      for (const status of [
        "ready_for_pickup",
        "picked_up",
        "in_transit",
        "local_facility",
        "arrived",
        "delivery_attempted",
        "delayed",
        "arrived",
        "delivered",
      ])
        await report(first.job, status);
      console.log(
        "PASS normal supplier staff: dispatch, pickup, transit, facility, failed attempt, delay, retry and delivered; restricted staff denied; pharmacy and anonymous tracking match every report; repeated reports preserve stock/refunds",
      );
      const items =
          await tx`select id from wholesale_order_items where order_id=${first.order}::uuid`,
        review = items.map((i) => ({ item_id: i.id, condition: "good", selling_price: 150 }));
      await call(buyer, "receive_order_products", {
        _order: first.order,
        _review: review,
        _note: "Rollback physical receiving",
      });
      const received = await totals();
      await call(buyer, "receive_order_products", {
        _order: first.order,
        _review: review,
        _note: "Rollback physical receiving",
      });
      assert.deepEqual(await totals(), received, "Pharmacy receipt duplicated stock");
      assert.equal(received.stock.find((r) => r.pharmacy_id === b.buyer).quantity, 3);
      const request = randomUUID(),
        args = {
          _business: b.buyer,
          _channel: "wholesale",
          _source: first.order,
          _item: items[0].id,
          _batch: batch,
          _quantity: 1,
          _reason: "Rollback customer goods return",
          _request: request,
        };
      const rid = await call(buyer, "request_sales_return", args);
      assert.equal(await call(buyer, "request_sales_return", args), rid);
      for (const action of ["approve"]) {
        const a = {
          _business: s.supplier,
          _return: rid,
          _action: action,
          _note: "Rollback approval",
        };
        await call(staff, "update_sales_return", a);
        await call(staff, "update_sales_return", a);
      }
      await call(buyer, "update_sales_return", {
        _business: b.buyer,
        _return: rid,
        _action: "ship",
        _note: "Rollback shipped return",
      });
      const receive = {
        _business: s.supplier,
        _return: rid,
        _action: "receive",
        _note: "Rollback sealed return physically received",
      };
      await call(staff, "update_sales_return", receive);
      const returned = await totals();
      await call(staff, "update_sales_return", receive);
      assert.deepEqual(await totals(), returned, "Supplier return receipt duplicated stock");
      const refund = {
        _business: s.supplier,
        _return: rid,
        _amount: 100,
        _method: "bank",
        _reference: "ROLLBACK-REFUND",
        _request: randomUUID(),
      };
      await denied(
        () => call(restricted, "record_sales_return_refund", refund),
        "Restricted staff recorded refund",
      );
      const payment = await call(staff, "record_sales_return_refund", refund);
      assert.equal(await call(staff, "record_sales_return_refund", refund), payment);
      await denied(
        () => call(staff, "record_sales_return_refund", { ...refund, _request: randomUUID() }),
        "Refund exceeded the remaining amount due",
      );
      const money = await totals();
      assert.equal(money.money.rows, 1);
      assert.equal(Number(money.money.amount), 100);
      assert.equal(
        (
          await tx`select count(*)::int n from stock_movements where reference_id=${rid}::uuid and movement_type='return_in'`
        )[0].n,
        1,
      );
      const workspace = await call(buyer, "sales_return_workspace", {
        _business: b.buyer,
        _branch: b.receiving,
        _starts_at: "1900-01-01T00:00:00Z",
        _ends_at: "2100-01-01T00:00:00Z",
      });
      assert.ok(
        workspace.returns.some((r) => r.id === rid && r.status === "received"),
        "Pharmacy missed received return",
      );
      console.log(
        "PASS pharmacy receiving and physical customer return: receipt retries add stock once, one quarantined return-in, one 100 TZS refund; changed/repeated requests cannot over-refund; pharmacy return view updated",
      );
      const rts = await makeOrder(2),
        rtsBaseline = await totals();
      for (const status of [
        "ready_for_pickup",
        "picked_up",
        "in_transit",
        "arrived",
        "delivery_attempted",
        "failed",
        "returning",
        "returned",
      ])
        await report(rts.job, status);
      assert.deepEqual(
        await totals(),
        rtsBaseline,
        "Return-to-sender status automatically restocked or refunded goods",
      );
      await denied(
        () =>
          call(staff, "update_external_shipment", {
            _job: rts.job,
            _status: "delivered",
            _note: "Forbidden reopen",
            _recipient: "Test",
            _proof: "Test",
          }),
        "Returned shipment reopened",
      );
      const rtsItem = (
        await tx`select id from wholesale_order_items where order_id=${rts.order}::uuid`
      )[0].id;
      await denied(
        () =>
          call(buyer, "receive_order_products", {
            _order: rts.order,
            _review: [{ item_id: rtsItem, condition: "good", selling_price: 150 }],
            _note: "Forbidden receipt",
          }),
        "Pharmacy received an undelivered RTS order",
      );
      assert.deepEqual(await totals(), rtsBaseline);
      assert.equal(
        (
          await tx`select count(*)::int n from delivery_jobs where wholesale_order_id=any(${fixtures}::uuid[])`
        )[0].n,
        2,
      );
      assert.equal(
        (
          await tx`select count(*)::int n from user_roles where user_id=any(${identities}::uuid[]) and role='super_admin'`
        )[0].n,
        0,
      );
      console.log(
        "PASS final failure → returning → returned to sender: no automatic stock credit or refund, terminal state locked, pharmacy cannot receive undelivered goods, exactly one shipment per order",
      );
      await assertDeliveryTracking({
        tx,
        staff,
        restricted,
        buyer,
        rider,
        s,
        call,
        denied,
        makeOrder,
        totals,
      });
      throw rollback;
    });
  } catch (e) {
    if (e !== rollback) throw e;
  }
  await db.begin(async (tx) => {
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    assert.equal(
      (await tx`select count(*)::int n from profiles where id=any(${identities}::uuid[])`)[0].n,
      0,
    );
    assert.equal(
      (await tx`select count(*)::int n from wholesale_orders where id=any(${fixtures}::uuid[])`)[0]
        .n,
      0,
    );
    assert.equal(
      (
        await tx`select count(*)::int n from afyadawa_private.delivery_interactions where author_id=any(${identities}::uuid[])`
      )[0].n,
      0,
    );
    assert.equal(
      (await tx`select count(*)::int n from audit_logs where user_id=any(${identities}::uuid[])`)[0]
        .n,
      0,
    );
  });
  console.log(
    "PASS cleanup verified: all temporary accounts, sessions, roles, orders, stock, refunds and audit data rolled back; no emails or external payments sent",
  );
} catch (e) {
  console.error({ code: e.code, message: e.message, where: e.where });
  process.exitCode = 1;
} finally {
  await db.end({ timeout: 2 });
}
