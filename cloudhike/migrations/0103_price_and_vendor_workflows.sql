-- Keep the effective reversal time instead of retroactively hiding receipts.
CREATE TABLE afyadawa_private.receipt_reversals(receipt_id uuid PRIMARY KEY REFERENCES afyadawa_private.purchasing_receipts,pharmacy_id uuid NOT NULL,branch_id uuid NOT NULL,occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),actor_id uuid,note text);
ALTER TABLE afyadawa_private.receipt_reversals ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.receipt_reversals FORCE ROW LEVEL SECURITY;
CREATE POLICY native_only ON afyadawa_private.receipt_reversals FOR ALL USING(current_setting('afyadawa.rpc_definer',true)='on') WITH CHECK(current_setting('afyadawa.rpc_definer',true)='on');
REVOKE ALL ON afyadawa_private.receipt_reversals FROM PUBLIC;
CREATE FUNCTION afyadawa_private.capture_receipt_reversal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');BEGIN
 IF OLD.status='posted' AND NEW.status='reversed' THEN PERFORM set_config('afyadawa.rpc_definer','on',true);INSERT INTO afyadawa_private.receipt_reversals(receipt_id,pharmacy_id,branch_id,actor_id,note)VALUES(NEW.id,NEW.pharmacy_id,NEW.branch_id,auth.uid(),NEW.reversal_note);PERFORM set_config('afyadawa.rpc_definer',prior,true);END IF;RETURN NEW;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;
REVOKE ALL ON FUNCTION afyadawa_private.capture_receipt_reversal() FROM PUBLIC;
CREATE TRIGGER receipt_reversal_history AFTER UPDATE ON afyadawa_private.purchasing_receipts FOR EACH ROW EXECUTE FUNCTION afyadawa_private.capture_receipt_reversal();
CREATE FUNCTION public.update_workspace_prices(_pharmacy uuid,_product uuid,_expected jsonb,_prices jsonb,_reason text,_request uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');p products;cached afyadawa_private.workspace_review_requests;payload jsonb;actual jsonb;cost numeric;retail numeric;wholesale numeric;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);PERFORM afyadawa_private.history_scope(_pharmacy,NULL,'inventory.view');PERFORM require_business_permission(_pharmacy,NULL,'products.edit',true);PERFORM require_business_permission(_pharmacy,NULL,'prices.buying',false);PERFORM require_business_permission(_pharmacy,NULL,'prices.selling',false);
 IF _request IS NULL OR jsonb_typeof(_prices) IS DISTINCT FROM 'object' OR jsonb_typeof(_expected) IS DISTINCT FROM 'object' OR length(trim(coalesce(_reason,''))) NOT BETWEEN 1 AND 2000 OR EXISTS(SELECT 1 FROM jsonb_object_keys(_prices) k WHERE k NOT IN ('cost_price','selling_price','wholesale_price')) THEN RAISE EXCEPTION 'A reviewed price change and reason are required';END IF;
 cost:=(_prices->>'cost_price')::numeric;retail:=(_prices->>'selling_price')::numeric;wholesale:=(_prices->>'wholesale_price')::numeric;
 IF cost IS NULL OR retail IS NULL OR cost<0 OR retail<0 OR cost>=1e12 OR retail>=1e12 OR cost<>round(cost,2) OR retail<>round(retail,2) OR wholesale<0 OR wholesale>=1e12 OR wholesale<>round(wholesale,2) THEN RAISE EXCEPTION 'Prices must be finite, non-negative amounts with up to two decimal places';END IF;
 payload:=jsonb_build_object('product',_product,'expected',_expected,'prices',_prices,'reason',trim(_reason));
 PERFORM pg_advisory_xact_lock(hashtextextended(_pharmacy::text||auth.uid()::text||_request::text,0));
 SELECT * INTO cached FROM afyadawa_private.workspace_review_requests WHERE pharmacy_id=_pharmacy AND actor=auth.uid() AND request_id=_request;
 IF cached.result IS NOT NULL THEN IF cached.kind<>'price_update' OR cached.payload<>payload THEN RAISE EXCEPTION 'Retry differs from the original price change';END IF;PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN cached.result;END IF;
 SELECT * INTO p FROM products WHERE id=_product AND pharmacy_id=_pharmacy FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Product unavailable' USING ERRCODE='42501';END IF;
 actual:=jsonb_build_object('cost_price',p.cost_price,'selling_price',p.selling_price,'wholesale_price',p.wholesale_price);
 IF actual IS DISTINCT FROM _expected THEN RAISE EXCEPTION 'Prices changed. Refresh before editing';END IF;
 UPDATE products SET cost_price=cost,selling_price=retail,wholesale_price=wholesale WHERE id=p.id;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details)VALUES(_pharmacy,auth.uid(),'product_prices_changed','products',p.id::text,jsonb_build_object('before',actual,'after',_prices,'reason',trim(_reason)));
 INSERT INTO afyadawa_private.workspace_review_requests(pharmacy_id,actor,request_id,kind,payload,result)VALUES(_pharmacy,auth.uid(),_request,'price_update',payload,p.id);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN p.id;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;
