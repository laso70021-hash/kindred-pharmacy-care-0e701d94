-- Make single and bulk product removal work for branch-owned catalogues.
-- 0158 classified every pharmacy branch product as history and also linked each
-- one to product_branch_copies, which the foreign-key protection then counted as
-- operational history. 0160 removed only the first block, so nothing could be
-- removed. Result: unused copies are permanently deleted; copies with stock or
-- operational history are archived in the selected branch with records intact.
-- Another branch's copy is never changed.
CREATE OR REPLACE FUNCTION public.delete_inventory_products(_business uuid, _branch uuid, _ids uuid[], _remove_unused_stock boolean, _confirmation text, _request uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); actor uuid:=auth.uid();
 request_data jsonb; previous afyadawa_private.inventory_cleanup_jobs; result jsonb; snapshot jsonb; job uuid:=gen_random_uuid();
 f record; joins text; parent_alias text; deleted integer; archived integer; kept integer;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF actor IS NULL OR NOT(user_belongs_to_pharmacy(_business) OR is_platform_admin()) THEN RAISE EXCEPTION 'Business access denied' USING ERRCODE='42501';END IF;
 IF (_confirmation IS NULL OR _confirmation NOT IN('DELETE','PREVIEW')) OR _request IS NULL OR cardinality(_ids) NOT BETWEEN 1 AND 5000 OR _ids IS NULL THEN RAISE EXCEPTION 'Review the selected products and type DELETE';END IF;
 -- Product identities are business-wide even when the list shows one branch.
 PERFORM require_business_permission(_business,_branch,'products.delete',true);
 IF _branch IS NOT NULL AND (NOT can_access_branch(_business,_branch) OR NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_business AND is_active)) THEN RAISE EXCEPTION 'Branch access denied' USING ERRCODE='42501';END IF;
 IF coalesce(_remove_unused_stock,false) THEN PERFORM require_business_permission(_business,_branch,'inventory.adjust',true);END IF;
 PERFORM 1 FROM pharmacies WHERE id=_business FOR UPDATE;
 request_data:=jsonb_build_object('ids',ARRAY(SELECT DISTINCT x FROM unnest(_ids)x ORDER BY x),'branch',_branch,'remove_stock',coalesce(_remove_unused_stock,false),'confirmation',_confirmation);
 SELECT * INTO previous FROM afyadawa_private.inventory_cleanup_jobs WHERE business_id=_business AND actor_id=actor AND request_id=_request;
 IF FOUND THEN IF previous.request IS DISTINCT FROM request_data THEN RAISE EXCEPTION 'Deletion request key already used';END IF;PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN previous.result;END IF;
 PERFORM 1 FROM products WHERE pharmacy_id=_business AND id=ANY(_ids) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM inventory_batches WHERE pharmacy_id=_business AND product_id=ANY(_ids) ORDER BY id FOR UPDATE;
 DROP TABLE IF EXISTS pg_temp.inventory_delete_selection;
 CREATE TEMP TABLE inventory_delete_selection(id uuid PRIMARY KEY,reason text) ON COMMIT DROP;
 INSERT INTO pg_temp.inventory_delete_selection SELECT DISTINCT id,'not_found_or_access' FROM unnest(_ids)id;
 UPDATE pg_temp.inventory_delete_selection s SET reason=NULL FROM products p WHERE p.id=s.id AND p.pharmacy_id=_business;
 UPDATE pg_temp.inventory_delete_selection s SET reason='other_branch' WHERE reason IS NULL AND _branch IS NOT NULL AND EXISTS(SELECT 1 FROM inventory_batches b WHERE b.product_id=s.id AND b.branch_id IS DISTINCT FROM _branch);
 UPDATE pg_temp.inventory_delete_selection s SET reason='other_branch' FROM products p JOIN pharmacies ph ON ph.id=p.pharmacy_id WHERE p.id=s.id AND s.reason IS NULL AND _branch IS NOT NULL AND p.pharmacy_id=_business AND ph.business_type='pharmacy' AND p.branch_id IS DISTINCT FROM _branch;
 UPDATE pg_temp.inventory_delete_selection s SET reason='stock' WHERE reason IS NULL AND NOT coalesce(_remove_unused_stock,false) AND EXISTS(SELECT 1 FROM inventory_batches b WHERE b.product_id=s.id);

 -- Prove the exact source receipt, original quantity, cost, expiry and batch.
 ANALYZE pg_temp.inventory_delete_selection; DROP TABLE IF EXISTS pg_temp.inventory_delete_origins;
 DROP TABLE IF EXISTS pg_temp.inventory_delete_source_rows;
 CREATE TEMP TABLE inventory_delete_source_rows ON COMMIT DROP AS
 SELECT i.id import_id,i.business_id,i.branch_id,i.created_at,trim(r->>'Code') code,
  coalesce(nullif(r->>'Batch No',''),q.payload->'defaults'->>'batch_number') batch_number,
  coalesce(nullif(r->>'Expiry Date',''),q.payload->'defaults'->>'expiry_date')::date expiry_date,
  (r->>'Quantity')::numeric quantity,(r->>'Buy Price')::numeric cost_per_unit
 FROM afyadawa_private.enterprise_imports i
 JOIN afyadawa_private.enterprise_requests q ON q.business_id=i.business_id AND q.result->>'id'=i.id::text
 CROSS JOIN LATERAL jsonb_array_elements(q.payload->'rows') r
 WHERE i.business_id=_business AND i.kind='stock' AND i.removed_rows<i.rows AND coalesce(_remove_unused_stock,false);
 CREATE INDEX ON pg_temp.inventory_delete_source_rows(business_id,code,branch_id);
 ANALYZE pg_temp.inventory_delete_source_rows;
 CREATE TEMP TABLE inventory_delete_origins ON COMMIT DROP AS
 SELECT DISTINCT b.id batch_id,p.id product_id,r.import_id
 FROM pg_temp.inventory_delete_source_rows r
 JOIN products p ON p.pharmacy_id=r.business_id AND p.source_catalogue_code=r.code
 JOIN pg_temp.inventory_delete_selection s ON s.id=p.id AND s.reason IS NULL
 JOIN inventory_batches b ON b.pharmacy_id=r.business_id AND b.product_id=p.id AND b.branch_id=r.branch_id
  AND b.created_at=r.created_at AND b.batch_number=r.batch_number AND b.expiry_date=r.expiry_date
  AND b.quantity=r.quantity AND b.cost_per_unit=r.cost_per_unit;
 CREATE INDEX ON pg_temp.inventory_delete_origins(batch_id); ANALYZE pg_temp.inventory_delete_origins;
 UPDATE pg_temp.inventory_delete_selection s SET reason='history' WHERE reason IS NULL AND (
  EXISTS(SELECT 1 FROM inventory_batches b WHERE b.product_id=s.id AND
   ((SELECT count(*) FROM pg_temp.inventory_delete_origins o WHERE o.batch_id=b.id)<>1 OR b.quantity<=0 OR NOT EXISTS(SELECT 1 FROM afyadawa_private.inventory_history h WHERE h.pharmacy_id=_business AND h.entity='batch' AND h.record_id=b.id AND h.kind='insert' AND (h.current_record-'updated_at'-'product_id')=(to_jsonb(b)-'updated_at'-'product_id') AND (h.current_record->>'product_id'=b.product_id::text OR EXISTS(SELECT 1 FROM afyadawa_private.product_branch_copies c WHERE c.product_id=b.product_id AND c.source_product_id::text=h.current_record->>'product_id'))) OR
    (SELECT count(*) FROM stock_movements m WHERE m.batch_id=b.id)<>1 OR
    NOT EXISTS(SELECT 1 FROM stock_movements m WHERE m.batch_id=b.id AND m.product_id=s.id AND m.pharmacy_id=_business AND m.movement_type='stock_in' AND m.quantity=b.quantity AND m.notes='Opening stock / batch receipt')))
  OR EXISTS(SELECT 1 FROM stock_movements m WHERE m.product_id=s.id AND NOT EXISTS(SELECT 1 FROM inventory_batches b WHERE b.id=m.batch_id AND b.product_id=s.id AND b.pharmacy_id=_business))
  OR EXISTS(SELECT 1 FROM products p WHERE p.id=s.id AND (p.merged_into IS NOT NULL OR nullif(p.image_url,'') IS NOT NULL))
 );
 -- Refuse all operational references, including future foreign-key dependants.
 FOR f IN SELECT c.oid,c.conrelid,c.confrelid,c.conkey,c.confkey FROM pg_constraint c WHERE c.contype='f' AND c.confrelid IN('public.products'::regclass,'public.inventory_batches'::regclass) AND c.conrelid NOT IN('public.inventory_batches'::regclass,'public.stock_movements'::regclass,'afyadawa_private.product_identifiers'::regclass,'afyadawa_private.enterprise_product_codes'::regclass,'afyadawa_private.product_branch_copies'::regclass) LOOP
  SELECT string_agg(format('c.%I=p.%I',ca.attname,pa.attname),' AND ' ORDER BY x.n) INTO joins
  FROM unnest(f.conkey,f.confkey) WITH ORDINALITY x(child,parent,n)
  JOIN pg_attribute ca ON ca.attrelid=f.conrelid AND ca.attnum=x.child
  JOIN pg_attribute pa ON pa.attrelid=f.confrelid AND pa.attnum=x.parent;
  parent_alias:=CASE WHEN f.confrelid='public.products'::regclass THEN 'p.id' ELSE 'p.product_id' END;
  EXECUTE format('UPDATE pg_temp.inventory_delete_selection s SET reason=''history'' WHERE s.reason IS NULL AND s.id IN(SELECT %s FROM %s p JOIN %s c ON %s)',parent_alias,f.confrelid::regclass,f.conrelid::regclass,joins);
 END LOOP;
 -- Nothing changes for a protected product that is already archived; say so.
 UPDATE pg_temp.inventory_delete_selection s SET reason='already_archived' FROM products p WHERE p.id=s.id AND s.reason IN ('stock','history') AND p.is_active IS FALSE;
 SELECT jsonb_build_object(
  'branch_copies',(SELECT coalesce(jsonb_agg(to_jsonb(c)),'[]') FROM afyadawa_private.product_branch_copies c WHERE EXISTS(SELECT 1 FROM pg_temp.inventory_delete_selection s WHERE s.reason IS NULL AND s.id IN(c.product_id,c.source_product_id))),
  'identifiers',(SELECT coalesce(jsonb_agg(to_jsonb(c)),'[]') FROM afyadawa_private.product_identifiers c JOIN pg_temp.inventory_delete_selection s ON s.id=c.product_id AND s.reason IS NULL),'source_codes',(SELECT coalesce(jsonb_agg(to_jsonb(c)),'[]') FROM afyadawa_private.enterprise_product_codes c JOIN pg_temp.inventory_delete_selection s ON s.id=c.product_id AND s.reason IS NULL),'products',(SELECT coalesce(jsonb_agg(to_jsonb(p)),'[]') FROM products p JOIN pg_temp.inventory_delete_selection s ON s.id=p.id AND s.reason IS NULL),
  'batches',(SELECT coalesce(jsonb_agg(to_jsonb(b)),'[]') FROM inventory_batches b JOIN pg_temp.inventory_delete_selection s ON s.id=b.product_id AND s.reason IS NULL),
  'movements',(SELECT coalesce(jsonb_agg(to_jsonb(m)),'[]') FROM stock_movements m JOIN pg_temp.inventory_delete_selection s ON s.id=m.product_id AND s.reason IS NULL)
 ) INTO snapshot;
 SELECT count(*) FILTER(WHERE reason IS NULL),count(*) FILTER(WHERE reason IN ('stock','history')),count(*) FILTER(WHERE reason IS NOT NULL AND reason NOT IN ('stock','history')) INTO deleted,archived,kept FROM pg_temp.inventory_delete_selection;
 result:=jsonb_build_object('deleted',deleted,'archived',archived,'kept',kept,'job',job,'reasons',(SELECT coalesce(jsonb_object_agg(reason,n),'{}') FROM(SELECT reason,count(*) n FROM pg_temp.inventory_delete_selection WHERE reason IS NOT NULL GROUP BY reason)r));
 IF _confirmation='PREVIEW' THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;END IF; UPDATE public.products p SET is_active=false FROM pg_temp.inventory_delete_selection s WHERE p.pharmacy_id=_business AND p.id=s.id AND s.reason IN ('stock','history'); INSERT INTO afyadawa_private.inventory_cleanup_jobs VALUES(job,_business,actor,_request,request_data,snapshot,result,now());
 UPDATE afyadawa_private.enterprise_imports i SET removed_rows=i.removed_rows+x.n FROM(
  SELECT o.import_id,count(*)::integer n FROM pg_temp.inventory_delete_origins o JOIN pg_temp.inventory_delete_selection s ON s.id=o.product_id AND s.reason IS NULL GROUP BY o.import_id)x WHERE i.id=x.import_id;
 DELETE FROM stock_movements m USING pg_temp.inventory_delete_selection s WHERE m.pharmacy_id=_business AND m.product_id=s.id AND s.reason IS NULL;
 DELETE FROM inventory_batches b USING pg_temp.inventory_delete_selection s WHERE b.pharmacy_id=_business AND b.product_id=s.id AND s.reason IS NULL;
 DELETE FROM afyadawa_private.enterprise_product_codes c USING pg_temp.inventory_delete_selection s WHERE c.business_id=_business AND c.product_id=s.id AND s.reason IS NULL;
 DELETE FROM afyadawa_private.product_identifiers c USING pg_temp.inventory_delete_selection s WHERE c.pharmacy_id=_business AND c.product_id=s.id AND s.reason IS NULL;
 -- Drop only this copy's link. If it was the original, its surviving sibling
 -- copies in other branches keep a common source so transfers still match them.
 DELETE FROM afyadawa_private.product_branch_copies c USING pg_temp.inventory_delete_selection s WHERE c.business_id=_business AND c.product_id=s.id AND s.reason IS NULL;
 UPDATE afyadawa_private.product_branch_copies c SET source_product_id=n.root FROM(
  SELECT k.source_product_id old_root,(array_agg(k.product_id ORDER BY k.product_id))[1] root FROM afyadawa_private.product_branch_copies k
  JOIN pg_temp.inventory_delete_selection s ON s.id=k.source_product_id AND s.reason IS NULL GROUP BY k.source_product_id)n
  WHERE c.business_id=_business AND c.source_product_id=n.old_root;
 DELETE FROM products p USING pg_temp.inventory_delete_selection s WHERE p.pharmacy_id=_business AND p.id=s.id AND s.reason IS NULL;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_business,actor,'inventory_products_deleted','inventory_cleanup',job::text,result);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $function$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'schema'='public' AND f->>'name'='delete_inventory_products'
   THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
  FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
