-- Native inventory includes newly created catalogue products at zero sellable stock.
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_03db37e1dce95b29624c(_pharmacy uuid, _branches uuid[] DEFAULT NULL::uuid[], _catalogue boolean DEFAULT false, _from integer DEFAULT 0, _to integer DEFAULT 999)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE buying boolean; selling boolean; b uuid;
BEGIN
 IF auth.uid() IS NULL OR _from<0 OR _to<_from OR _to-_from>999 THEN RAISE EXCEPTION 'Invalid inventory request'; END IF;
 IF _catalogue THEN
  IF NOT has_any_business_permission(_pharmacy,'products.catalogue') THEN RAISE EXCEPTION 'Catalogue access denied'; END IF;
  buying:=has_business_permission(_pharmacy,NULL,'prices.buying'); selling:=has_business_permission(_pharmacy,NULL,'prices.selling');
 ELSIF _branches IS NULL THEN
  PERFORM require_business_permission(_pharmacy,NULL,'inventory.organization',false);
  buying:=has_business_permission(_pharmacy,NULL,'prices.buying'); selling:=has_business_permission(_pharmacy,NULL,'prices.selling');
 ELSE
  IF cardinality(_branches)=0 THEN RETURN; END IF;
  buying:=true; selling:=true;
  FOREACH b IN ARRAY _branches LOOP
   PERFORM require_business_permission(_pharmacy,b,'inventory.view',false);
   PERFORM require_business_permission(_pharmacy,b,'products.view',false);
   buying:=buying AND has_business_permission(_pharmacy,b,'prices.buying'); selling:=selling AND has_business_permission(_pharmacy,b,'prices.selling');
  END LOOP;
 END IF;
 RETURN QUERY SELECT to_jsonb(p)||jsonb_build_object('cost_price',CASE WHEN buying THEN p.cost_price ELSE NULL END,'selling_price',CASE WHEN selling THEN p.selling_price ELSE NULL END,'categories',jsonb_build_object('name',c.name))
 FROM products p LEFT JOIN categories c ON c.id=p.category_id AND c.pharmacy_id=p.pharmacy_id
 WHERE p.pharmacy_id=_pharmacy AND (_catalogue OR NOT EXISTS(SELECT 1 FROM inventory_batches existing_batch WHERE existing_batch.product_id=p.id AND existing_batch.pharmacy_id=_pharmacy) OR EXISTS(SELECT 1 FROM inventory_batches ib WHERE ib.product_id=p.id AND ib.pharmacy_id=_pharmacy AND (_branches IS NULL OR ib.branch_id=ANY(_branches)) AND has_business_permission(_pharmacy,ib.branch_id,'inventory.view')))
 ORDER BY p.name,p.id OFFSET _from LIMIT least(_to-_from+1,1000);
END $function$
;
CREATE OR REPLACE FUNCTION public.workspace_products(_pharmacy uuid, _branches uuid[] DEFAULT NULL::uuid[], _catalogue boolean DEFAULT false, _from integer DEFAULT 0, _to integer DEFAULT 999) RETURNS SETOF jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO public,pg_temp AS $afya_scope$
DECLARE prior_flag text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); 
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  BEGIN
    RETURN QUERY SELECT * FROM afyadawa_auth_impl.source_03db37e1dce95b29624c($1,$2,$3,$4,$5);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.rpc_definer',prior_flag,true);
  RETURN;
END $afya_scope$;;