REVOKE ALL ON FUNCTION public.update_workspace_prices(uuid,uuid,jsonb,jsonb,text,uuid) FROM PUBLIC;

CREATE FUNCTION public.vendor_payables_workspace(_pharmacy uuid,_branch uuid,_vendor uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');answer jsonb;shared jsonb;
BEGIN
 answer:=vendor_payables(_pharmacy,_branch,_vendor);PERFORM set_config('afyadawa.rpc_definer','on',true);
 WITH orders AS (SELECT o.*,m.invoice_id,m.kind,d.doc_number,d.total invoice_total,coalesce((SELECT min(created_at) FROM wholesale_order_events WHERE order_id=o.id AND status='confirmed'),m.accepted_at,CASE WHEN o.status IN ('confirmed','preparing','dispatched','in_transit','delivered','completed') THEN o.reviewed_at END) posted_at FROM wholesale_orders o LEFT JOIN afyadawa_private.supplier_manual_sales m ON m.order_id=o.id LEFT JOIN business_documents d ON d.id=m.invoice_id WHERE o.buyer_pharmacy_id=_pharmacy AND (_branch IS NULL OR o.branch_id=_branch) AND can_access_branch(_pharmacy,o.branch_id)),
 rows AS (SELECT 'platform:'||o.id::text id,o.id order_id,o.supplier_id vendor_id,p.name vendor,coalesce(o.doc_number,o.order_number) number,o.posted_at issued_at,coalesce(o.invoice_total,o.total_amount) amount,
 CASE WHEN o.invoice_id IS NULL THEN coalesce(o.invoice_total,o.total_amount) ELSE coalesce((SELECT sum(amount) FROM afyadawa_private.supplier_invoice_payments WHERE order_id=o.id),0) END paid,
 CASE WHEN o.status IN ('cancelled','rejected') THEN coalesce(o.invoice_total,o.total_amount) ELSE coalesce((SELECT sum(credit) FROM afyadawa_private.sales_returns WHERE channel='wholesale' AND source_id=o.id AND status='received'),0) END credit,
 coalesce((SELECT sum(f.amount) FROM afyadawa_private.sales_return_refunds f JOIN afyadawa_private.sales_returns r ON r.id=f.return_id WHERE r.channel='wholesale' AND r.source_id=o.id),0) refunded,o.status
 FROM orders o JOIN pharmacies p ON p.id=o.supplier_id WHERE o.posted_at IS NOT NULL AND (_vendor IS NULL OR o.supplier_id=_vendor))
 SELECT coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('balance',amount-paid-credit+refunded,'readonly',true) ORDER BY issued_at,id),'[]') INTO shared FROM rows r;
 answer:=answer||jsonb_build_object('platform',shared);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;
REVOKE ALL ON FUNCTION public.vendor_payables_workspace(uuid,uuid,uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid IN ('public.update_workspace_prices(uuid,uuid,jsonb,jsonb,text,uuid)'::regprocedure,'public.vendor_payables_workspace(uuid,uuid,uuid)'::regprocedure))) WHERE singleton;

DO $$ DECLARE definition text;BEGIN
 definition:=pg_get_functiondef('public.vendor_payable_action(uuid,uuid,text,jsonb,uuid)'::regprocedure);
 definition:=replace(definition, $old$IF _action='credit' AND amount_value>$old$, $new$IF _action='credit' AND v.source_kind='receipt' THEN RAISE EXCEPTION 'Receipt credit comes from the original purchase return workflow';END IF;
 IF _action='credit' AND amount_value>$new$);
 definition:=replace(definition, 'due<issued OR length', $new$due<issued OR issued>(clock_timestamp() AT TIME ZONE 'Africa/Dar_es_Salaam')::date OR length$new$);
 EXECUTE definition;
