import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
export async function assertDeliveryTracking({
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
}) {
  await tx`select set_config('request.jwt.claim.sub',${s.owner},true),set_config('afyadawa.rpc_definer','on',true)`;
  const accessRole = randomUUID();
  await tx`insert into pharmacy_access_roles(id,pharmacy_id,name,code,legacy_role,permissions) values(${accessRole},${s.supplier},'Rollback delivery rider',${"rollback-" + accessRole},'delivery_rider',ARRAY['deliveries.view','deliveries.manage'])`;
  await tx`insert into pharmacy_memberships(pharmacy_id,user_id,role,access_role_id,branch_ids,is_active,employment_status) values(${s.supplier},${rider.id},'delivery_rider',${accessRole},ARRAY[${s.warehouse}::uuid],true,'active')`;
  const { job } = await makeOrder(1, rider.id),
    baseline = await totals();
  const stage = async (who) =>
    call(rider, "advance_delivery_tracking_stage", {
      _job: job,
      _stage: who,
      _recipient: "",
      _signature: "",
    });
  await denied(
    () =>
      call(restricted, "advance_delivery_tracking_stage", {
        _job: job,
        _stage: "ready_for_pickup",
        _recipient: "",
        _signature: "",
      }),
    "Unassigned staff advanced delivery",
  );
  await denied(
    () =>
      call(buyer, "configure_delivery_tracking", {
        _job: job,
        _eta: null,
        _vehicle: "van",
        _registration: "TEST",
        _verified_phone: null,
      }),
    "Buyer changed shipment configuration",
  );
  await tx`select set_config('request.jwt.claim.sub',${s.owner},true),set_config('afyadawa.rpc_definer','on',true)`;
  await tx`select configure_delivery_tracking(${job}::uuid,now()+interval '1 hour','van','ROLLBACK TEST','+255700000001')`;
  let invalidLocation=false;
  try{await tx.savepoint(async q=>{await q`select configure_delivery_tracking_locations(${job}::uuid,NULL,'truck','INVALID',NULL,91,39.1,-5.2,39.2)`;});}catch{invalidLocation=true;}
  assert.ok(invalidLocation,'Invalid GPS coordinate accepted');
  assert.equal((await tx`select vehicle_kind from delivery_jobs where id=${job}`)[0].vehicle_kind,'van','Failed location save partially changed vehicle');
  await denied(()=>call(buyer,'configure_delivery_tracking_locations',{_job:job,_eta:null,_vehicle:'van',_registration:'TEST',_verified_phone:null,_pickup_lat:-5.1,_pickup_lng:39.1,_dropoff_lat:-5.2,_dropoff_lng:39.2}),'Customer changed delivery locations');
  await tx`select set_config('request.jwt.claim.sub',${s.owner},true),set_config('afyadawa.rpc_definer','on',true)`;
  await tx`select configure_delivery_tracking_locations(${job}::uuid,now()+interval '1 hour','van','ROLLBACK TEST',NULL,-5.1,39.1,-5.2,39.2)`;
  let privateData = await call(buyer, "delivery_tracking_details", { _job: job });
  assert.equal(privateData.rider.phone, "+255700000001");
  assert.equal(privateData.rider.verification, "Business owner verified");
  await tx`select set_config('request.jwt.claim.sub',${s.owner},true),set_config('afyadawa.rpc_definer','on',true)`;
  await tx`update pharmacy_memberships set is_active=false where user_id=${rider.id} and pharmacy_id=${s.supplier}`;
  assert.equal(
    (await call(buyer, "delivery_tracking_details", { _job: job })).rider,
    null,
    "Suspended rider contact exposed",
  );
  await tx`select set_config('request.jwt.claim.sub',${s.owner},true),set_config('afyadawa.rpc_definer','on',true)`;
  await tx`update pharmacy_memberships set is_active=true where user_id=${rider.id} and pharmacy_id=${s.supplier}`;
  const msg = {
    _job: job,
    _kind: "message",
    _body: "Rollback message",
    _rating: null,
    _request: randomUUID(),
  };
  const message = await call(buyer, "record_delivery_interaction", msg);
  assert.equal(await call(buyer, "record_delivery_interaction", msg), message);
  assert.equal(
    (await call(rider, "delivery_tracking_details", { _job: job })).interactions.filter(
      (i) => i.kind === "message",
    ).length,
    1,
  );
  await denied(
    () =>
      call(buyer, "record_delivery_interaction", {
        ...msg,
        _kind: "rating",
        _rating: 5,
        _request: randomUUID(),
      }),
    "Premature rating accepted",
  );
  await stage("ready_for_pickup");
  await stage("ready_for_pickup");
  await denied(() => stage("picked_up"), "Collection allowed without arrival");
  await call(rider, "arrive_delivery_pickup", { _job: job, _lat: -5.1, _lng: 39.1 });
  await stage("picked_up");
  await stage("in_transit");
  await call(rider, "ping_delivery_location", { _job: job, _lat: -5.12, _lng: 39.12 });
  const pub = async () =>
    tx.savepoint(async (q) => {
      await q`select set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claim.role','anon',true),set_config('afyadawa.rpc_definer','off',true)`;
      return (await q`select get_public_delivery_tracking(${job}::uuid) data`)[0].data;
    });
  let publicData = await pub();
  assert.equal(publicData.pickup_lat,-5.1);assert.equal(publicData.dropoff_lng,39.2);
  assert.equal(publicData.carrier_status, "in_transit");
  assert.ok(publicData.route_points.length > 0);
  assert.equal(Object.hasOwn(publicData, "rider"), false);
  assert.equal(Object.hasOwn(publicData, "interactions"), false);
  await stage("local_facility");
  await stage("arrived");
  const signature =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9X8AAAAASUVORK5CYII=";
  const delivery = {
    _job: job,
    _stage: "delivered",
    _recipient: "Rollback receiver",
    _signature: signature,
  };
  await call(rider, "advance_delivery_tracking_stage", delivery);
  await call(rider, "advance_delivery_tracking_stage", delivery);
  publicData = await pub();
  assert.equal(publicData.carrier_status, "delivered");
  assert.ok(publicData.delivered_at);
  assert.equal(publicData.rider_lat, null);
  assert.ok(
    [
      "pending",
      "ready_for_pickup",
      "picked_up",
      "in_transit",
      "local_facility",
      "arrived",
      "delivered",
    ].every((k) => publicData.stages[k]),
    "Missing recorded stage timestamps",
  );
  privateData = await call(buyer, "delivery_tracking_details", { _job: job });
  assert.equal(privateData.rider, null);
  assert.equal(privateData.can_message, false);
  assert.equal(privateData.can_rate, true);
  const rate = {
    _job: job,
    _kind: "rating",
    _body: "Rollback feedback",
    _rating: 5,
    _request: randomUUID(),
  };
  const rid = await call(buyer, "record_delivery_interaction", rate);
  assert.equal(await call(buyer, "record_delivery_interaction", rate), rid);
  assert.equal(
    await call(buyer, "record_delivery_interaction", {
      ...rate,
      _rating: 4,
      _request: randomUUID(),
    }),
    rid,
  );
  await call(buyer, "record_delivery_interaction", {
    ...msg,
    _kind: "help",
    _body: "Rollback help request",
    _request: randomUUID(),
  });
  const refreshed = await call(buyer, "delivery_tracking_details", { _job: job });
  assert.equal(refreshed.interactions.filter((i) => i.kind === "rating").length, 1);
  assert.equal(refreshed.interactions.find((i) => i.kind === "rating").rating, 4);
  assert.equal(refreshed.interactions.filter((i) => i.kind === "help").length, 1);
  await denied(
    () => call(buyer, "record_delivery_interaction", { ...msg, _request: randomUUID() }),
    "Closed delivery accepted rider message",
  );
  await denied(
    () => call(rider, "record_delivery_interaction", { ...rate, _request: randomUUID() }),
    "Rider rated their delivery",
  );
  let failed = false;
  try {
    await tx.savepoint(async (q) => {
      await q`select set_config('request.jwt.claim.sub',${randomUUID()},true),set_config('afyadawa.rpc_definer','off',true)`;
      await q`select delivery_tracking_details(${job}::uuid)`;
    });
  } catch {
    failed = true;
  }
  assert.ok(failed, "Unrelated identity viewed contact");
  assert.deepEqual(await totals(), baseline, "Tracking/communications changed stock or money");
  console.log(
    "PASS seven rider stages, proof, owner-verified contact, suspension privacy, live GPS evidence, customer messages/help/ratings persist without duplicates; no stock/refund changes",
  );
}
