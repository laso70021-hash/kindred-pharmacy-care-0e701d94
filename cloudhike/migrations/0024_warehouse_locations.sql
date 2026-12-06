-- Spatial associations only: inventory_batches remains the authoritative stock balance.
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS storage_requirement text NOT NULL DEFAULT 'unknown' CHECK(storage_requirement IN ('unknown','ambient','refrigerated','frozen'));
CREATE TABLE afyadawa_private.warehouse_locations(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id),branch_id uuid NOT NULL REFERENCES public.branches(id),
 parent_id uuid REFERENCES afyadawa_private.warehouse_locations(id),kind text NOT NULL CHECK(kind IN ('floor','zone','aisle','rack','shelf','bin')),
 code text NOT NULL CHECK(length(trim(code)) BETWEEN 1 AND 40),name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100),
 x numeric NOT NULL DEFAULT 0 CHECK(x BETWEEN 0 AND 960),y numeric NOT NULL DEFAULT 0 CHECK(y BETWEEN 0 AND 610),
 width numeric NOT NULL DEFAULT 100 CHECK(width BETWEEN 30 AND 1000),height numeric NOT NULL DEFAULT 70 CHECK(height BETWEEN 30 AND 650),
 capacity integer NOT NULL DEFAULT 0 CHECK(capacity>=0),storage_class text NOT NULL DEFAULT 'ambient' CHECK(storage_class IN ('ambient','refrigerated','frozen','quarantine')),
 is_active boolean NOT NULL DEFAULT true,revision integer NOT NULL DEFAULT 1,created_by uuid NOT NULL REFERENCES auth.users(id),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(branch_id,code),CHECK(x+width<=1000 AND y+height<=650),CHECK((kind='floor')=(parent_id IS NULL)),CHECK(kind<>'bin' OR capacity>0));
CREATE INDEX warehouse_locations_scope ON afyadawa_private.warehouse_locations(pharmacy_id,branch_id,parent_id);
CREATE TABLE afyadawa_private.batch_locations(
 batch_id uuid NOT NULL REFERENCES public.inventory_batches(id),location_id uuid NOT NULL REFERENCES afyadawa_private.warehouse_locations(id),
 quantity integer NOT NULL CHECK(quantity>0),needs_verification boolean NOT NULL DEFAULT false,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(batch_id,location_id));
CREATE INDEX batch_locations_bin ON afyadawa_private.batch_locations(location_id);
CREATE TABLE afyadawa_private.warehouse_placement_requests(
 pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id),user_id uuid NOT NULL REFERENCES auth.users(id),request_key uuid NOT NULL,
 batch_id uuid NOT NULL REFERENCES public.inventory_batches(id),location_id uuid NOT NULL REFERENCES afyadawa_private.warehouse_locations(id),quantity integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(pharmacy_id,user_id,request_key));
DO $$ DECLARE tab text;BEGIN FOREACH tab IN ARRAY ARRAY['warehouse_locations','batch_locations','warehouse_placement_requests'] LOOP
 EXECUTE format('ALTER TABLE afyadawa_private.%I ENABLE ROW LEVEL SECURITY',tab);
 EXECUTE format('ALTER TABLE afyadawa_private.%I FORCE ROW LEVEL SECURITY',tab);
 EXECUTE format('CREATE POLICY server_only ON afyadawa_private.%I FOR ALL USING(current_setting(''afyadawa.rpc_definer'',true)=''on'') WITH CHECK(current_setting(''afyadawa.rpc_definer'',true)=''on'')',tab);
 EXECUTE format('REVOKE ALL ON afyadawa_private.%I FROM PUBLIC',tab);
END LOOP;END $$;

