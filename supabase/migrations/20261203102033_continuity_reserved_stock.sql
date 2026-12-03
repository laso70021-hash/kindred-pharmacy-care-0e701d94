-- Reserved stock, never a writable copy of the ordinary asynchronous mirror.
CREATE TABLE afyadawa_private.continuity_control (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), enabled boolean NOT NULL DEFAULT false,
  reserve_percent integer NOT NULL DEFAULT 10 CHECK(reserve_percent BETWEEN 1 AND 25)
);
INSERT INTO afyadawa_private.continuity_control(singleton) VALUES(true);
CREATE TABLE afyadawa_private.continuity_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), batch_id uuid NOT NULL REFERENCES public.inventory_batches(id),
  pharmacy_id uuid NOT NULL, branch_id uuid NOT NULL, product_id uuid NOT NULL,
  quantity integer NOT NULL CHECK(quantity>=0), unit_price numeric NOT NULL CHECK(unit_price>=0),
  unit_cost numeric, product_name text NOT NULL, expiry_date date NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX continuity_reserved_batch ON afyadawa_private.continuity_reservations(batch_id) WHERE quantity>0;
CREATE TABLE afyadawa_private.continuity_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, pharmacy_id uuid NOT NULL,
  branch_id uuid NOT NULL, shift_id uuid REFERENCES public.employee_shifts(id),
  issued_at timestamptz NOT NULL DEFAULT now(), valid_until timestamptz NOT NULL,
  can_discount boolean NOT NULL, closed boolean NOT NULL DEFAULT false
);
CREATE INDEX continuity_active_cert ON afyadawa_private.continuity_certificates(user_id,branch_id) WHERE NOT closed;
CREATE TABLE afyadawa_private.continuity_pauses (
  user_id uuid NOT NULL, branch_id uuid NOT NULL, PRIMARY KEY(user_id,branch_id)
);
CREATE TABLE afyadawa_private.continuity_origins (
  id uuid PRIMARY KEY, certificate_id uuid NOT NULL REFERENCES afyadawa_private.continuity_certificates(id),
  request_hash text NOT NULL, captured_at timestamptz NOT NULL
);
CREATE TABLE afyadawa_private.continuity_releases (id uuid PRIMARY KEY, payload jsonb NOT NULL);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['continuity_control','continuity_reservations','continuity_certificates','continuity_pauses','continuity_origins','continuity_releases'] LOOP
  EXECUTE format('ALTER TABLE afyadawa_private.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON afyadawa_private.%I FROM PUBLIC,anon,authenticated',t);
 END LOOP;
END $$;

CREATE FUNCTION afyadawa_private.require_continuity_service() RETURNS void LANGUAGE plpgsql
SET search_path=pg_catalog AS $$ BEGIN
 IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service role required' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.require_continuity_service() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.continuity_health() RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN PERFORM afyadawa_private.require_continuity_service(); RETURN clock_timestamp(); END $$;

