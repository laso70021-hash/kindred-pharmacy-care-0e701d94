-- PostgreSQL delivers NOTIFY only after commit. No customer, payment or product data
-- travels on this server-only channel; SSE consumers re-authorize before invalidating.
CREATE FUNCTION afyadawa_private.push_order_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE row_data jsonb; business uuid;BEGIN
 row_data:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
 IF TG_TABLE_NAME='wholesale_orders' THEN business:=(row_data->>'supplier_id')::uuid;
 ELSIF TG_TABLE_NAME IN ('wholesale_order_items','wholesale_order_views') THEN
  SELECT supplier_id INTO business FROM wholesale_orders WHERE id=(row_data->>'order_id')::uuid;
 ELSE business:=(row_data->>'pharmacy_id')::uuid; END IF;
 IF business IS NOT NULL THEN PERFORM pg_notify('afyadawa_order_changes',business::text);END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.push_order_change() FROM PUBLIC;
CREATE TRIGGER push_order_change AFTER INSERT OR UPDATE OR DELETE ON public.wholesale_orders FOR EACH ROW EXECUTE FUNCTION afyadawa_private.push_order_change();
CREATE TRIGGER push_order_change AFTER INSERT OR UPDATE OR DELETE ON public.wholesale_order_items FOR EACH ROW EXECUTE FUNCTION afyadawa_private.push_order_change();
CREATE TRIGGER push_order_change AFTER INSERT OR UPDATE OR DELETE ON afyadawa_private.supplier_pos_order_assignments FOR EACH ROW EXECUTE FUNCTION afyadawa_private.push_order_change();
CREATE TRIGGER push_order_change AFTER INSERT OR UPDATE OR DELETE ON afyadawa_private.wholesale_order_views FOR EACH ROW EXECUTE FUNCTION afyadawa_private.push_order_change();
CREATE TRIGGER push_order_change AFTER INSERT OR UPDATE OR DELETE ON public.employee_shifts FOR EACH ROW EXECUTE FUNCTION afyadawa_private.push_order_change();
CREATE TRIGGER push_order_change AFTER INSERT OR UPDATE OR DELETE ON public.pharmacy_memberships FOR EACH ROW EXECUTE FUNCTION afyadawa_private.push_order_change();
CREATE TRIGGER push_order_change AFTER INSERT OR UPDATE OR DELETE ON public.pharmacy_access_roles FOR EACH ROW EXECUTE FUNCTION afyadawa_private.push_order_change();
