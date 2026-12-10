-- The shared order owns cancellation. Payment history remains append-only and
-- cancellation never fabricates a refund or allows the issued invoice to be edited.
CREATE FUNCTION afyadawa_private.guard_canonical_supplier_invoice() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE m afyadawa_private.supplier_manual_sales;o wholesale_orders;expected text;
BEGIN
 SELECT * INTO m FROM afyadawa_private.supplier_manual_sales WHERE invoice_id=OLD.id;
 IF NOT FOUND THEN IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF; END IF;
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'An issued supplier invoice and its payment history cannot be deleted'; END IF;
 IF (to_jsonb(NEW)-ARRAY['status','updated_at']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','updated_at']) THEN RAISE EXCEPTION 'Issued supplier invoice amounts, products and customer are immutable; use the shared order review workflow'; END IF;
 SELECT * INTO o FROM wholesale_orders WHERE id=m.order_id;
 expected:=CASE WHEN o.status IN ('cancelled','rejected') THEN 'cancelled' WHEN coalesce((SELECT sum(amount) FROM afyadawa_private.supplier_invoice_payments WHERE order_id=o.id),0)>=NEW.total THEN 'paid' ELSE 'issued' END;
 IF NEW.status<>expected THEN RAISE EXCEPTION 'Invoice status is computed from the shared order and its recorded payments'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER canonical_supplier_invoice BEFORE UPDATE OR DELETE ON public.business_documents FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_canonical_supplier_invoice();
REVOKE ALL ON FUNCTION afyadawa_private.guard_canonical_supplier_invoice() FROM PUBLIC;

CREATE FUNCTION afyadawa_private.sync_supplier_invoice_cancellation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');invoice_prior text:=coalesce(current_setting('afyadawa.invoice_cancellation',true),'');invoice uuid;
BEGIN
 IF NEW.status IS NOT DISTINCT FROM OLD.status OR NEW.status NOT IN ('cancelled','rejected') THEN RETURN NEW; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT invoice_id INTO invoice FROM afyadawa_private.supplier_manual_sales WHERE order_id=NEW.id;
 IF invoice IS NOT NULL THEN
  PERFORM set_config('afyadawa.invoice_cancellation',invoice::text,true);
  UPDATE business_documents SET status='cancelled' WHERE id=invoice;
 END IF;
 PERFORM set_config('afyadawa.invoice_cancellation',invoice_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN NEW;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.invoice_cancellation',invoice_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
CREATE TRIGGER sync_supplier_invoice_cancellation AFTER UPDATE OF status ON public.wholesale_orders FOR EACH ROW EXECUTE FUNCTION afyadawa_private.sync_supplier_invoice_cancellation();
REVOKE ALL ON FUNCTION afyadawa_private.sync_supplier_invoice_cancellation() FROM PUBLIC;
DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('afyadawa_private.guard_supplier_document_type()'::regprocedure) INTO d;
 EXECUTE replace(d,'BEGIN','BEGIN'||chr(10)||' IF TG_OP=''UPDATE'' AND current_setting(''afyadawa.rpc_definer'',true)=''on'' AND current_setting(''afyadawa.invoice_cancellation'',true)=NEW.id::text AND NEW.status=''cancelled'' AND (to_jsonb(NEW)-ARRAY[''status'',''updated_at'']) IS NOT DISTINCT FROM (to_jsonb(OLD)-ARRAY[''status'',''updated_at'']) AND EXISTS(SELECT 1 FROM afyadawa_private.supplier_manual_sales m JOIN wholesale_orders o ON o.id=m.order_id WHERE m.invoice_id=NEW.id AND o.status IN (''cancelled'',''rejected'')) THEN RETURN NEW; END IF;');
END $$;
