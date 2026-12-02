-- Live stock valuation is authorized independently of cached inventory UI pages.
CREATE FUNCTION public.inventory_stock_value(_pharmacy uuid,_branch uuid DEFAULT NULL,_search text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE row_value jsonb; scope_ids uuid[]; branch_row record;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF _branch IS NOT NULL THEN
  PERFORM require_business_permission(_pharmacy,_branch,'inventory.view',false);
  PERFORM require_business_permission(_pharmacy,_branch,'prices.buying',false);
  PERFORM require_business_permission(_pharmacy,_branch,'reports.export',false);
  scope_ids:=ARRAY[_branch];
 ELSE
  PERFORM require_business_permission(_pharmacy,NULL,'inventory.organization',false);
  PERFORM require_business_permission(_pharmacy,NULL,'inventory.view',false);
  PERFORM require_business_permission(_pharmacy,NULL,'prices.buying',false);
  PERFORM require_business_permission(_pharmacy,NULL,'reports.export',false);
  FOR branch_row IN SELECT id FROM branches WHERE pharmacy_id=_pharmacy LOOP
   PERFORM require_business_permission(_pharmacy,branch_row.id,'inventory.view',false);
   PERFORM require_business_permission(_pharmacy,branch_row.id,'prices.buying',false);
   PERFORM require_business_permission(_pharmacy,branch_row.id,'reports.export',false);
  END LOOP;
  scope_ids:=ARRAY(SELECT id FROM branches WHERE pharmacy_id=_pharmacy);
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('product',p.name,'sku',p.sku,'branch',coalesce(br.name,'Unassigned'),'batch',b.batch_number,'expiry',b.expiry_date,'quantity',b.quantity,'unitCost',b.cost_per_unit,'value',b.quantity*b.cost_per_unit,'expired',b.expiry_date<current_date) ORDER BY p.name,br.name,b.expiry_date,b.id),'[]') INTO row_value
 FROM inventory_batches b JOIN products p ON p.id=b.product_id AND p.pharmacy_id=b.pharmacy_id
 LEFT JOIN branches br ON br.id=b.branch_id AND br.pharmacy_id=b.pharmacy_id
 WHERE b.pharmacy_id=_pharmacy AND (b.branch_id=ANY(scope_ids) OR (_branch IS NULL AND b.branch_id IS NULL)) AND b.quantity<>0
 AND (coalesce(_search,'')='' OR position(lower(left(_search,200)) in lower(concat_ws(' ',p.name,p.generic_name,p.sku)))>0);
 RETURN jsonb_build_object('asOf',now(),'rows',row_value,'currency','TZS','basis','Physical batch quantities at recorded batch cost; includes expired stock, shown separately. No current product cost substituted.');
