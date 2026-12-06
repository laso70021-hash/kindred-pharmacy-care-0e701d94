-- CloudHike: receiving permission does not imply permission to view/change retail prices.
ALTER FUNCTION public.order_receiving_products(uuid) SET SCHEMA afyadawa_private;
ALTER FUNCTION afyadawa_private.order_receiving_products(uuid) RENAME TO receiving_products_core;
REVOKE ALL ON FUNCTION afyadawa_private.receiving_products_core(uuid) FROM PUBLIC;
CREATE FUNCTION public.order_receiving_products(_order uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb; o wholesale_orders; see_price boolean; edit_price boolean; prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 result:=afyadawa_private.receiving_products_core(_order);
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO STRICT o FROM wholesale_orders WHERE id=_order;
 see_price:=has_business_permission(o.buyer_pharmacy_id,o.branch_id,'prices.selling',false);
 edit_price:=see_price AND has_business_permission(o.buyer_pharmacy_id,o.branch_id,'products.edit',true);
 SELECT coalesce(jsonb_agg(v||jsonb_build_object('selling_price',CASE WHEN see_price THEN v->'selling_price' ELSE 'null'::jsonb END,'can_set_price',edit_price)),'[]') INTO result FROM jsonb_array_elements(result)v;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.order_receiving_products(uuid) FROM PUBLIC;
ALTER FUNCTION public.receive_order_products(uuid,jsonb,text) SET SCHEMA afyadawa_private;
ALTER FUNCTION afyadawa_private.receive_order_products(uuid,jsonb,text) RENAME TO receive_priced_products_core;
REVOKE ALL ON FUNCTION afyadawa_private.receive_priced_products_core(uuid,jsonb,text) FROM PUBLIC;
CREATE FUNCTION public.receive_order_products(_order uuid,_review jsonb,_note text DEFAULT '') RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE o wholesale_orders; i record; prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 IF auth.uid() IS NULL OR NOT afyadawa_private.order_case_access(_order,'buyer',true) THEN RAISE EXCEPTION 'Receiving-branch permission required' USING errcode='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO STRICT o FROM wholesale_orders WHERE id=_order;
 FOR i IN SELECT * FROM wholesale_order_items WHERE order_id=_order LOOP
  IF (afyadawa_private.receiving_product_match(o.buyer_pharmacy_id,i.supplier_product_id) IS NULL
      OR EXISTS(SELECT 1 FROM jsonb_array_elements(_review)v WHERE v->>'item_id'=i.id::text AND v ? 'selling_price' AND v->'selling_price'<>'null'::jsonb))
     AND (NOT has_business_permission(o.buyer_pharmacy_id,o.branch_id,'prices.selling',false)
       OR NOT has_business_permission(o.buyer_pharmacy_id,o.branch_id,'products.edit',true)) THEN
   RAISE EXCEPTION 'Product editing and selling-price access are required to set receiving prices' USING errcode='42501';
  END IF;
 END LOOP;
 PERFORM afyadawa_private.receive_priced_products_core(_order,_review,_note);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.receive_order_products(uuid,jsonb,text) FROM PUBLIC;