CREATE FUNCTION public.warehouse_map(_pharmacy uuid,_branch uuid,_search text DEFAULT '',_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');locations jsonb;batches jsonb;activity jsonb;metrics jsonb;
BEGIN
 IF _branch IS NULL OR _offset IS NULL OR _offset<0 OR NOT can_access_branch(_pharmacy,_branch) OR NOT(has_business_permission(_pharmacy,_branch,'inventory.view',false) OR has_business_permission(_pharmacy,_branch,'warehouse.fulfill',false) OR has_business_permission(_pharmacy,_branch,'quality.manage',false)) THEN RAISE EXCEPTION 'Assigned branch and inventory or warehouse permission required' USING ERRCODE='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT coalesce(jsonb_agg(to_jsonb(l)||jsonb_build_object('occupied',coalesce(q.quantity,0),'needs_verification',coalesce(q.review,false)) ORDER BY l.kind,l.code),'[]') INTO locations FROM afyadawa_private.warehouse_locations l LEFT JOIN LATERAL(SELECT sum(quantity) quantity,bool_or(needs_verification) review FROM afyadawa_private.batch_locations WHERE location_id=l.id)q ON true WHERE l.pharmacy_id=_pharmacy AND l.branch_id=_branch;
 SELECT coalesce(jsonb_agg(to_jsonb(b)),'[]') INTO batches FROM(SELECT i.id,i.product_id,p.name,p.sku,p.storage_requirement,i.batch_number,i.expiry_date,i.quantity,i.quality_status,coalesce(a.assigned,0) assigned,i.quantity-coalesce(a.assigned,0) unassigned,coalesce(a.locations,'[]'::jsonb) locations FROM inventory_batches i JOIN products p ON p.id=i.product_id LEFT JOIN LATERAL(SELECT sum(bl.quantity) assigned,jsonb_agg(jsonb_build_object('location_id',bl.location_id,'quantity',bl.quantity,'needs_verification',bl.needs_verification)) locations FROM afyadawa_private.batch_locations bl WHERE bl.batch_id=i.id)a ON true WHERE i.pharmacy_id=_pharmacy AND i.branch_id=_branch AND i.quantity>0 AND concat_ws(' ',p.name,p.sku,i.batch_number) ILIKE '%'||left(coalesce(_search,''),120)||'%' ORDER BY p.name,i.expiry_date,i.id LIMIT 50 OFFSET _offset)b;
 SELECT jsonb_build_object('skus',count(DISTINCT i.product_id),'units',coalesce(sum(i.quantity),0),'unassigned_units',coalesce(sum(i.quantity-coalesce(a.assigned,0)),0),'pending_batches',count(*) FILTER(WHERE i.quantity>coalesce(a.assigned,0))) INTO metrics FROM inventory_batches i LEFT JOIN LATERAL(SELECT sum(quantity) assigned FROM afyadawa_private.batch_locations WHERE batch_id=i.id)a ON true WHERE i.pharmacy_id=_pharmacy AND i.branch_id=_branch AND i.quantity>0;
 SELECT coalesce(jsonb_agg(to_jsonb(a)),'[]') INTO activity FROM(SELECT id,action,details,created_at FROM audit_logs WHERE pharmacy_id=_pharmacy AND entity='warehouse_location' AND details->>'branch_id'=_branch::text ORDER BY created_at DESC LIMIT 20)a;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN jsonb_build_object('locations',locations,'batches',batches,'activity',activity,'metrics',metrics);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;

CREATE FUNCTION public.save_warehouse_location(_pharmacy uuid,_branch uuid,_location jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');parent afyadawa_private.warehouse_locations;existing afyadawa_private.warehouse_locations;loc afyadawa_private.warehouse_locations;location_id uuid:=nullif(_location->>'id','')::uuid;parent_id uuid:=nullif(_location->>'parent_id','')::uuid;kind text:=_location->>'kind';used integer;
BEGIN
 IF _branch IS NULL OR NOT can_access_branch(_pharmacy,_branch) OR NOT(has_business_permission(_pharmacy,_branch,'settings.manage',true) OR has_business_permission(_pharmacy,_branch,'inventory.adjust',true)) THEN RAISE EXCEPTION 'Location changes require settings.manage or inventory.adjust in this branch' USING ERRCODE='42501'; END IF;
 IF kind IS NULL OR kind NOT IN ('floor','zone','aisle','rack','shelf','bin') THEN RAISE EXCEPTION 'Choose a valid location type'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy) THEN RAISE EXCEPTION 'Branch unavailable' USING ERRCODE='42501'; END IF;
 -- Serialize configuration and placement per warehouse to avoid capacity/hierarchy races.
 PERFORM pg_advisory_xact_lock(hashtextextended('warehouse:'||_branch::text,0));
 IF parent_id IS NOT NULL THEN SELECT * INTO parent FROM afyadawa_private.warehouse_locations WHERE id=parent_id AND pharmacy_id=_pharmacy AND branch_id=_branch;
 IF parent.id IS NULL OR NOT parent.is_active OR array_position(ARRAY['floor','zone','aisle','rack','shelf','bin'],parent.kind)>=array_position(ARRAY['floor','zone','aisle','rack','shelf','bin'],kind) THEN RAISE EXCEPTION 'Choose an active parent higher in this warehouse hierarchy'; END IF; END IF;
 IF (kind='floor')<>(parent_id IS NULL) THEN RAISE EXCEPTION 'Non-floor locations require a parent in this warehouse'; END IF;
 IF location_id IS NULL THEN
 INSERT INTO afyadawa_private.warehouse_locations(pharmacy_id,branch_id,parent_id,kind,code,name,x,y,width,height,capacity,storage_class,created_by) VALUES(_pharmacy,_branch,parent_id,kind,trim(_location->>'code'),trim(_location->>'name'),coalesce((_location->>'x')::numeric,0),coalesce((_location->>'y')::numeric,0),coalesce((_location->>'width')::numeric,100),coalesce((_location->>'height')::numeric,70),coalesce((_location->>'capacity')::integer,0),coalesce(_location->>'storage_class','ambient'),auth.uid()) RETURNING * INTO loc;
 ELSE
 SELECT * INTO existing FROM afyadawa_private.warehouse_locations WHERE id=location_id AND pharmacy_id=_pharmacy AND branch_id=_branch FOR UPDATE;
 IF existing.id IS NULL THEN RAISE EXCEPTION 'Location unavailable' USING ERRCODE='42501'; END IF;
 IF existing.revision<>coalesce((_location->>'revision')::integer,0) THEN RAISE EXCEPTION 'Location changed. Reload before editing'; END IF;
 IF existing.parent_id IS DISTINCT FROM parent_id OR existing.kind<>kind THEN RAISE EXCEPTION 'A location type and parent cannot be changed after creation'; END IF;
 SELECT coalesce(sum(quantity),0) INTO used FROM afyadawa_private.batch_locations WHERE location_id=existing.id;
 IF used>coalesce((_location->>'capacity')::integer,0) OR (used>0 AND existing.storage_class IS DISTINCT FROM _location->>'storage_class') THEN RAISE EXCEPTION 'Move assigned stock before reducing capacity or changing storage conditions'; END IF;
 IF NOT coalesce((_location->>'is_active')::boolean,true) AND (used>0 OR EXISTS(SELECT 1 FROM afyadawa_private.warehouse_locations WHERE parent_id=existing.id AND is_active)) THEN RAISE EXCEPTION 'Move assigned stock and deactivate child locations first'; END IF;
 UPDATE afyadawa_private.warehouse_locations SET code=trim(_location->>'code'),name=trim(_location->>'name'),x=(_location->>'x')::numeric,y=(_location->>'y')::numeric,width=(_location->>'width')::numeric,height=(_location->>'height')::numeric,capacity=coalesce((_location->>'capacity')::integer,0),storage_class=_location->>'storage_class',is_active=coalesce((_location->>'is_active')::boolean,true),revision=revision+1,updated_at=now() WHERE id=existing.id RETURNING * INTO loc;
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'warehouse_location_saved','warehouse_location',loc.id::text,jsonb_build_object('branch_id',_branch,'before',to_jsonb(existing),'after',to_jsonb(loc)));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN loc.id;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;