CREATE FUNCTION public.continuity_configure(_enabled boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN PERFORM afyadawa_private.require_continuity_service(); UPDATE afyadawa_private.continuity_control SET enabled=_enabled WHERE singleton; END $$;

CREATE FUNCTION public.continuity_reserved_by_batch(_pharmacy uuid,_branch uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$ BEGIN
 PERFORM public.require_business_permission(_pharmacy,_branch,'sales.create',true);
 RETURN coalesce((SELECT jsonb_object_agg(batch_id,qty) FROM
   (SELECT batch_id,sum(quantity) qty FROM afyadawa_private.continuity_reservations WHERE pharmacy_id=_pharmacy AND branch_id=_branch AND quantity>0 GROUP BY batch_id) r),'{}');
END $$;
REVOKE ALL ON FUNCTION public.continuity_reserved_by_batch(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.continuity_reserved_by_batch(uuid,uuid) TO authenticated;

CREATE FUNCTION afyadawa_private.continuity_batch_available(_batch uuid,_physical integer) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT greatest(0,_physical-coalesce((SELECT sum(quantity)::int FROM afyadawa_private.continuity_reservations WHERE batch_id=_batch),0))
$$;
REVOKE ALL ON FUNCTION afyadawa_private.continuity_batch_available(uuid,integer) FROM PUBLIC,anon,authenticated;

-- Preserve the deployed allocation routine and change only reserved availability.
DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('public.transfer_available_qty(uuid,uuid,uuid)'::regprocedure) INTO definition;
 EXECUTE replace(definition,'FUNCTION public.transfer_available_qty(','FUNCTION afyadawa_private.transfer_available_without_continuity(');
 SELECT pg_get_functiondef('public.create_sale(uuid,uuid,jsonb,text,numeric,text)'::regprocedure) INTO definition;
 IF position('_take := least(_need, _b.quantity);' IN definition)=0 THEN RAISE EXCEPTION 'Unexpected sale allocation routine'; END IF;
 EXECUTE replace(definition,'_take := least(_need, _b.quantity);',
 '_take := least(_need, afyadawa_private.continuity_batch_available(_b.id,_b.quantity)); IF _take<=0 THEN CONTINUE; END IF;');
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.transfer_available_without_continuity(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.transfer_available_qty(_product uuid,_branch uuid,_exclude uuid DEFAULT NULL) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT greatest(0,afyadawa_private.transfer_available_without_continuity(_product,_branch,_exclude)-coalesce(
 (SELECT sum(quantity)::int FROM afyadawa_private.continuity_reservations WHERE product_id=_product AND branch_id=_branch),0))
$$;

CREATE FUNCTION afyadawa_private.guard_continuity_stock() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE reserved integer; BEGIN
 SELECT coalesce(sum(quantity),0)::int INTO reserved FROM afyadawa_private.continuity_reservations WHERE batch_id=OLD.id;
 IF reserved>0 AND (TG_OP='DELETE' OR NEW.quantity<reserved OR
   (NEW.pharmacy_id,NEW.branch_id,NEW.product_id,NEW.expiry_date,NEW.cost_per_unit) IS DISTINCT FROM
   (OLD.pharmacy_id,OLD.branch_id,OLD.product_id,OLD.expiry_date,OLD.cost_per_unit)) THEN
  RAISE EXCEPTION 'Stock is reserved for outage sales. Reconcile continuity stock before changing this batch.' USING ERRCODE='PST02';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER continuity_protect_reserved_stock BEFORE UPDATE OR DELETE ON public.inventory_batches
 FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_continuity_stock();

CREATE FUNCTION afyadawa_private.guard_continuity_shift() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$ BEGIN
 IF NEW.ended_at IS NOT NULL AND OLD.ended_at IS NULL AND EXISTS(
 SELECT 1 FROM afyadawa_private.continuity_certificates WHERE shift_id=OLD.id AND NOT closed) THEN
  RAISE EXCEPTION 'Reconcile outage sales before closing this shift. Use the shift close screen while connected.' USING ERRCODE='PST03';
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER continuity_shift_close_barrier BEFORE UPDATE ON public.employee_shifts FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_continuity_shift();

-- A v8 operation UUID belongs exclusively to the shared routing journal.
DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('public.sync_offline_operation_v2(uuid,uuid,uuid,text,jsonb,timestamptz)'::regprocedure) INTO definition;
 definition:=replace(definition,'BEGIN'||chr(10), 'BEGIN'||chr(10)||
 ' IF substr(_id::text,15,1)=''8'' AND coalesce(current_setting(''afyadawa.continuity_gateway'',true),'''')<>''yes'' THEN RAISE EXCEPTION ''Use the continuity sales gateway'' USING ERRCODE=''42501''; END IF;'||chr(10));
 EXECUTE definition;
 SELECT pg_get_functiondef('public.link_sale_to_shift()'::regprocedure) INTO definition;
 definition:=replace(definition,'BEGIN'||chr(10),'BEGIN'||chr(10)||$inject$
 IF current_setting('afyadawa.continuity_settlement',true)=NEW.id::text THEN
  SELECT c.shift_id INTO NEW.shift_id FROM afyadawa_private.continuity_origins o
  JOIN afyadawa_private.continuity_certificates c ON c.id=o.certificate_id
  WHERE o.id=NEW.id AND c.user_id=NEW.cashier_id AND c.pharmacy_id=NEW.pharmacy_id AND c.branch_id=NEW.branch_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid continuity attribution'; END IF;
  IF NEW.shift_id IS NOT NULL AND EXISTS(SELECT 1 FROM employee_shifts WHERE id=NEW.shift_id AND ended_at IS NOT NULL) THEN RAISE EXCEPTION 'Continuity shift closed before reconciliation'; END IF;
  RETURN NEW;
 END IF;
$inject$);
 EXECUTE definition;
END $$;

CREATE FUNCTION public.continuity_source_sale(_user uuid,_id uuid,_pharmacy uuid,_branch uuid,_payload jsonb,_captured_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE claims text:=current_setting('request.jwt.claims',true); result jsonb; BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=_user AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<now())) THEN RAISE EXCEPTION 'Account unavailable' USING ERRCODE='42501'; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',_user,'role','authenticated')::text,true);
 PERFORM set_config('afyadawa.continuity_gateway','yes',true);
 result:=public.sync_offline_operation_v2(_id,_pharmacy,_branch,'sale',_payload,_captured_at);
 PERFORM set_config('request.jwt.claims',coalesce(claims,''),true);
 PERFORM set_config('afyadawa.continuity_gateway','',true);
 RETURN result;
END $$;

CREATE FUNCTION public.continuity_pause_user(_user uuid,_branch uuid,_paused boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$ BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 IF _paused THEN INSERT INTO afyadawa_private.continuity_pauses VALUES(_user,_branch) ON CONFLICT DO NOTHING;
 ELSE DELETE FROM afyadawa_private.continuity_pauses WHERE user_id=_user AND branch_id=_branch; END IF;
END $$;

CREATE FUNCTION public.continuity_prepare() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public SET statement_timeout='25s' AS $$
DECLARE b record; u record; s public.employee_shifts; r record; claims text:=current_setting('request.jwt.claims',true);
 pct integer; delta integer; held integer; until_time timestamptz; policy jsonb; BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 SELECT reserve_percent INTO pct FROM afyadawa_private.continuity_control WHERE singleton AND enabled;
 IF pct IS NULL THEN RETURN jsonb_build_object('enabled',false); END IF;
 -- Row locks and the same product order as checkout serialize real allocation.
 FOR b IN SELECT ib.*,p.name,p.selling_price FROM public.inventory_batches ib JOIN public.products p ON p.id=ib.product_id
   JOIN public.branches br ON br.id=ib.branch_id AND br.pharmacy_id=ib.pharmacy_id
   JOIN public.pharmacies ph ON ph.id=ib.pharmacy_id
   WHERE ib.quantity>1 AND ib.expiry_date>=(clock_timestamp() AT TIME ZONE 'Africa/Dar_es_Salaam')::date
     AND p.is_active IS NOT FALSE AND br.is_active IS NOT FALSE AND ph.business_type='pharmacy'
     AND public.pharmacy_is_current(ph.id) ORDER BY ib.product_id,ib.id
 LOOP
  PERFORM 1 FROM public.products WHERE id=b.product_id FOR UPDATE;
  SELECT ib.*,p.name,p.selling_price INTO b FROM public.inventory_batches ib JOIN public.products p ON p.id=ib.product_id WHERE ib.id=b.id FOR UPDATE OF ib;
  SELECT coalesce(sum(quantity),0)::int INTO held FROM afyadawa_private.continuity_reservations WHERE batch_id=b.id;
  delta:=least(greatest(1,floor(b.quantity*pct/100.0)::int)-held,greatest(0,b.quantity-held-1),greatest(0,public.transfer_available_qty(b.product_id,b.branch_id,NULL)-1));
  IF delta>0 THEN INSERT INTO afyadawa_private.continuity_reservations(batch_id,pharmacy_id,branch_id,product_id,quantity,unit_price,unit_cost,product_name,expiry_date)
   VALUES(b.id,b.pharmacy_id,b.branch_id,b.product_id,delta,b.selling_price,b.cost_per_unit,b.name,b.expiry_date); END IF;
 END LOOP;
 FOR u IN SELECT id FROM auth.users WHERE email_confirmed_at IS NOT NULL AND deleted_at IS NULL AND NOT coalesce(is_anonymous,false)
  AND NOT coalesce(is_sso_user,false) AND (banned_until IS NULL OR banned_until<now()) AND coalesce(encrypted_password,'')<>''
  AND NOT EXISTS(SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=auth.users.id AND f.status='verified')
  AND NOT EXISTS(SELECT 1 FROM public.account_onboarding o WHERE o.user_id=auth.users.id AND o.password_required)
 LOOP
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u.id,'role','authenticated')::text,true);
  FOR r IN SELECT br.*,ph.name business,ph.status,ph.trial_ends_at,ph.subscription_ends_at FROM public.branches br
   JOIN public.pharmacies ph ON ph.id=br.pharmacy_id WHERE br.is_active IS NOT FALSE AND ph.business_type='pharmacy'
   AND public.pharmacy_is_current(ph.id) AND public.can_access_branch(ph.id,br.id)
   AND public.can_write_pharmacy(ph.id,ARRAY['manager','pharmacist','cashier']::public.user_role[])
   AND public.has_business_permission(ph.id,br.id,'sales.create',true) AND public.has_business_permission(ph.id,br.id,'sales.payments',true)
   ORDER BY br.id
  LOOP
   IF EXISTS(SELECT 1 FROM afyadawa_private.continuity_pauses WHERE user_id=u.id AND branch_id=r.id) THEN CONTINUE; END IF;
   policy:=afyadawa_private.operation_policy(r.pharmacy_id,u.id,r.id);
   SELECT * INTO s FROM public.employee_shifts WHERE user_id=u.id AND pharmacy_id=r.pharmacy_id AND branch_id=r.id AND ended_at IS NULL FOR UPDATE;
   IF (s.id IS NULL AND coalesce((policy->>'require_active')::boolean,true)) OR s.status='on_break' THEN CONTINUE; END IF;
   until_time:=least(now()+interval '4 hours',CASE WHEN r.status='trial' THEN r.trial_ends_at ELSE r.subscription_ends_at END,
    CASE WHEN s.id IS NOT NULL THEN s.started_at+make_interval(hours=>coalesce((policy->>'maximum_hours')::int,24),mins=>s.extended_minutes) ELSE NULL END);
   IF until_time<=now() THEN CONTINUE; END IF;
   IF NOT EXISTS(SELECT 1 FROM afyadawa_private.continuity_certificates WHERE user_id=u.id AND branch_id=r.id AND NOT closed AND valid_until>now()) THEN
    INSERT INTO afyadawa_private.continuity_certificates(user_id,pharmacy_id,branch_id,shift_id,valid_until,can_discount)
    VALUES(u.id,r.pharmacy_id,r.id,s.id,until_time,public.has_business_permission(r.pharmacy_id,r.id,'sales.discount',true));
   END IF;
  END LOOP;
 END LOOP;
 PERFORM set_config('request.jwt.claims',coalesce(claims,''),true);
 RETURN jsonb_build_object('enabled',true,'capturedAt',statement_timestamp(),
  'reservations',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM afyadawa_private.continuity_reservations x WHERE quantity>0),'[]'),
  'certificates',coalesce((SELECT jsonb_agg(to_jsonb(x)||jsonb_build_object('business',ph.name,'branch',b.name,'branch_code',b.code))
   FROM afyadawa_private.continuity_certificates x JOIN public.pharmacies ph ON ph.id=x.pharmacy_id JOIN public.branches b ON b.id=x.branch_id
   WHERE NOT x.closed AND x.valid_until>now()),'[]'));
END $$;

CREATE FUNCTION public.continuity_release(_id uuid,_lines jsonb,_certificates uuid[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE line jsonb; previous jsonb; payload jsonb:=jsonb_build_array(_lines,_certificates); BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 PERFORM pg_advisory_xact_lock(hashtextextended(_id::text,0));
 SELECT r.payload INTO previous FROM afyadawa_private.continuity_releases r WHERE id=_id;
 IF FOUND THEN IF previous IS DISTINCT FROM payload THEN RAISE EXCEPTION 'Release identity mismatch'; END IF; RETURN; END IF;
 FOR line IN SELECT * FROM jsonb_array_elements(_lines) ORDER BY value->>'id' LOOP
  IF coalesce((line->>'quantity')::int,0)<0 THEN RAISE EXCEPTION 'Invalid release'; END IF;
  UPDATE afyadawa_private.continuity_reservations SET quantity=quantity-(line->>'quantity')::int
   WHERE id=(line->>'id')::uuid AND quantity>=(line->>'quantity')::int;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reserved stock release mismatch'; END IF;
 END LOOP;
 UPDATE afyadawa_private.continuity_certificates SET closed=true WHERE id=ANY(_certificates);
 INSERT INTO afyadawa_private.continuity_releases VALUES(_id,payload);
END $$;

CREATE FUNCTION public.continuity_settle(_user uuid,_id uuid,_pharmacy uuid,_branch uuid,_payload jsonb,_captured_at timestamptz,_certificate uuid,_allocations jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE fingerprint text; prior public.offline_operations; cert afyadawa_private.continuity_certificates;
 line jsonb; allocation jsonb; reserved afyadawa_private.continuity_reservations; v_subtotal numeric:=0; v_discount numeric;
 amount numeric; claims text:=current_setting('request.jwt.claims',true); result jsonb;
BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(_pharmacy,_branch,'sale',_payload,_captured_at)::text,'UTF8')),'hex');
 PERFORM pg_advisory_xact_lock(hashtextextended(_id::text,0));
 SELECT * INTO prior FROM public.offline_operations WHERE id=_id;
 IF FOUND THEN IF prior.user_id<>_user OR prior.request_hash<>fingerprint THEN RAISE EXCEPTION 'Sale identity mismatch'; END IF; RETURN prior.result; END IF;
 SELECT * INTO cert FROM afyadawa_private.continuity_certificates WHERE id=_certificate AND user_id=_user AND pharmacy_id=_pharmacy AND branch_id=_branch FOR UPDATE;
 IF NOT FOUND OR _captured_at<cert.issued_at OR _captured_at>cert.valid_until OR _captured_at>clock_timestamp()+interval '1 minute' THEN RAISE EXCEPTION 'Outage sale certificate mismatch'; END IF;
 IF _payload->>'method' NOT IN ('cash','mpesa','tigopesa','airtel','card','bank') OR jsonb_array_length(_allocations)=0 THEN RAISE EXCEPTION 'Invalid outage sale'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_payload->'items') x GROUP BY x->>'product_id' HAVING count(*)>1) THEN RAISE EXCEPTION 'Duplicate product'; END IF;
 FOR line IN SELECT * FROM jsonb_array_elements(_payload->'items') LOOP
  IF (line->>'quantity')::int<=0 OR (SELECT sum((a->>'quantity')::int) FROM jsonb_array_elements(_allocations) a WHERE a->>'product_id'=line->>'product_id') IS DISTINCT FROM (line->>'quantity')::bigint THEN RAISE EXCEPTION 'Incomplete reservation allocation'; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_allocations) a WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(_payload->'items') x WHERE x->>'product_id'=a->>'product_id')) THEN RAISE EXCEPTION 'Unexpected allocation'; END IF;
 INSERT INTO afyadawa_private.continuity_origins VALUES(_id,_certificate,fingerprint,_captured_at);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',_user,'role','authenticated')::text,true);
 PERFORM set_config('afyadawa.continuity_settlement',_id::text,true);
 INSERT INTO public.sales(id,pharmacy_id,branch_id,cashier_id,invoice_number,subtotal,discount,tax,total,payment_status,payment_method,created_at)
 VALUES(_id,_pharmacy,_branch,_user,'CONT-'||upper(_id::text),0,0,0,0,'paid',_payload->>'method',_captured_at);
 FOR allocation IN SELECT * FROM jsonb_array_elements(_allocations) ORDER BY value->>'product_id',value->>'reservation_id' LOOP
  SELECT * INTO reserved FROM afyadawa_private.continuity_reservations WHERE id=(allocation->>'reservation_id')::uuid FOR UPDATE;
  IF NOT FOUND OR reserved.pharmacy_id<>_pharmacy OR reserved.branch_id<>_branch OR reserved.product_id<>(allocation->>'product_id')::uuid
   OR (allocation->>'quantity')::int<=0 OR reserved.quantity<(allocation->>'quantity')::int
   OR reserved.expiry_date<(_captured_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date
   OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(_payload->'items') x WHERE x->>'product_id'=reserved.product_id::text AND (x->>'unit_price')::numeric=reserved.unit_price) THEN RAISE EXCEPTION 'Verified reservation required'; END IF;
  PERFORM 1 FROM public.products WHERE id=reserved.product_id FOR UPDATE;
  PERFORM 1 FROM public.inventory_batches WHERE id=reserved.batch_id FOR UPDATE;
  UPDATE afyadawa_private.continuity_reservations SET quantity=quantity-(allocation->>'quantity')::int WHERE id=reserved.id;
  UPDATE public.inventory_batches SET quantity=quantity-(allocation->>'quantity')::int,updated_at=now() WHERE id=reserved.batch_id;
  amount:=reserved.unit_price*(allocation->>'quantity')::int; v_subtotal:=v_subtotal+amount;
  INSERT INTO public.sale_items(sale_id,product_id,batch_id,quantity,unit_price,total_price,created_at)
  VALUES(_id,reserved.product_id,reserved.batch_id,(allocation->>'quantity')::int,reserved.unit_price,amount,_captured_at);
  INSERT INTO public.stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by,created_at)
  VALUES(_pharmacy,reserved.product_id,reserved.batch_id,'sale',-(allocation->>'quantity')::int,_id,'Reconciled outage sale',_user,_captured_at);
 END LOOP;
 v_discount:=coalesce((_payload->>'discount')::numeric,0);
 IF v_discount<0 OR v_discount>v_subtotal OR v_discount::text IN ('NaN','Infinity','-Infinity') OR (v_discount>0 AND NOT cert.can_discount) THEN RAISE EXCEPTION 'Invalid discount'; END IF;
 UPDATE public.sales SET subtotal=v_subtotal,discount=v_discount,total=v_subtotal-v_discount WHERE id=_id;
 INSERT INTO public.sale_payments(sale_id,amount,payment_method,reference_code,paid_at) VALUES(_id,v_subtotal-v_discount,_payload->>'method',nullif(_payload->>'reference',''),_captured_at);
 result:=jsonb_build_object('id',_id,'kind','sale','captured_at',_captured_at,'synced_at',clock_timestamp(),'backend','cloudhike');
 INSERT INTO public.offline_operations(id,user_id,pharmacy_id,branch_id,kind,request_hash,captured_at,result)
 VALUES(_id,_user,_pharmacy,_branch,'sale',fingerprint,_captured_at,result);
 INSERT INTO public.audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,_user,'continuity_reconciled','sale',_id::text,jsonb_build_object('certificate',_certificate,'captured_at',_captured_at));
 PERFORM set_config('request.jwt.claims',coalesce(claims,''),true);
 PERFORM set_config('afyadawa.continuity_settlement','',true);
 RETURN result;
END $$;

DO $$ DECLARE f regprocedure; BEGIN
 FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname IN ('continuity_health','continuity_configure','continuity_source_sale','continuity_pause_user','continuity_prepare','continuity_release','continuity_settle')
 LOOP EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',f); EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f); END LOOP;
END $$;
NOTIFY pgrst,'reload schema';
