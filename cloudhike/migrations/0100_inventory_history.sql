-- Record-time history starts at a verified baseline; never invent older costs.
CREATE TABLE afyadawa_private.inventory_history_coverage(pharmacy_id uuid PRIMARY KEY REFERENCES public.pharmacies(id),started_at timestamptz NOT NULL);
CREATE TABLE afyadawa_private.inventory_history(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,pharmacy_id uuid NOT NULL,branch_id uuid,
 entity text NOT NULL CHECK(entity IN ('product','batch')),record_id uuid NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),actor_id uuid,kind text NOT NULL,
 previous jsonb,current_record jsonb
);
CREATE INDEX inventory_history_asof ON afyadawa_private.inventory_history(pharmacy_id,entity,record_id,occurred_at DESC,id DESC);
CREATE INDEX inventory_history_branch ON afyadawa_private.inventory_history(pharmacy_id,branch_id,occurred_at);
DO $$ DECLARE t text;BEGIN FOREACH t IN ARRAY ARRAY['inventory_history_coverage','inventory_history'] LOOP
 EXECUTE format('ALTER TABLE afyadawa_private.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('ALTER TABLE afyadawa_private.%I FORCE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY native_only ON afyadawa_private.%I FOR ALL USING(current_setting(''afyadawa.rpc_definer'',true)=''on'') WITH CHECK(current_setting(''afyadawa.rpc_definer'',true)=''on'')',t);
 EXECUTE format('REVOKE ALL ON afyadawa_private.%I FROM PUBLIC',t);
END LOOP;END $$;
INSERT INTO afyadawa_private.inventory_history_coverage SELECT id,transaction_timestamp() FROM public.pharmacies;
INSERT INTO afyadawa_private.inventory_history(pharmacy_id,branch_id,entity,record_id,occurred_at,kind,current_record)
 SELECT pharmacy_id,branch_id,'batch',id,transaction_timestamp(),'baseline',to_jsonb(b) FROM public.inventory_batches b;
INSERT INTO afyadawa_private.inventory_history(pharmacy_id,entity,record_id,occurred_at,kind,current_record)
 SELECT pharmacy_id,'product',id,transaction_timestamp(),'baseline',to_jsonb(p) FROM public.products p WHERE pharmacy_id IS NOT NULL;

CREATE FUNCTION afyadawa_private.capture_inventory_history() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');old_row jsonb;new_row jsonb;pharmacy uuid;branch uuid;
BEGIN
 IF TG_OP<>'INSERT' THEN old_row:=to_jsonb(OLD);END IF;
 IF TG_OP<>'DELETE' THEN new_row:=to_jsonb(NEW);END IF;
 IF TG_OP='UPDATE' AND (old_row-'updated_at') IS NOT DISTINCT FROM (new_row-'updated_at') THEN RETURN NEW;END IF;
 pharmacy:=coalesce((new_row->>'pharmacy_id')::uuid,(old_row->>'pharmacy_id')::uuid);
 IF pharmacy IS NULL THEN RETURN coalesce(NEW,OLD);END IF;
 branch:=coalesce((new_row->>'branch_id')::uuid,(old_row->>'branch_id')::uuid);
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 INSERT INTO afyadawa_private.inventory_history_coverage VALUES(pharmacy,clock_timestamp()) ON CONFLICT DO NOTHING;
 INSERT INTO afyadawa_private.inventory_history(pharmacy_id,branch_id,entity,record_id,actor_id,kind,previous,current_record)
 VALUES(pharmacy,branch,CASE WHEN TG_TABLE_NAME='products' THEN 'product' ELSE 'batch' END,coalesce((new_row->>'id')::uuid,(old_row->>'id')::uuid),auth.uid(),lower(TG_OP),old_row,new_row);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN coalesce(NEW,OLD);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.capture_inventory_history() FROM PUBLIC;
CREATE TRIGGER inventory_history_batches AFTER INSERT OR UPDATE OR DELETE ON public.inventory_batches FOR EACH ROW EXECUTE FUNCTION afyadawa_private.capture_inventory_history();
CREATE TRIGGER inventory_history_products AFTER INSERT OR UPDATE OR DELETE ON public.products FOR EACH ROW EXECUTE FUNCTION afyadawa_private.capture_inventory_history();

CREATE FUNCTION afyadawa_private.history_scope(_pharmacy uuid,_branch uuid,_permission text) RETURNS void LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT(user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION 'Business access required' USING ERRCODE='42501';END IF;
 PERFORM require_business_permission(_pharmacy,_branch,_permission,false);
 IF _branch IS NOT NULL AND (NOT can_access_branch(_pharmacy,_branch) OR NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy)) THEN RAISE EXCEPTION 'Branch access denied' USING ERRCODE='42501';END IF;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.history_scope(uuid,uuid,text) FROM PUBLIC;

CREATE FUNCTION public.inventory_valuation_at(_pharmacy uuid,_branch uuid,_at timestamptz) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');coverage timestamptz;answer jsonb;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 PERFORM afyadawa_private.history_scope(_pharmacy,_branch,'inventory.valuation');
 PERFORM require_business_permission(_pharmacy,_branch,'prices.buying',false);
 IF _at IS NULL OR NOT isfinite(_at) OR _at>clock_timestamp()+interval '1 second' THEN RAISE EXCEPTION 'Choose an elapsed valuation time';END IF;
 SELECT started_at INTO coverage FROM afyadawa_private.inventory_history_coverage WHERE pharmacy_id=_pharmacy;
 IF coverage IS NULL OR _at<coverage THEN answer:=jsonb_build_object('available',false,'coverage_start',coverage,'as_of',_at,'rows','[]'::jsonb,'total',NULL,'notice','Verified historical stock coverage starts at the baseline time. Earlier quantities and costs are unavailable.');
 ELSE
 WITH latest AS (SELECT DISTINCT ON(entity,record_id) * FROM afyadawa_private.inventory_history WHERE pharmacy_id=_pharmacy AND occurred_at<=_at ORDER BY entity,record_id,occurred_at DESC,id DESC),
 batches AS (SELECT b.record_id id,b.branch_id,b.current_record b,coalesce(p.current_record->>'name',b.current_record->>'product_id') name,p.current_record->>'sku' sku FROM latest b LEFT JOIN latest p ON p.entity='product' AND p.record_id=(b.current_record->>'product_id')::uuid WHERE b.entity='batch' AND b.current_record IS NOT NULL AND (_branch IS NULL OR b.branch_id=_branch) AND can_access_branch(_pharmacy,b.branch_id)),
 rows AS (SELECT id,branch_id,(b->>'product_id')::uuid product_id,name,sku,b->>'batch_number' batch,(b->>'quantity')::numeric quantity,(b->>'cost_per_unit')::numeric unit_cost,(b->>'quantity')::numeric*(b->>'cost_per_unit')::numeric value,b->>'expiry_date' expiry FROM batches)
 SELECT jsonb_build_object('available',true,'coverage_start',coverage,'as_of',_at,'rows',coalesce(jsonb_agg(to_jsonb(r) ORDER BY name,batch,id),'[]'),'total',coalesce(sum(value),0),'notice','Recorded stock at the selected time; includes expired and held stock. No selling-price estimates are used.') INTO answer FROM rows r;
 END IF;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;

CREATE FUNCTION public.product_price_history(_pharmacy uuid,_branch uuid,_product uuid DEFAULT NULL,_from timestamptz DEFAULT NULL,_to timestamptz DEFAULT NULL,_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');answer jsonb;buying boolean;selling boolean;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);PERFORM afyadawa_private.history_scope(_pharmacy,_branch,'inventory.view');
 buying:=has_business_permission(_pharmacy,_branch,'prices.buying',false);selling:=has_business_permission(_pharmacy,_branch,'prices.selling',false);
 IF NOT(buying OR selling) THEN RAISE EXCEPTION 'Price visibility required' USING ERRCODE='42501';END IF;
 IF _offset<0 OR (_from IS NOT NULL AND _to IS NOT NULL AND _from>=_to) THEN RAISE EXCEPTION 'Invalid history range';END IF;
 WITH changes AS (SELECT h.* FROM afyadawa_private.inventory_history h WHERE h.pharmacy_id=_pharmacy AND h.entity='product' AND (_product IS NULL OR h.record_id=_product) AND (_from IS NULL OR h.occurred_at>=_from) AND (_to IS NULL OR h.occurred_at<_to)
 AND (_branch IS NULL OR EXISTS(SELECT 1 FROM afyadawa_private.inventory_history b WHERE b.pharmacy_id=_pharmacy AND b.entity='batch' AND (b.current_record->>'product_id')::uuid=h.record_id AND b.branch_id=_branch))
 AND (h.kind='baseline' OR (buying AND h.previous->'cost_price' IS DISTINCT FROM h.current_record->'cost_price') OR (selling AND (h.previous->'selling_price' IS DISTINCT FROM h.current_record->'selling_price' OR h.previous->'wholesale_price' IS DISTINCT FROM h.current_record->'wholesale_price'))))
 SELECT jsonb_build_object('coverage_start',(SELECT started_at FROM afyadawa_private.inventory_history_coverage WHERE pharmacy_id=_pharmacy),'total',(SELECT count(*) FROM changes),'rows',coalesce((SELECT jsonb_agg(jsonb_build_object('id',x.id,'product_id',x.record_id,'name',coalesce(x.current_record->>'name',x.previous->>'name'),'at',x.occurred_at,'kind',x.kind,'actor',coalesce(p.full_name,'Recorded operation'),'before',(CASE WHEN buying THEN jsonb_build_object('cost_price',x.previous->'cost_price') ELSE '{}'::jsonb END)||(CASE WHEN selling THEN jsonb_build_object('selling_price',x.previous->'selling_price','wholesale_price',x.previous->'wholesale_price') ELSE '{}'::jsonb END),'after',(CASE WHEN buying THEN jsonb_build_object('cost_price',x.current_record->'cost_price') ELSE '{}'::jsonb END)||(CASE WHEN selling THEN jsonb_build_object('selling_price',x.current_record->'selling_price','wholesale_price',x.current_record->'wholesale_price') ELSE '{}'::jsonb END)) ORDER BY x.occurred_at DESC,x.id DESC) FROM (SELECT * FROM changes ORDER BY occurred_at DESC,id DESC LIMIT 100 OFFSET _offset)x LEFT JOIN profiles p ON p.id=x.actor_id),'[]')) INTO answer;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;
REVOKE ALL ON FUNCTION public.inventory_valuation_at(uuid,uuid,timestamptz),public.product_price_history(uuid,uuid,uuid,timestamptz,timestamptz,integer) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid IN ('public.inventory_valuation_at(uuid,uuid,timestamptz)'::regprocedure,'public.product_price_history(uuid,uuid,uuid,timestamptz,timestamptz,integer)'::regprocedure))) WHERE singleton;
