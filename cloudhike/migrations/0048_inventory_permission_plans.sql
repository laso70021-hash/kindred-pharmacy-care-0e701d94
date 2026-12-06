-- Resolve the same permissions once per branch instead of once per inventory row.
-- No tenant rows, policies, grants or transaction paths are changed.
CREATE OR REPLACE FUNCTION public.workspace_products(_pharmacy uuid,_branches uuid[] DEFAULT NULL,_catalogue boolean DEFAULT false,_from integer DEFAULT 0,_to integer DEFAULT 999)
RETURNS SETOF jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO public,pg_temp AS $$
DECLARE buying boolean; selling boolean; b uuid; allowed uuid[]; prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF auth.uid() IS NULL OR _from<0 OR _to<_from OR _to-_from>999 THEN RAISE EXCEPTION 'Invalid inventory request'; END IF;
 IF _catalogue THEN
  IF NOT has_any_business_permission(_pharmacy,'products.catalogue') THEN RAISE EXCEPTION 'Catalogue access denied'; END IF;
  buying:=has_business_permission(_pharmacy,NULL,'prices.buying'); selling:=has_business_permission(_pharmacy,NULL,'prices.selling');
 ELSIF _branches IS NULL THEN
  PERFORM require_business_permission(_pharmacy,NULL,'inventory.organization',false);
  buying:=has_business_permission(_pharmacy,NULL,'prices.buying'); selling:=has_business_permission(_pharmacy,NULL,'prices.selling');
 ELSE
  IF cardinality(_branches)=0 THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN; END IF;
  buying:=true; selling:=true;
  FOREACH b IN ARRAY _branches LOOP
   PERFORM require_business_permission(_pharmacy,b,'inventory.view',false);
   PERFORM require_business_permission(_pharmacy,b,'products.view',false);
   buying:=buying AND has_business_permission(_pharmacy,b,'prices.buying'); selling:=selling AND has_business_permission(_pharmacy,b,'prices.selling');
  END LOOP;
 END IF;
 IF NOT _catalogue THEN
  SELECT coalesce(array_agg(br.id),'{}'::uuid[]) INTO allowed FROM branches br
  WHERE br.pharmacy_id=_pharmacy AND (_branches IS NULL OR br.id=ANY(_branches)) AND has_business_permission(_pharmacy,br.id,'inventory.view');
 END IF;
 RETURN QUERY SELECT to_jsonb(p)||jsonb_build_object('cost_price',CASE WHEN buying THEN p.cost_price ELSE NULL END,'selling_price',CASE WHEN selling THEN p.selling_price ELSE NULL END,'categories',jsonb_build_object('name',c.name))
 FROM products p LEFT JOIN categories c ON c.id=p.category_id AND c.pharmacy_id=p.pharmacy_id
 WHERE p.pharmacy_id=_pharmacy AND (_catalogue OR NOT EXISTS(SELECT 1 FROM inventory_batches existing_batch WHERE existing_batch.product_id=p.id AND existing_batch.pharmacy_id=_pharmacy) OR EXISTS(SELECT 1 FROM inventory_batches ib WHERE ib.product_id=p.id AND ib.pharmacy_id=_pharmacy AND ib.branch_id=ANY(allowed)))
 ORDER BY p.name,p.id OFFSET _from LIMIT least(_to-_from+1,1000);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.workspace_batches(_pharmacy uuid,_branches uuid[] DEFAULT NULL,_from integer DEFAULT 0,_to integer DEFAULT 999)
RETURNS SETOF jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO public,pg_temp AS $$
DECLARE b uuid; prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF auth.uid() IS NULL OR _from<0 OR _to<_from OR _to-_from>999 THEN RAISE EXCEPTION 'Invalid inventory request'; END IF;
 IF _branches IS NULL THEN PERFORM require_business_permission(_pharmacy,NULL,'inventory.organization',false);
 ELSE
  IF cardinality(_branches)=0 THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN; END IF;
  FOREACH b IN ARRAY _branches LOOP PERFORM require_business_permission(_pharmacy,b,'inventory.view',false); END LOOP;
 END IF;
 RETURN QUERY WITH permissions AS MATERIALIZED (
  SELECT br.id,has_business_permission(_pharmacy,br.id,'inventory.view') inventory,
   has_business_permission(_pharmacy,br.id,'prices.buying') buying,has_business_permission(_pharmacy,br.id,'prices.selling') selling
  FROM branches br WHERE br.pharmacy_id=_pharmacy AND (_branches IS NULL OR br.id=ANY(_branches))
 ) SELECT to_jsonb(ib)||jsonb_build_object('cost_per_unit',CASE WHEN perm.buying THEN ib.cost_per_unit ELSE NULL END,'products',jsonb_build_object('name',p.name,'strength',p.strength,'dosage_form',p.dosage_form,'min_stock_level',p.min_stock_level,'selling_price',CASE WHEN perm.selling THEN p.selling_price ELSE NULL END),'branches',jsonb_build_object('name',br.name))
 FROM inventory_batches ib JOIN products p ON p.id=ib.product_id AND p.pharmacy_id=ib.pharmacy_id JOIN branches br ON br.id=ib.branch_id AND br.pharmacy_id=ib.pharmacy_id
 JOIN permissions perm ON perm.id=ib.branch_id AND perm.inventory
 WHERE ib.pharmacy_id=_pharmacy AND (_branches IS NULL OR ib.branch_id=ANY(_branches))
 ORDER BY ib.expiry_date,ib.id OFFSET _from LIMIT least(_to-_from+1,1000);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'schema'='public' AND f->>'name' IN ('workspace_products','workspace_batches') THEN
 f||jsonb_build_object('definition',pg_get_functiondef(p.oid)) ELSE f END)
 FROM jsonb_array_elements(document->'functions') f LEFT JOIN pg_proc p ON p.pronamespace='public'::regnamespace AND p.proname=f->>'name' AND p.proname IN ('workspace_products','workspace_batches')))
WHERE singleton;