END $$;
REVOKE ALL ON FUNCTION public.inventory_stock_value(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.inventory_stock_value(uuid,uuid,text) TO authenticated;

-- Explicit recipient authorization mirrors current procurement and price permissions.
CREATE FUNCTION afyadawa_private.order_recipient(_user uuid,_pharmacy uuid,_branch uuid,_price text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND owner_id=_user)
 OR EXISTS(SELECT 1 FROM pharmacy_memberships m JOIN pharmacy_access_roles r ON r.id=m.access_role_id AND r.pharmacy_id=m.pharmacy_id
 WHERE m.user_id=_user AND m.pharmacy_id=_pharmacy AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
 AND CASE WHEN _branch IS NULL THEN m.organization_access AND coalesce(cardinality(m.branch_ids),0)=0 AND m.branch_id IS NULL
 WHEN coalesce(cardinality(m.branch_ids),0)>0 THEN _branch=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN _branch=m.branch_id ELSE true END
 AND CASE WHEN _branch IS NOT NULL AND m.branch_permissions ? _branch::text THEN (m.branch_permissions->(_branch::text)) ?& ARRAY['procurement.view',_price]
 ELSE r.permissions @> ARRAY['procurement.view',_price] END);
$$;
REVOKE ALL ON FUNCTION afyadawa_private.order_recipient(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;

ALTER TABLE public.wholesale_orders ADD COLUMN revision integer NOT NULL DEFAULT 1;
CREATE FUNCTION public.bump_wholesale_revision() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN NEW.revision:=OLD.revision+1; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.bump_wholesale_revision() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER bump_wholesale_revision BEFORE UPDATE ON public.wholesale_orders FOR EACH ROW EXECUTE FUNCTION public.bump_wholesale_revision();
CREATE TABLE public.wholesale_order_reads (
 order_id uuid NOT NULL REFERENCES public.wholesale_orders(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 revision integer NOT NULL, seen_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(order_id,user_id)
);
ALTER TABLE public.wholesale_order_reads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wholesale_order_reads FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.wholesale_order_reads TO service_role;
CREATE FUNCTION public.wholesale_order_readers(_order uuid,_mark boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE o wholesale_orders; result jsonb;
BEGIN
 SELECT * INTO o FROM wholesale_orders WHERE id=_order;
 IF o.id IS NULL OR NOT ((has_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.view',false) AND has_business_permission(o.buyer_pharmacy_id,o.branch_id,'prices.buying',false)) OR (has_business_permission(o.supplier_id,NULL,'procurement.view',false) AND has_business_permission(o.supplier_id,NULL,'prices.selling',false))) THEN RAISE EXCEPTION 'Order access denied'; END IF;
 IF _mark THEN
  INSERT INTO wholesale_order_reads(order_id,user_id,revision) VALUES(o.id,auth.uid(),o.revision)
  ON CONFLICT(order_id,user_id) DO UPDATE SET revision=excluded.revision,seen_at=now();
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('name',coalesce(p.full_name,'Team member'),'seenAt',r.seen_at,'revision',r.revision,'current',r.revision=o.revision) ORDER BY r.seen_at DESC),'[]') INTO result
 FROM wholesale_order_reads r LEFT JOIN profiles p ON p.id=r.user_id WHERE r.order_id=o.id
 AND (afyadawa_private.order_recipient(r.user_id,o.buyer_pharmacy_id,o.branch_id,'prices.buying') OR afyadawa_private.order_recipient(r.user_id,o.supplier_id,NULL,'prices.selling') OR r.user_id=auth.uid());
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.wholesale_order_readers(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wholesale_order_readers(uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.trg_notify_wholesale() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE recipient record; note text;
BEGIN
 IF TG_OP='INSERT' THEN
  INSERT INTO wholesale_order_events(order_id,status,actor_id) VALUES(NEW.id,NEW.status,auth.uid());
 ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
  note:=coalesce(nullif(current_setting('app.order_note',true),''),NEW.supplier_note);
  INSERT INTO wholesale_order_events(order_id,status,actor_id,note) VALUES(NEW.id,NEW.status,auth.uid(),note);
 ELSE RETURN NEW;
 END IF;
 FOR recipient IN
  SELECT u.user_id,side.pharmacy_id FROM (VALUES(NEW.buyer_pharmacy_id,NEW.branch_id,'prices.buying'::text),(NEW.supplier_id,NULL::uuid,'prices.selling'::text)) side(pharmacy_id,branch_id,price)
  CROSS JOIN LATERAL (SELECT owner_id user_id FROM pharmacies WHERE id=side.pharmacy_id UNION SELECT user_id FROM pharmacy_memberships WHERE pharmacy_id=side.pharmacy_id) u
  WHERE afyadawa_private.order_recipient(u.user_id,side.pharmacy_id,side.branch_id,side.price)
 LOOP
  PERFORM notify_user(recipient.user_id,recipient.pharmacy_id,'info','Order '||NEW.order_number||' · '||replace(NEW.status,'_',' '),'Open the shared order to review quantities and its latest status.','/pharmacy?id='||recipient.pharmacy_id||'#orders');
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.trg_notify_wholesale() FROM PUBLIC,anon,authenticated;

CREATE TABLE public.restock_order_requests (
 user_id uuid NOT NULL REFERENCES auth.users(id),request_key uuid NOT NULL,payload jsonb NOT NULL,order_id uuid NOT NULL REFERENCES wholesale_orders(id),PRIMARY KEY(user_id,request_key)
);
ALTER TABLE public.restock_order_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.restock_order_requests FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.restock_order_requests TO service_role;
CREATE FUNCTION public.submit_restock_order(_buyer uuid,_supplier uuid,_branch uuid,_items jsonb,_note text,_target uuid,_revision integer,_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE o wholesale_orders; prior restock_order_requests; payload jsonb; item jsonb; p products; qty integer; existing wholesale_order_items; order_id uuid; recipient record;
BEGIN
 PERFORM require_business_permission(_buyer,_branch,'procurement.manage',true);
 PERFORM require_business_permission(_buyer,_branch,'procurement.view',false);
 PERFORM require_business_permission(_buyer,_branch,'prices.buying',false);
 IF auth.uid() IS NULL OR _key IS NULL OR _branch IS NULL THEN RAISE EXCEPTION 'Sign in and choose a receiving branch'; END IF;
 IF NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_buyer AND is_active) OR NOT can_access_branch(_buyer,_branch) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
 IF jsonb_typeof(_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_items) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Choose 1 to 500 products'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_items) i WHERE jsonb_typeof(i)<>'object' OR i-ARRAY['product_id','quantity','unit_price']<>'{}' OR coalesce(i->>'quantity','') !~ '^[1-9][0-9]{0,5}$' OR coalesce(i->>'unit_price','') !~ '^[0-9]+([.][0-9]{1,2})?$' OR try_uuid(i->>'product_id') IS NULL) THEN RAISE EXCEPTION 'Invalid product, quantity or price'; END IF;
 IF (SELECT count(DISTINCT i->>'product_id') FROM jsonb_array_elements(_items) i)<>jsonb_array_length(_items) THEN RAISE EXCEPTION 'Combine repeated products before submitting'; END IF;
 payload:=jsonb_build_object('buyer',_buyer,'supplier',_supplier,'branch',_branch,'items',_items,'note',_note,'target',_target,'revision',_revision);
 PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text||_key::text,0));
 SELECT * INTO prior FROM restock_order_requests WHERE user_id=auth.uid() AND request_key=_key;
 IF FOUND THEN
  IF prior.payload<>payload THEN RAISE EXCEPTION 'Request changed; use a new request key'; END IF;
  RETURN prior.order_id;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_supplier AND business_type='supplier' AND pharmacy_is_current(id)) THEN RAISE EXCEPTION 'Supplier unavailable'; END IF;
 IF _target IS NOT NULL THEN
  SELECT * INTO o FROM wholesale_orders WHERE id=_target FOR UPDATE;
  IF o.id IS NULL OR o.buyer_pharmacy_id<>_buyer OR o.supplier_id<>_supplier OR o.branch_id IS DISTINCT FROM _branch OR o.status<>'quote_requested' THEN RAISE EXCEPTION 'Only an unquoted order for this supplier and branch can be extended'; END IF;
  IF o.revision IS DISTINCT FROM _revision THEN RAISE EXCEPTION 'Order changed. Reload it before adding quantities'; END IF;
 END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(_items) ORDER BY value->>'product_id' LOOP
  SELECT * INTO p FROM products WHERE id=try_uuid(item->>'product_id') AND pharmacy_id=_supplier AND is_active IS NOT FALSE FOR SHARE;
  IF NOT FOUND OR p.selling_price IS NULL OR p.selling_price<0 OR p.selling_price<>(item->>'unit_price')::numeric THEN RAISE EXCEPTION 'Supplier price or product changed. Refresh the catalogue and review'; END IF;
 END LOOP;
 IF _target IS NULL THEN
  order_id:=request_wholesale_quote(_buyer,_supplier,_branch,_items,left(_note,500));
 ELSE
  order_id:=o.id;
  FOR item IN SELECT value FROM jsonb_array_elements(_items) LOOP
   SELECT * INTO p FROM products WHERE id=try_uuid(item->>'product_id');
   qty:=(item->>'quantity')::integer;
   SELECT * INTO existing FROM wholesale_order_items WHERE wholesale_order_items.order_id=o.id AND supplier_product_id=p.id FOR UPDATE;
   IF FOUND THEN
    IF existing.unit_price<>p.selling_price THEN RAISE EXCEPTION 'Existing order prices differ; request a new order'; END IF;
    UPDATE wholesale_order_items SET quantity=quantity+qty,total_price=(quantity+qty)*unit_price WHERE id=existing.id;
   ELSE
    INSERT INTO wholesale_order_items(order_id,supplier_product_id,product_name,quantity,unit_price,total_price) VALUES(o.id,p.id,p.name,qty,p.selling_price,qty*p.selling_price);
   END IF;
  END LOOP;
  UPDATE wholesale_orders SET total_amount=(SELECT sum(total_price) FROM wholesale_order_items i WHERE i.order_id=o.id) WHERE id=o.id;
  INSERT INTO wholesale_order_events(order_id,status,actor_id,note) VALUES(o.id,o.status,auth.uid(),'Products added to shared order. '||coalesce(left(_note,500),''));
  FOR recipient IN
   SELECT u.user_id,side.pharmacy_id FROM (VALUES(o.buyer_pharmacy_id,o.branch_id,'prices.buying'::text),(o.supplier_id,NULL::uuid,'prices.selling'::text)) side(pharmacy_id,branch_id,price)
   CROSS JOIN LATERAL (SELECT owner_id user_id FROM pharmacies WHERE id=side.pharmacy_id UNION SELECT user_id FROM pharmacy_memberships WHERE pharmacy_id=side.pharmacy_id) u
   WHERE afyadawa_private.order_recipient(u.user_id,side.pharmacy_id,side.branch_id,side.price)
  LOOP
   PERFORM notify_user(recipient.user_id,recipient.pharmacy_id,'info','Order '||o.order_number||' updated','Products and quantities were added. Open the shared order to review.','/pharmacy?id='||recipient.pharmacy_id||'#orders');
  END LOOP;
 END IF;
 INSERT INTO restock_order_requests VALUES(auth.uid(),_key,payload,order_id);
 RETURN order_id;
END $$;
REVOKE ALL ON FUNCTION public.submit_restock_order(uuid,uuid,uuid,jsonb,text,uuid,integer,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.submit_restock_order(uuid,uuid,uuid,jsonb,text,uuid,integer,uuid) TO authenticated;

CREATE FUNCTION public.wholesale_order_export(_order uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE o wholesale_orders;
BEGIN
 SELECT * INTO o FROM wholesale_orders WHERE id=_order;
 IF o.id IS NULL THEN RAISE EXCEPTION 'Order access denied'; END IF;
 IF has_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.view',false) AND has_business_permission(o.buyer_pharmacy_id,o.branch_id,'prices.buying',false) THEN
  PERFORM require_business_permission(o.buyer_pharmacy_id,o.branch_id,'reports.export',false);
 ELSIF has_business_permission(o.supplier_id,NULL,'procurement.view',false) AND has_business_permission(o.supplier_id,NULL,'prices.selling',false) THEN
  PERFORM require_business_permission(o.supplier_id,NULL,'reports.export',false);
 ELSE RAISE EXCEPTION 'Order access denied'; END IF;
 RETURN jsonb_build_object('buyer',(SELECT name FROM pharmacies WHERE id=o.buyer_pharmacy_id),'supplier',(SELECT name FROM pharmacies WHERE id=o.supplier_id),'branch',(SELECT name FROM branches WHERE id=o.branch_id),'reference',o.order_number,'status',o.status,'note',o.delivery_note,'items',(SELECT coalesce(jsonb_agg(jsonb_build_object('product_id',supplier_product_id,'name',product_name,'quantity',quantity,'unit_price',unit_price) ORDER BY created_at,id),'[]') FROM wholesale_order_items WHERE order_id=o.id));
END $$;
REVOKE ALL ON FUNCTION public.wholesale_order_export(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wholesale_order_export(uuid) TO authenticated;
