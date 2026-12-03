-- Source checks are one rolled-back transaction. Existing records stay unchanged.
BEGIN;
SELECT set_config('request.jwt.claims','{"role":"service_role"}',true);
UPDATE afyadawa_private.continuity_control SET enabled=true;
SELECT jsonb_array_length(public.continuity_prepare()->'reservations') AS temporary_reservations;
DO $$ DECLARE snapshot jsonb; known uuid[]; changed uuid; original_price numeric; BEGIN
 SELECT array_agg(id) INTO known FROM afyadawa_private.continuity_reservations WHERE quantity>0;
 snapshot:=public.continuity_prepare_delta(known);
 IF (snapshot->>'rotate')::boolean OR jsonb_array_length(snapshot->'reservations')<>0 THEN RAISE EXCEPTION 'An unchanged pool was sent again'; END IF;
 changed:=known[1];SELECT unit_price INTO original_price FROM afyadawa_private.continuity_reservations WHERE id=changed;
 UPDATE afyadawa_private.continuity_reservations SET unit_price=unit_price+1 WHERE id=changed;
 snapshot:=public.continuity_prepare_delta(known);
 IF NOT (snapshot->>'rotate')::boolean OR jsonb_array_length(snapshot->'release')=0 OR jsonb_array_length(snapshot->'release')>=cardinality(known) THEN RAISE EXCEPTION 'Selective replacement did not isolate the changed allocation'; END IF;
 UPDATE afyadawa_private.continuity_reservations SET unit_price=original_price WHERE id=changed;
END $$;
DO $$
DECLARE r afyadawa_private.continuity_reservations; c afyadawa_private.continuity_certificates;
 op uuid:=overlay(gen_random_uuid()::text PLACING '8' FROM 15 FOR 1)::uuid;
 release_id uuid:=gen_random_uuid(); primary_op uuid:=gen_random_uuid(); denied_op uuid:=gen_random_uuid(); old_ban timestamptz;
 captured timestamptz:=clock_timestamp(); body jsonb; allocation jsonb; before_stock int; before_reserved int; a jsonb; b jsonb;
BEGIN
 SELECT x.* INTO r FROM afyadawa_private.continuity_reservations x WHERE x.quantity>0 AND EXISTS(
 SELECT 1 FROM afyadawa_private.continuity_certificates y WHERE y.branch_id=x.branch_id AND NOT y.closed AND y.valid_until>clock_timestamp()) ORDER BY x.id LIMIT 1;
 IF r.id IS NULL THEN RAISE EXCEPTION 'No prepared reservation is available to verify'; END IF;
 SELECT * INTO c FROM afyadawa_private.continuity_certificates WHERE branch_id=r.branch_id AND NOT closed AND valid_until>clock_timestamp() ORDER BY shift_id NULLS FIRST LIMIT 1;
 SELECT quantity INTO before_stock FROM public.inventory_batches WHERE id=r.batch_id;
 before_reserved:=r.quantity;
 body:=jsonb_build_object('items',jsonb_build_array(jsonb_build_object('product_id',upper(r.product_id::text),'quantity',1,'unit_price',r.unit_price,'name',r.product_name)),'method','cash','discount',0,'reference','');
 allocation:=jsonb_build_array(jsonb_build_object('reservation_id',r.id,'product_id',r.product_id,'quantity',1));
 IF r.quantity>0 THEN
  BEGIN UPDATE public.inventory_batches SET quantity=0 WHERE id=r.batch_id; RAISE EXCEPTION 'Reserved stock guard did not run';
  EXCEPTION WHEN SQLSTATE 'PST02' THEN NULL; END;
 END IF;
 a:=public.continuity_settle(c.user_id,op,r.pharmacy_id,r.branch_id,body,captured,c.id,allocation);
 b:=public.continuity_settle(c.user_id,op,r.pharmacy_id,r.branch_id,body,captured,c.id,allocation);
 IF a IS DISTINCT FROM b THEN RAISE EXCEPTION 'Repeated settlement changed receipt'; END IF;
 IF (SELECT quantity FROM public.inventory_batches WHERE id=r.batch_id)<>before_stock-1
 OR (SELECT quantity FROM afyadawa_private.continuity_reservations WHERE id=r.id)<>before_reserved-1
 OR (SELECT count(*) FROM public.sales WHERE id=op)<>1
 OR (SELECT count(*) FROM public.sale_payments WHERE sale_id=op)<>1
 OR (SELECT count(*) FROM public.stock_movements WHERE reference_id=op)<>1 THEN RAISE EXCEPTION 'Duplicate stock, sale or payment'; END IF;
 BEGIN PERFORM public.continuity_settle(c.user_id,op,r.pharmacy_id,r.branch_id,body||'{"discount":1}',captured,c.id,allocation);
  RAISE EXCEPTION 'Changed retry was accepted'; EXCEPTION WHEN raise_exception THEN
   IF SQLERRM='Changed retry was accepted' THEN RAISE; END IF;
 END;
 PERFORM public.continuity_release(release_id,jsonb_build_array(jsonb_build_object('id',r.id,'quantity',before_reserved-1)),ARRAY[c.id]);
 PERFORM public.continuity_release(release_id,jsonb_build_array(jsonb_build_object('id',r.id,'quantity',before_reserved-1)),ARRAY[c.id]);
 IF coalesce((SELECT quantity FROM afyadawa_private.continuity_reservations WHERE id=r.id),0)<>0 OR
 (SELECT quantity FROM public.inventory_batches WHERE id=r.batch_id)<>before_stock-1 THEN RAISE EXCEPTION 'Release changed physical stock'; END IF;
 a:=public.continuity_source_sale(c.user_id,primary_op,r.pharmacy_id,r.branch_id,body,captured);
 IF a->>'status'='rejected' OR a->>'id' IS NULL THEN RAISE EXCEPTION 'Primary fixture sale could not be verified'; END IF;
 SELECT banned_until INTO old_ban FROM auth.users WHERE id=c.user_id;
 UPDATE auth.users SET banned_until=clock_timestamp()+interval '1 hour' WHERE id=c.user_id;
 b:=public.continuity_source_sale(c.user_id,primary_op,r.pharmacy_id,r.branch_id,body,captured);
 IF a IS DISTINCT FROM b THEN RAISE EXCEPTION 'Accepted receipt was lost after account revocation'; END IF;
 b:=public.continuity_source_sale(c.user_id,denied_op,r.pharmacy_id,r.branch_id,body,captured);
 IF b->>'status' IS DISTINCT FROM 'rejected' THEN RAISE EXCEPTION 'Banned account was allowed to sell'; END IF;
 UPDATE auth.users SET banned_until=old_ban WHERE id=c.user_id;
 IF public.continuity_source_sale(c.user_id,denied_op,r.pharmacy_id,r.branch_id,body,captured) IS DISTINCT FROM b THEN RAISE EXCEPTION 'Terminal rejection was charged after account restoration'; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',c.user_id,'role','authenticated')::text,true);
 IF public.sync_offline_operation_v2(denied_op,r.pharmacy_id,r.branch_id,'sale',body,captured) IS DISTINCT FROM b THEN RAISE EXCEPTION 'A legacy retry bypassed the terminal rejection'; END IF;
