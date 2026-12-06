-- CloudHike-native transactional receiving: exact matching and buyer selling prices.
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment='development') THEN RAISE EXCEPTION 'Verified CloudHike development target required'; END IF; END $$;
CREATE TABLE afyadawa_private.receiving_price_reviews(
 order_id uuid PRIMARY KEY REFERENCES public.wholesale_orders(id),
 actor_id uuid NOT NULL REFERENCES auth.users(id),review jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE afyadawa_private.receiving_price_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_private.receiving_price_reviews FROM PUBLIC;

CREATE FUNCTION afyadawa_private.receiving_product_match(_buyer uuid,_source uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE sp products; matches uuid[];
BEGIN
 SELECT * INTO sp FROM products WHERE id=_source;
 IF NOT FOUND THEN RAISE EXCEPTION 'Source product not found'; END IF;
 SELECT array_agg(id ORDER BY id) INTO matches FROM products
 WHERE pharmacy_id=_buyer AND lower(name)=lower(sp.name)
 AND lower(coalesce(strength,''))=lower(coalesce(sp.strength,''))
 AND lower(coalesce(dosage_form,''))=lower(coalesce(sp.dosage_form,''))
 AND lower(coalesce(unit_of_measurement,''))=lower(coalesce(sp.unit_of_measurement,''))
 AND lower(coalesce(packaging,''))=lower(coalesce(sp.packaging,''));
 IF cardinality(matches)>1 THEN RAISE EXCEPTION 'Multiple inventory products match this medicine, strength and pack. Resolve the duplicate identity before receiving.'; END IF;
 RETURN matches[1];
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.receiving_product_match(uuid,uuid) FROM PUBLIC;

CREATE FUNCTION public.order_receiving_products(_order uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE o wholesale_orders; item record; sp products; bp products; match_id uuid; result jsonb:='[]'; prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 IF auth.uid() IS NULL OR NOT afyadawa_private.order_case_access(_order,'buyer',true) THEN RAISE EXCEPTION 'Receiving-branch permission required' USING errcode='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO STRICT o FROM wholesale_orders WHERE id=_order;
 FOR item IN SELECT * FROM wholesale_order_items WHERE order_id=_order ORDER BY id LOOP
  SELECT * INTO STRICT sp FROM products WHERE id=item.supplier_product_id AND pharmacy_id=o.supplier_id;
  match_id:=afyadawa_private.receiving_product_match(o.buyer_pharmacy_id,sp.id);
  bp:=NULL; IF match_id IS NOT NULL THEN SELECT * INTO bp FROM products WHERE id=match_id; END IF;
  result:=result||jsonb_build_array(jsonb_build_object('item_id',item.id,'product_id',match_id,'name',coalesce(bp.name,sp.name),'generic_name',coalesce(bp.generic_name,sp.generic_name,''),'strength',coalesce(bp.strength,sp.strength,''),'dosage_form',coalesce(bp.dosage_form,sp.dosage_form,''),'unit',coalesce(bp.unit_of_measurement,sp.unit_of_measurement,''),'packaging',coalesce(bp.packaging,sp.packaging,''),'selling_price',CASE WHEN match_id IS NULL THEN NULL ELSE bp.selling_price END,'is_new',match_id IS NULL,'can_set_price',match_id IS NULL OR has_business_permission(o.buyer_pharmacy_id,o.branch_id,'products.edit',true)));
 END LOOP;
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
REVOKE ALL ON FUNCTION public.order_receiving_products(uuid) FROM PUBLIC;

ALTER FUNCTION public.confirm_order_receipt(uuid,jsonb,text) SET SCHEMA afyadawa_private;
ALTER FUNCTION afyadawa_private.confirm_order_receipt(uuid,jsonb,text) RENAME TO confirm_order_receipt_core;
REVOKE ALL ON FUNCTION afyadawa_private.confirm_order_receipt_core(uuid,jsonb,text) FROM PUBLIC;

CREATE FUNCTION public.receive_order_products(_order uuid,_review jsonb,_note text DEFAULT '')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE o wholesale_orders; item record; sp products; match_id uuid; price numeric; decision jsonb; normalized jsonb; old_review jsonb; clean jsonb; prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 IF auth.uid() IS NULL OR NOT afyadawa_private.order_case_access(_order,'buyer',true) THEN RAISE EXCEPTION 'Receiving-branch permission required' USING errcode='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO STRICT o FROM wholesale_orders WHERE id=_order FOR UPDATE;
 IF jsonb_typeof(_review) IS DISTINCT FROM 'array' OR jsonb_array_length(_review)=0 THEN RAISE EXCEPTION 'Review every ordered product'; END IF;
 SELECT jsonb_agg(v ORDER BY v->>'item_id') INTO normalized FROM jsonb_array_elements(_review) v;
 SELECT review INTO old_review FROM afyadawa_private.receiving_price_reviews WHERE order_id=_order;
 IF FOUND THEN
  IF old_review<>normalized THEN RAISE EXCEPTION 'This order was already received with a different review'; END IF;
  PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN;
 END IF;
 IF o.status='completed' THEN RAISE EXCEPTION 'This order has already been received'; END IF;
 IF o.status<>'delivered' THEN RAISE EXCEPTION 'Supplier must mark the order delivered before receiving'; END IF;
 IF jsonb_array_length(_review)<>(SELECT count(*) FROM wholesale_order_items WHERE order_id=_order)
 OR (SELECT count(DISTINCT v->>'item_id') FROM jsonb_array_elements(_review)v)<>jsonb_array_length(_review)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(_review)v WHERE v-ARRAY['item_id','condition','selling_price']<>'{}'::jsonb OR v->>'condition' IS DISTINCT FROM 'good' OR NOT EXISTS(SELECT 1 FROM wholesale_order_items i WHERE i.order_id=_order AND i.id::text=v->>'item_id')) THEN RAISE EXCEPTION 'Review every original product once; report any delivery problems separately'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('receiving-products:'||o.buyer_pharmacy_id::text,0));
 FOR item IN SELECT * FROM wholesale_order_items WHERE order_id=_order ORDER BY id LOOP
  SELECT * INTO STRICT sp FROM products WHERE id=item.supplier_product_id AND pharmacy_id=o.supplier_id FOR SHARE;
  match_id:=afyadawa_private.receiving_product_match(o.buyer_pharmacy_id,sp.id);
  SELECT v INTO decision FROM jsonb_array_elements(_review)v WHERE v->>'item_id'=item.id::text;
  price:=NULL;
  IF decision ? 'selling_price' AND decision->'selling_price'<>'null'::jsonb THEN
   IF jsonb_typeof(decision->'selling_price')<>'number' THEN RAISE EXCEPTION 'Selling price must be numeric'; END IF;
   price:=(decision->>'selling_price')::numeric;
   IF price<=0 OR price>999999999999.99 OR price<>round(price,2) THEN RAISE EXCEPTION 'Enter a positive selling price with at most two decimal places'; END IF;
  END IF;
  IF match_id IS NULL AND price IS NULL THEN RAISE EXCEPTION 'Set the selling price for every product new to your inventory'; END IF;
  IF match_id IS NOT NULL AND price IS NOT NULL AND price IS DISTINCT FROM (SELECT selling_price FROM products WHERE id=match_id) AND NOT has_business_permission(o.buyer_pharmacy_id,o.branch_id,'products.edit',true) THEN RAISE EXCEPTION 'Product editing permission required to change an existing selling price' USING errcode='42501'; END IF;
 END LOOP;
 SELECT jsonb_agg(jsonb_build_object('item_id',v->>'item_id','condition','good')) INTO clean FROM jsonb_array_elements(_review)v;
 PERFORM afyadawa_private.confirm_order_receipt_core(_order,clean,_note);
 FOR item IN SELECT * FROM wholesale_order_items WHERE order_id=_order ORDER BY id LOOP
  match_id:=afyadawa_private.receiving_product_match(o.buyer_pharmacy_id,item.supplier_product_id);
  SELECT v INTO decision FROM jsonb_array_elements(_review)v WHERE v->>'item_id'=item.id::text;
  IF decision ? 'selling_price' AND decision->'selling_price'<>'null'::jsonb THEN UPDATE products SET selling_price=(decision->>'selling_price')::numeric WHERE id=match_id AND pharmacy_id=o.buyer_pharmacy_id; END IF;
 END LOOP;
 INSERT INTO afyadawa_private.receiving_price_reviews(order_id,actor_id,review) VALUES(_order,auth.uid(),normalized);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
REVOKE ALL ON FUNCTION public.receive_order_products(uuid,jsonb,text) FROM PUBLIC;

-- Compatibility calls still require explicit prices for new products.
CREATE FUNCTION public.confirm_order_receipt(_order uuid,_review jsonb,_note text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public,pg_temp AS $$ SELECT public.receive_order_products(_order,_review,_note) $$;
REVOKE ALL ON FUNCTION public.confirm_order_receipt(uuid,jsonb,text) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions')f WHERE f->>'name' NOT IN ('order_receiving_products','receive_order_products','confirm_order_receipt'))||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('order_receiving_products','receive_order_products','confirm_order_receipt'))) WHERE singleton;