CREATE FUNCTION public.place_warehouse_batch(_batch uuid,_location uuid,_quantity integer,_key uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');b inventory_batches;l afyadawa_private.warehouse_locations;r afyadawa_private.warehouse_placement_requests;requirement text;assigned integer;occupied integer;previous_qty integer;
BEGIN
 IF _key IS NULL OR _quantity IS NULL OR _quantity<0 THEN RAISE EXCEPTION 'Choose a whole quantity of zero or more and a request key'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO b FROM inventory_batches WHERE id=_batch;
 IF b.id IS NULL OR NOT can_access_branch(b.pharmacy_id,b.branch_id) OR NOT(has_business_permission(b.pharmacy_id,b.branch_id,'inventory.adjust',true) OR has_business_permission(b.pharmacy_id,b.branch_id,'warehouse.fulfill',true)) THEN RAISE EXCEPTION 'Assigned branch and inventory.adjust or warehouse.fulfill required' USING ERRCODE='42501'; END IF;
 -- Match the product -> batch ordering used by existing stock mutations.
 PERFORM 1 FROM products WHERE id=b.product_id FOR UPDATE;
 SELECT * INTO b FROM inventory_batches WHERE id=_batch FOR UPDATE;
 PERFORM pg_advisory_xact_lock(hashtextextended('warehouse:'||b.branch_id::text,0));
 SELECT * INTO l FROM afyadawa_private.warehouse_locations WHERE id=_location AND pharmacy_id=b.pharmacy_id AND branch_id=b.branch_id FOR UPDATE;
 IF l.id IS NULL THEN RAISE EXCEPTION 'Choose a location in this batch warehouse' USING ERRCODE='42501'; END IF;
 SELECT * INTO r FROM afyadawa_private.warehouse_placement_requests WHERE pharmacy_id=b.pharmacy_id AND user_id=auth.uid() AND request_key=_key;
 IF r.request_key IS NOT NULL THEN IF r.batch_id<>_batch OR r.location_id<>_location OR r.quantity<>_quantity THEN RAISE EXCEPTION 'Request key already used with different placement details'; END IF;PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN; END IF;
 SELECT coalesce(sum(quantity),0) INTO previous_qty FROM afyadawa_private.batch_locations WHERE batch_id=_batch AND location_id=_location;
 IF _quantity>0 THEN
 IF NOT l.is_active OR l.kind<>'bin' THEN RAISE EXCEPTION 'Choose an active bin'; END IF;
 SELECT storage_requirement INTO requirement FROM products WHERE id=b.product_id;
 IF l.storage_class<>'quarantine' AND (b.quality_status<>'released' OR b.expiry_date<current_date) THEN RAISE EXCEPTION 'Held or expired stock can only be placed in quarantine'; END IF;
 IF l.storage_class<>'quarantine' AND (requirement='unknown' OR l.storage_class<>requirement) THEN RAISE EXCEPTION 'Verify the product storage requirement and choose a compatible bin'; END IF;
 SELECT coalesce(sum(quantity),0) INTO assigned FROM afyadawa_private.batch_locations WHERE batch_id=_batch AND location_id<>_location;
 SELECT coalesce(sum(quantity),0) INTO occupied FROM afyadawa_private.batch_locations WHERE location_id=_location AND batch_id<>_batch;
 IF assigned+_quantity>b.quantity THEN RAISE EXCEPTION 'Placement exceeds unassigned batch stock'; END IF;
 IF occupied+_quantity>l.capacity THEN RAISE EXCEPTION 'Bin capacity exceeded'; END IF;
 INSERT INTO afyadawa_private.batch_locations(batch_id,location_id,quantity) VALUES(_batch,_location,_quantity) ON CONFLICT(batch_id,location_id) DO UPDATE SET quantity=excluded.quantity,needs_verification=false,updated_at=now();
 ELSE DELETE FROM afyadawa_private.batch_locations WHERE batch_id=_batch AND location_id=_location; END IF;
 INSERT INTO afyadawa_private.warehouse_placement_requests(pharmacy_id,user_id,request_key,batch_id,location_id,quantity) VALUES(b.pharmacy_id,auth.uid(),_key,_batch,_location,_quantity);
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(b.pharmacy_id,auth.uid(),'warehouse_batch_placed','warehouse_location',l.id::text,jsonb_build_object('branch_id',b.branch_id,'batch_id',b.id,'batch_number',b.batch_number,'location_code',l.code,'previous_quantity',previous_qty,'quantity',_quantity));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;

CREATE FUNCTION public.set_product_storage_requirement(_product uuid,_requirement text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');p products;
BEGIN
 IF _requirement IS NULL OR _requirement NOT IN ('unknown','ambient','refrigerated','frozen') THEN RAISE EXCEPTION 'Choose a valid verified storage requirement'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO p FROM products WHERE id=_product FOR UPDATE;
 IF p.id IS NULL OR NOT(has_business_permission(p.pharmacy_id,null,'products.edit',true) OR has_business_permission(p.pharmacy_id,null,'quality.manage',true)) THEN RAISE EXCEPTION 'Business-wide products.edit or quality.manage is required to change shared storage requirements' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM afyadawa_private.batch_locations bl JOIN inventory_batches b ON b.id=bl.batch_id JOIN afyadawa_private.warehouse_locations l ON l.id=bl.location_id WHERE b.product_id=p.id AND l.storage_class<>'quarantine' AND l.storage_class<>_requirement) OR (_requirement='unknown' AND EXISTS(SELECT 1 FROM afyadawa_private.batch_locations bl JOIN inventory_batches b ON b.id=bl.batch_id WHERE b.product_id=p.id)) THEN RAISE EXCEPTION 'Move incompatible assigned stock before changing storage requirements'; END IF;
 UPDATE products SET storage_requirement=_requirement WHERE id=p.id;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(p.pharmacy_id,auth.uid(),'product_storage_requirement_changed','product',p.id::text,jsonb_build_object('before',p.storage_requirement,'after',_requirement));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;

-- Existing sales/transfers/corrections keep the balance authoritative. Any inferred
-- location reduction is flagged for physical verification, never presented as a bin pick.
CREATE FUNCTION afyadawa_private.reconcile_batch_placement() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE excess integer;entry record;removed integer;
BEGIN
 IF NEW.quantity<OLD.quantity THEN
 SELECT greatest(coalesce(sum(quantity),0)-NEW.quantity,0) INTO excess FROM afyadawa_private.batch_locations WHERE batch_id=NEW.id;
 UPDATE afyadawa_private.batch_locations SET needs_verification=true,updated_at=now() WHERE batch_id=NEW.id;
 FOR entry IN SELECT * FROM afyadawa_private.batch_locations WHERE batch_id=NEW.id ORDER BY updated_at,location_id FOR UPDATE LOOP
 EXIT WHEN excess=0;removed:=least(excess,entry.quantity);
 IF removed=entry.quantity THEN DELETE FROM afyadawa_private.batch_locations WHERE batch_id=NEW.id AND location_id=entry.location_id;ELSE UPDATE afyadawa_private.batch_locations SET quantity=quantity-removed WHERE batch_id=NEW.id AND location_id=entry.location_id;END IF;
 excess:=excess-removed;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(NEW.pharmacy_id,auth.uid(),'warehouse_placement_reconciliation','warehouse_location',entry.location_id::text,jsonb_build_object('branch_id',NEW.branch_id,'batch_id',NEW.id,'removed_assignment',removed,'reason','Batch balance changed; physical bin verification required'));
 END LOOP;END IF;RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.reconcile_batch_placement() FROM PUBLIC;
CREATE TRIGGER reconcile_warehouse_placement AFTER UPDATE OF quantity ON inventory_batches FOR EACH ROW EXECUTE FUNCTION afyadawa_private.reconcile_batch_placement();
REVOKE ALL ON FUNCTION warehouse_map(uuid,uuid,text,integer),save_warehouse_location(uuid,uuid,jsonb),place_warehouse_batch(uuid,uuid,integer,uuid),set_product_storage_requirement(uuid,text) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('warehouse_map','save_warehouse_location','place_warehouse_batch','set_product_storage_requirement'))) WHERE singleton;