END $$;
SELECT set_config('request.jwt.claims','{"role":"service_role"}',true);
DO $$
DECLARE r afyadawa_private.continuity_reservations; actor uuid; cert uuid:=gen_random_uuid();
 op uuid:=overlay(gen_random_uuid()::text PLACING '8' FROM 15 FOR 1)::uuid; body jsonb; receipt jsonb;
BEGIN
 SELECT * INTO r FROM afyadawa_private.continuity_reservations WHERE quantity>0 ORDER BY id LIMIT 1;
 SELECT p.id INTO actor FROM public.profiles p JOIN auth.users u ON u.id=p.id
 WHERE NOT EXISTS(SELECT 1 FROM public.user_roles ur WHERE ur.user_id=p.id AND ur.role::text IN('super_admin','admin'))
 AND NOT EXISTS(SELECT 1 FROM public.pharmacies ph WHERE ph.id=r.pharmacy_id AND ph.owner_id=p.id) AND NOT EXISTS(
 SELECT 1 FROM public.pharmacy_memberships m WHERE m.user_id=p.id AND m.pharmacy_id=r.pharmacy_id) LIMIT 1;
 IF actor IS NULL THEN RAISE EXCEPTION 'No separate existing identity for historical-authority verification'; END IF;
 INSERT INTO afyadawa_private.continuity_certificates(id,user_id,pharmacy_id,branch_id,shift_id,issued_at,valid_until,can_discount)
 VALUES(cert,actor,r.pharmacy_id,r.branch_id,NULL,clock_timestamp()-interval '1 minute',clock_timestamp()+interval '1 hour',false);
 body:=jsonb_build_object('items',jsonb_build_array(jsonb_build_object('product_id',r.product_id,'quantity',1,'unit_price',r.unit_price,'name',r.product_name)),'method','cash','discount',0,'reference','');
 receipt:=public.continuity_settle(actor,op,r.pharmacy_id,r.branch_id,body,clock_timestamp(),cert,
 jsonb_build_array(jsonb_build_object('reservation_id',r.id,'product_id',r.product_id,'quantity',1)));
 IF (SELECT cashier_id FROM public.sales WHERE id=op) IS DISTINCT FROM actor THEN RAISE EXCEPTION 'Historical cashier was not preserved'; END IF;
 receipt:=public.continuity_source_sale(actor,gen_random_uuid(),r.pharmacy_id,r.branch_id,body,clock_timestamp());
 IF receipt->>'status' IS DISTINCT FROM 'rejected' THEN RAISE EXCEPTION 'Historical authorization leaked into a new source sale'; END IF;
END $$;
ROLLBACK;
