-- CloudHike only. Operational outage stock is deliberately outside the mirror.
CREATE SCHEMA IF NOT EXISTS afyadawa_continuity;
REVOKE ALL ON SCHEMA afyadawa_continuity FROM PUBLIC;
CREATE TABLE afyadawa_continuity.control (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), enabled boolean NOT NULL DEFAULT false,
 pool_ready boolean NOT NULL DEFAULT false, lease uuid, lease_until timestamptz, identities_at timestamptz,
 last_recovery_at timestamptz, last_source_ok timestamptz
);
INSERT INTO afyadawa_continuity.control(singleton) VALUES(true);
CREATE TABLE afyadawa_continuity.identities (
 user_id uuid PRIMARY KEY,email text NOT NULL UNIQUE DEFERRABLE INITIALLY DEFERRED,envelope jsonb NOT NULL,version text NOT NULL,captured_at timestamptz NOT NULL
);
CREATE TABLE afyadawa_continuity.sessions (
 token_hash text PRIMARY KEY,user_id uuid NOT NULL REFERENCES afyadawa_continuity.identities(user_id) ON DELETE CASCADE,
 identity_version text NOT NULL,expires_at timestamptz NOT NULL
);
CREATE TABLE afyadawa_continuity.rate_limits (key text PRIMARY KEY,window_start timestamptz NOT NULL,hits integer NOT NULL);
CREATE TABLE afyadawa_continuity.certificates (
 id uuid PRIMARY KEY,user_id uuid NOT NULL,pharmacy_id uuid NOT NULL,branch_id uuid NOT NULL,
 shift_id uuid,issued_at timestamptz NOT NULL,valid_until timestamptz NOT NULL,can_discount boolean NOT NULL,
 business text NOT NULL,branch text NOT NULL,branch_code text NOT NULL,closed boolean NOT NULL DEFAULT false
);
CREATE TABLE afyadawa_continuity.stock (
 id uuid PRIMARY KEY,batch_id uuid NOT NULL,pharmacy_id uuid NOT NULL,branch_id uuid NOT NULL,product_id uuid NOT NULL,
 remaining integer NOT NULL CHECK(remaining>=0),unit_price numeric NOT NULL CHECK(unit_price>=0 AND unit_price<'Infinity'::numeric),
 unit_cost numeric,product_name text NOT NULL,expiry_date date NOT NULL,created_at timestamptz NOT NULL
);
CREATE INDEX continuity_stock_pick ON afyadawa_continuity.stock(branch_id,product_id,expiry_date,id) WHERE remaining>0;
CREATE TABLE afyadawa_continuity.operations (
 id uuid PRIMARY KEY,user_id uuid NOT NULL,pharmacy_id uuid NOT NULL,branch_id uuid NOT NULL,
 payload jsonb NOT NULL,captured_at timestamptz NOT NULL,backend text NOT NULL CHECK(backend IN ('supabase','cloudhike')),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','confirmed','rejected')),
 certificate_id uuid REFERENCES afyadawa_continuity.certificates(id),allocations jsonb,result jsonb,settled_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE afyadawa_continuity.releases (
 id uuid PRIMARY KEY,lines jsonb NOT NULL,certificates uuid[] NOT NULL,completed boolean NOT NULL DEFAULT false
);
DO $$ DECLARE t text; BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='afyadawa_continuity' LOOP
 EXECUTE format('ALTER TABLE afyadawa_continuity.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON afyadawa_continuity.%I FROM PUBLIC',t);
 END LOOP;
END $$;

CREATE FUNCTION afyadawa_continuity.operation_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN
 IF (NEW.id,NEW.user_id,NEW.pharmacy_id,NEW.branch_id,NEW.payload,NEW.captured_at,NEW.backend) IS DISTINCT FROM
    (OLD.id,OLD.user_id,OLD.pharmacy_id,OLD.branch_id,OLD.payload,OLD.captured_at,OLD.backend) THEN
  RAISE EXCEPTION 'An operation cannot change owner, request or backend' USING ERRCODE='42501';
 END IF;
 IF OLD.state<>'pending' AND NEW.state IS DISTINCT FROM OLD.state THEN RAISE EXCEPTION 'A confirmed operation cannot be replayed'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER continuity_operation_immutable BEFORE UPDATE ON afyadawa_continuity.operations FOR EACH ROW EXECUTE FUNCTION afyadawa_continuity.operation_immutable();

CREATE FUNCTION afyadawa_continuity.commit_reserved_sale(_operation uuid,_user uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path=pg_catalog,afyadawa_continuity AS $$
DECLARE op afyadawa_continuity.operations; cert afyadawa_continuity.certificates; item jsonb; slot afyadawa_continuity.stock;
 need integer; take integer; v_sub numeric:=0; v_disc numeric; v_allocations jsonb:='[]'; receipt jsonb;
BEGIN
 -- The global barrier serializes allocation against recovery, across all workers.
 IF NOT EXISTS(SELECT 1 FROM afyadawa_continuity.control WHERE singleton AND enabled AND pool_ready FOR UPDATE) THEN RAISE EXCEPTION 'Outage stock is being reconciled; retry shortly' USING ERRCODE='PST04'; END IF;
 SELECT * INTO op FROM afyadawa_continuity.operations WHERE id=_operation AND user_id=_user FOR UPDATE;
 IF NOT FOUND OR op.backend<>'cloudhike' THEN RAISE EXCEPTION 'Operation routing mismatch' USING ERRCODE='42501'; END IF;
 IF op.state<>'pending' THEN RETURN op.result; END IF;
 IF op.captured_at<clock_timestamp()-interval '5 minutes' OR op.captured_at>clock_timestamp()+interval '1 minute' THEN RAISE EXCEPTION 'This older pending sale requires Supabase confirmation' USING ERRCODE='PST05'; END IF;
 SELECT * INTO cert FROM afyadawa_continuity.certificates WHERE user_id=_user AND pharmacy_id=op.pharmacy_id AND branch_id=op.branch_id
  AND NOT closed AND issued_at<=op.captured_at AND valid_until>clock_timestamp() ORDER BY issued_at DESC LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'No current outage sale permission. An active shift must be prepared while Supabase is connected.' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(op.payload->'items')<>'array' OR jsonb_array_length(op.payload->'items') NOT BETWEEN 1 AND 200
  OR op.payload->>'method' NOT IN ('cash','mpesa','tigopesa','airtel','card','bank') THEN RAISE EXCEPTION 'Invalid sale'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(op.payload->'items') x GROUP BY (x->>'product_id')::uuid HAVING count(*)>1) THEN RAISE EXCEPTION 'Duplicate product'; END IF;
 FOR item IN SELECT * FROM jsonb_array_elements(op.payload->'items') ORDER BY value->>'product_id' LOOP
  need:=(item->>'quantity')::int;
  IF need IS NULL OR need<=0 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
  FOR slot IN SELECT * FROM afyadawa_continuity.stock WHERE pharmacy_id=op.pharmacy_id AND branch_id=op.branch_id
   AND product_id=(item->>'product_id')::uuid AND remaining>0
   AND expiry_date>=(clock_timestamp() AT TIME ZONE 'Africa/Dar_es_Salaam')::date
   AND unit_price=(item->>'unit_price')::numeric ORDER BY expiry_date,id FOR UPDATE
  LOOP
   EXIT WHEN need=0;
   take:=least(need,slot.remaining);
   UPDATE afyadawa_continuity.stock SET remaining=remaining-take WHERE id=slot.id;
   v_allocations:=v_allocations||jsonb_build_array(jsonb_build_object('reservation_id',slot.id,'product_id',slot.product_id,'quantity',take));
   v_sub:=v_sub+slot.unit_price*take; need:=need-take;
  END LOOP;
  IF need>0 THEN RAISE EXCEPTION 'Insufficient verified outage stock, or price changed. Reduce the quantity or wait for Supabase.' USING ERRCODE='PST01'; END IF;
 END LOOP;
 v_disc:=coalesce((op.payload->>'discount')::numeric,0);
 IF v_disc<0 OR v_disc>v_sub OR v_disc::text IN ('NaN','Infinity','-Infinity') OR (v_disc>0 AND NOT cert.can_discount) THEN RAISE EXCEPTION 'Invalid discount'; END IF;
 receipt:=jsonb_build_object('id',op.id,'synced_at',clock_timestamp(),'backend','cloudhike','reconciled',false,'total',(v_sub-v_disc)::text,'invoice','CONT-'||upper(op.id::text));
 UPDATE afyadawa_continuity.operations SET state='confirmed',certificate_id=cert.id,allocations=v_allocations,result=receipt WHERE id=op.id;
 RETURN receipt;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA afyadawa_continuity FROM PUBLIC;
