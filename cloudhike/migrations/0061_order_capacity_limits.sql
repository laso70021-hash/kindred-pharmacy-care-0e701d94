-- New orders may only promise currently orderable stock. Open orders consume
-- order capacity until cancelled/rejected or physically allocated on confirmation.
CREATE FUNCTION afyadawa_private.orderable_stock(_product uuid,_exclude_order uuid DEFAULT NULL) RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE physical bigint; promised bigint; supplier uuid;
BEGIN
 SELECT pharmacy_id INTO supplier FROM products WHERE id=_product AND is_active AND merged_into IS NULL;
 IF supplier IS NULL THEN RETURN 0; END IF;
 SELECT coalesce(sum(transfer_available_qty(_product,id,NULL)),0) INTO physical FROM branches WHERE pharmacy_id=supplier AND is_active;
 SELECT coalesce(sum(i.quantity),0) INTO promised FROM wholesale_order_items i JOIN wholesale_orders o ON o.id=i.order_id
 WHERE i.supplier_product_id=_product AND o.supplier_id=supplier AND o.status IN ('quote_requested','quoted','payment_submitted') AND o.id IS DISTINCT FROM _exclude_order;
 RETURN greatest(0,physical-promised)::integer;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.orderable_stock(uuid,uuid) FROM PUBLIC;
CREATE INDEX wholesale_pending_capacity ON wholesale_orders(supplier_id,id) WHERE status IN ('quote_requested','quoted','payment_submitted');

CREATE FUNCTION afyadawa_private.serialize_supplier_order() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('supplier-order-capacity:'||NEW.supplier_id::text,481)); RETURN NEW;
END $$;
CREATE TRIGGER serialize_supplier_order BEFORE INSERT ON wholesale_orders FOR EACH ROW EXECUTE FUNCTION afyadawa_private.serialize_supplier_order();
CREATE FUNCTION afyadawa_private.guard_order_capacity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); o wholesale_orders; p products; capacity integer; own_quantity bigint;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO o FROM wholesale_orders WHERE id=NEW.order_id;
 IF o.status NOT IN ('quote_requested','quoted','payment_submitted') THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('supplier-order-capacity:'||o.supplier_id::text,481));
 SELECT * INTO p FROM products WHERE id=NEW.supplier_product_id AND pharmacy_id=o.supplier_id AND is_active AND merged_into IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Choose an active product from the selected supplier'; END IF;
 capacity:=afyadawa_private.orderable_stock(p.id,o.id);
 SELECT coalesce(sum(quantity),0) INTO own_quantity FROM wholesale_order_items WHERE order_id=o.id AND supplier_product_id=p.id AND id IS DISTINCT FROM NEW.id;
 IF coalesce(NEW.quantity,0)<1 OR own_quantity+NEW.quantity>capacity THEN
  RAISE EXCEPTION '%: requested %, but only % available for a new order after existing orders and reservations. Reduce the quantity or choose another supplier.',p.name,own_quantity+coalesce(NEW.quantity,0),capacity USING ERRCODE='23514';
 END IF;
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN NEW;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
CREATE TRIGGER zz_order_item_capacity BEFORE INSERT OR UPDATE OF quantity,supplier_product_id ON wholesale_order_items FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_order_capacity();
REVOKE ALL ON FUNCTION afyadawa_private.serialize_supplier_order(),afyadawa_private.guard_order_capacity() FROM PUBLIC;

-- Preserve catalogue authorization and masking; change only its stock measure.
DO $$ DECLARE definition text; needle text; BEGIN
 SELECT pg_get_functiondef('afyadawa_auth_impl.source_a2f4992a021a2a2b6480()'::regprocedure) INTO definition;
 needle:='COALESCE((SELECT sum(public.transfer_available_qty(p.id,sb.id,null)) FROM public.branches sb WHERE sb.pharmacy_id=p.pharmacy_id AND sb.is_active),0)';
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Review supplier catalogue stock expression'; END IF;
 EXECUTE replace(definition,needle,'afyadawa_private.orderable_stock(p.id,NULL)::bigint');
 SELECT pg_get_functiondef('afyadawa_auth_impl.source_d4203c4d47ef6dc801f5(uuid,uuid)'::regprocedure) INTO definition;
 needle:='coalesce((select sum(public.transfer_available_qty(p.id,b.id,null)) from public.branches b where b.pharmacy_id=s.id and b.is_active),0)::bigint';
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Review scoped supplier catalogue stock expression'; END IF;
 EXECUTE replace(definition,needle,'afyadawa_private.orderable_stock(p.id,NULL)::bigint');
 -- Supplier-authored offers validate products before inserting their parent.
 -- Take the same supplier lock before those product locks to avoid inversion.
 SELECT pg_get_functiondef('public.create_supplier_customer_order(uuid,uuid,uuid,jsonb,text,uuid)'::regprocedure) INTO definition;
 needle:=' FOR item IN SELECT * FROM jsonb_array_elements(_items) LOOP';
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Review supplier offer product lock order'; END IF;
 EXECUTE replace(definition,needle,' PERFORM pg_advisory_xact_lock(hashtextextended(''supplier-order-capacity:''||_supplier::text,481));'||chr(10)||needle);
END $$;
