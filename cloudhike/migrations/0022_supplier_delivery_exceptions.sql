DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
DO $$ DECLARE definition text;BEGIN
 definition:=pg_get_functiondef('afyadawa_auth_impl.source_0433f40377a0b2394544(uuid,text,text)'::regprocedure);
 IF strpos(definition,'supplier_exception_order_lock')=0 THEN
 definition:=replace(definition,'SELECT * INTO j FROM public.delivery_jobs WHERE id=_job FOR UPDATE;','PERFORM 1 FROM wholesale_orders WHERE id=(SELECT wholesale_order_id FROM delivery_jobs WHERE id=_job) FOR UPDATE; /* supplier_exception_order_lock */ SELECT * INTO j FROM public.delivery_jobs WHERE id=_job FOR UPDATE;');
 IF strpos(definition,'supplier_exception_order_lock')=0 THEN RAISE EXCEPTION 'Review delivery exception locking before migration'; END IF;EXECUTE definition;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION afyadawa_private.supplier_delivery_exception_review() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');notice record;
BEGIN
 IF NEW.status IS NOT DISTINCT FROM OLD.status OR NEW.wholesale_order_id IS NULL OR NEW.status NOT IN ('failed','returning','returned') THEN RETURN NEW; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 UPDATE wholesale_order_allocations a SET quality_status='blocked',quality_note='Delivery '||NEW.tracking_number||' · '||NEW.status||' · '||coalesce(NEW.exception_reason,''),quality_reviewed_by=auth.uid(),quality_reviewed_at=now() FROM inventory_batches b WHERE a.order_id=NEW.wholesale_order_id AND b.id=a.source_batch_id AND b.branch_id=NEW.pickup_branch_id;
 FOR notice IN SELECT owner_id user_id,id pharmacy_id FROM pharmacies WHERE id IN (NEW.pharmacy_id,NEW.buyer_pharmacy_id) AND owner_id IS NOT NULL LOOP
  INSERT INTO notifications(user_id,pharmacy_id,kind,title,body,link) VALUES(notice.user_id,notice.pharmacy_id,'delivery','Delivery exception requires review',NEW.tracking_number||' · '||NEW.status||'. '||coalesce(NEW.exception_reason,''),'/pharmacy?id='||notice.pharmacy_id||'#resolution-center');
 END LOOP;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN NEW;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
DROP TRIGGER IF EXISTS supplier_delivery_exception_review ON delivery_jobs;
CREATE TRIGGER supplier_delivery_exception_review AFTER UPDATE OF status ON delivery_jobs FOR EACH ROW EXECUTE FUNCTION afyadawa_private.supplier_delivery_exception_review();

CREATE OR REPLACE FUNCTION afyadawa_private.quality_return_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.quality_status='approved' AND NEW.quality_status IS DISTINCT FROM OLD.quality_status AND EXISTS(SELECT 1 FROM delivery_jobs j JOIN inventory_batches b ON b.branch_id=j.pickup_branch_id AND b.id=NEW.source_batch_id WHERE j.wholesale_order_id=NEW.order_id AND j.collected_at IS NOT NULL AND j.status IN ('failed','returning')) THEN RAISE EXCEPTION 'Collected goods must be returned before a new quality approval'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS quality_return_guard ON wholesale_order_allocations;
CREATE TRIGGER quality_return_guard BEFORE UPDATE OF quality_status ON wholesale_order_allocations FOR EACH ROW EXECUTE FUNCTION afyadawa_private.quality_return_guard();
REVOKE ALL ON FUNCTION afyadawa_private.supplier_delivery_exception_review(),afyadawa_private.quality_return_guard() FROM PUBLIC;