END $$;

ALTER TABLE afyadawa_private.inventory_history_coverage DROP CONSTRAINT inventory_history_coverage_pharmacy_id_fkey;
ALTER TABLE afyadawa_private.inventory_history_coverage ADD CONSTRAINT inventory_history_coverage_pharmacy_id_fkey FOREIGN KEY(pharmacy_id) REFERENCES public.pharmacies(id) ON DELETE CASCADE;
CREATE OR REPLACE FUNCTION afyadawa_private.capture_inventory_history() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');old_row jsonb;new_row jsonb;pharmacy uuid;old_pharmacy uuid;branch uuid;entity_kind text;row_id uuid;
BEGIN
 IF TG_OP<>'INSERT' THEN old_row:=to_jsonb(OLD);END IF;IF TG_OP<>'DELETE' THEN new_row:=to_jsonb(NEW);END IF;
 IF TG_OP='UPDATE' AND (old_row-'updated_at') IS NOT DISTINCT FROM (new_row-'updated_at') THEN RETURN NEW;END IF;
 pharmacy:=coalesce((new_row->>'pharmacy_id')::uuid,(old_row->>'pharmacy_id')::uuid);old_pharmacy:=(old_row->>'pharmacy_id')::uuid;
 IF pharmacy IS NULL THEN RETURN coalesce(NEW,OLD);END IF;
 branch:=coalesce((new_row->>'branch_id')::uuid,(old_row->>'branch_id')::uuid);entity_kind:=CASE WHEN TG_TABLE_NAME='products' THEN 'product' ELSE 'batch' END;row_id:=coalesce((new_row->>'id')::uuid,(old_row->>'id')::uuid);
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF EXISTS(SELECT 1 FROM pharmacies WHERE id=pharmacy) THEN INSERT INTO afyadawa_private.inventory_history_coverage VALUES(pharmacy,clock_timestamp()) ON CONFLICT DO NOTHING;END IF;
 IF TG_OP='UPDATE' AND old_pharmacy IS NOT NULL AND old_pharmacy IS DISTINCT FROM (new_row->>'pharmacy_id')::uuid THEN
  INSERT INTO afyadawa_private.inventory_history(pharmacy_id,branch_id,entity,record_id,actor_id,kind,previous,current_record)VALUES(old_pharmacy,(old_row->>'branch_id')::uuid,entity_kind,row_id,auth.uid(),'move_out',old_row,NULL);
 END IF;
 IF TG_OP<>'DELETE' AND new_row->>'pharmacy_id' IS NULL THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN NEW;END IF;
 INSERT INTO afyadawa_private.inventory_history(pharmacy_id,branch_id,entity,record_id,actor_id,kind,previous,current_record)VALUES(pharmacy,branch,entity_kind,row_id,auth.uid(),lower(TG_OP),old_row,new_row);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN coalesce(NEW,OLD);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;
CREATE FUNCTION afyadawa_private.begin_inventory_history() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');BEGIN PERFORM set_config('afyadawa.rpc_definer','on',true);INSERT INTO afyadawa_private.inventory_history_coverage VALUES(NEW.id,clock_timestamp());PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN NEW;EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;
REVOKE ALL ON FUNCTION afyadawa_private.begin_inventory_history() FROM PUBLIC;
CREATE TRIGGER business_inventory_history AFTER INSERT ON public.pharmacies FOR EACH ROW EXECUTE FUNCTION afyadawa_private.begin_inventory_history();

ALTER FUNCTION public.inventory_valuation_at(uuid,uuid,timestamptz) STABLE;
ALTER FUNCTION public.product_price_history(uuid,uuid,uuid,timestamptz,timestamptz,integer) STABLE;
ALTER FUNCTION public.vendor_payables(uuid,uuid,uuid) STABLE;
ALTER FUNCTION public.vendor_payables_workspace(uuid,uuid,uuid) STABLE;
ALTER FUNCTION public.operational_report_facts(uuid,uuid,text,date,date) STABLE;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'=ANY(ARRAY['inventory_valuation_at','product_price_history','vendor_payables','vendor_payables_workspace','operational_report_facts']) THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END) FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
