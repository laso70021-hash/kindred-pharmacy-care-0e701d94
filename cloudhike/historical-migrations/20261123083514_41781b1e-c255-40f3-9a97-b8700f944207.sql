CREATE OR REPLACE FUNCTION public.can_access_branch(_pharmacy uuid, _branch uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy)
 AND (_branch IS NULL OR EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy))
 AND (public.is_platform_admin() OR public.is_pharmacy_owner(_pharmacy) OR EXISTS(
 SELECT 1 FROM pharmacy_memberships m WHERE m.pharmacy_id=_pharmacy AND m.user_id=auth.uid()
 AND coalesce(m.is_active,false) AND coalesce(m.employment_status,'active')<>'inactive'
 AND CASE WHEN cardinality(coalesce(m.branch_ids,'{}'::uuid[]))>0 THEN _branch=ANY(m.branch_ids)
 WHEN m.branch_id IS NOT NULL THEN _branch=m.branch_id ELSE true END));
$$;
REVOKE ALL ON FUNCTION public.can_access_branch(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_access_branch(uuid,uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.inventory_reservations(_pharmacy uuid, _branches uuid[] DEFAULT NULL)
RETURNS TABLE(product_id uuid, branch_id uuid, quantity bigint) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.user_belongs_to_pharmacy(_pharmacy) AND NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Inventory access denied'; END IF;
 IF _branches IS NOT NULL AND EXISTS(SELECT 1 FROM unnest(_branches) b WHERE NOT coalesce(public.can_access_branch(_pharmacy,b),false)) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
 RETURN QUERY SELECT i.product_id,t.from_branch_id,sum(coalesce(i.approved_qty,0))::bigint
 FROM stock_transfers t JOIN stock_transfer_items i ON i.transfer_id=t.id
 WHERE t.pharmacy_id=_pharmacy AND t.status='approved' AND public.can_access_branch(_pharmacy,t.from_branch_id)
 AND (_branches IS NULL OR t.from_branch_id=ANY(_branches)) GROUP BY i.product_id,t.from_branch_id;
END $$;
REVOKE ALL ON FUNCTION public.inventory_reservations(uuid,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.inventory_reservations(uuid,uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.correct_batch_stock(_pharmacy uuid,_batch uuid,_quantity integer,_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b inventory_batches%ROWTYPE; reserved bigint; other_stock bigint;
BEGIN
 IF NOT public.can_write_pharmacy(_pharmacy,ARRAY['manager','inventory_manager','pharmacist']::user_role[]) THEN RAISE EXCEPTION 'Stock correction is not permitted'; END IF;
 IF _quantity IS NULL OR _quantity<0 OR trim(coalesce(_reason,''))='' THEN RAISE EXCEPTION 'Non-negative quantity and a reason are required'; END IF;
 SELECT * INTO b FROM inventory_batches WHERE id=_batch AND pharmacy_id=_pharmacy;
 IF NOT FOUND OR NOT coalesce(public.can_access_branch(_pharmacy,b.branch_id),false) THEN RAISE EXCEPTION 'Batch access denied'; END IF;
 PERFORM 1 FROM products WHERE id=b.product_id FOR UPDATE;
 SELECT * INTO b FROM inventory_batches WHERE id=_batch FOR UPDATE;
 SELECT coalesce(sum(i.approved_qty),0) INTO reserved FROM stock_transfer_items i JOIN stock_transfers t ON t.id=i.transfer_id WHERE t.pharmacy_id=_pharmacy AND t.from_branch_id=b.branch_id AND t.status='approved' AND i.product_id=b.product_id;
 SELECT coalesce(sum(quantity),0) INTO other_stock FROM inventory_batches WHERE product_id=b.product_id AND branch_id=b.branch_id AND id<>_batch AND expiry_date>=current_date;
 IF b.expiry_date>=current_date AND other_stock+_quantity<reserved THEN RAISE EXCEPTION 'Stock is reserved for an approved transfer'; END IF;
 UPDATE inventory_batches SET quantity=_quantity,updated_at=now() WHERE id=_batch;
 INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,notes,created_by) VALUES(_pharmacy,b.product_id,_batch,'adjustment',_quantity-b.quantity,_reason,auth.uid());
END $$;

-- Use one product-row lock order for sales, approval, dispatch and correction.
DO $$ DECLARE definition text; BEGIN
 definition:=pg_get_functiondef('public.create_sale(uuid,uuid,jsonb,text,numeric,text)'::regprocedure);
 IF position('PERFORM 1 FROM products WHERE id=_p.id FOR UPDATE;' in definition)=0 THEN
 definition:=replace(definition,'IF NOT FOUND THEN RAISE EXCEPTION ''A product is not available''; END IF;', 'IF NOT FOUND THEN RAISE EXCEPTION ''A product is not available''; END IF; PERFORM 1 FROM products WHERE id=_p.id FOR UPDATE;');
 definition:=replace(definition,'SELECT coalesce(sum(quantity),0) INTO _stock FROM inventory_batches WHERE product_id=_p.id AND branch_id=_branch AND quantity>0 AND expiry_date>=current_date;', 'SELECT public.transfer_available_qty(_p.id,_branch,NULL) INTO _stock;');
 definition:=replace(definition,'FOR _it IN SELECT * FROM jsonb_array_elements(_items) LOOP','FOR _it IN SELECT * FROM jsonb_array_elements(_items) ORDER BY value->>''product_id'' LOOP');
 definition:=replace(definition,'IF _method NOT IN', 'IF NOT coalesce(public.can_access_branch(_pharmacy,_branch),false) THEN RAISE EXCEPTION ''Branch access denied''; END IF; IF _method NOT IN');
 EXECUTE definition;
 END IF;
 definition:=pg_get_functiondef('public.review_stock_transfer(uuid,text,uuid,jsonb,text)'::regprocedure);
 definition:=replace(definition,'PERFORM 1 FROM inventory_batches WHERE product_id=_i.product_id AND branch_id=_from_branch FOR UPDATE;', 'PERFORM 1 FROM products WHERE id=_i.product_id FOR UPDATE; PERFORM 1 FROM inventory_batches WHERE product_id=_i.product_id AND branch_id=_from_branch ORDER BY id FOR UPDATE;');
 EXECUTE definition;
 definition:=pg_get_functiondef('public.dispatch_stock_transfer(uuid,text)'::regprocedure);
 definition:=replace(definition,'WHERE transfer_id=_transfer AND coalesce(approved_qty,0)>0 LOOP','WHERE transfer_id=_transfer AND coalesce(approved_qty,0)>0 ORDER BY i.product_id LOOP');
 definition:=replace(definition,'_left := _i.approved_qty;', 'PERFORM 1 FROM products WHERE id=_i.product_id FOR UPDATE; _left := _i.approved_qty;');
 EXECUTE definition;
END $$;

-- RPCs own the stock ledger; browser requests cannot bypass it.
REVOKE INSERT,UPDATE,DELETE ON public.inventory_batches,public.stock_movements,public.sales,public.sale_items,public.sale_payments FROM authenticated;
CREATE POLICY product_delete_business_wide ON public.products AS RESTRICTIVE FOR DELETE TO authenticated USING(public.can_access_branch(pharmacy_id,NULL));