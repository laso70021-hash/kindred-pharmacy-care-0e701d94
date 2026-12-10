-- Suppliers can initiate connected-customer returns. Buyer stock changes require
-- confirmation by that pharmacy; both sides retain one shared return identity.
ALTER TABLE afyadawa_private.sales_returns DROP CONSTRAINT sales_returns_status_check;
ALTER TABLE afyadawa_private.sales_returns ADD CONSTRAINT sales_returns_status_check CHECK(status IN ('awaiting_customer','pending','approved','shipped','received','rejected','cancelled'));

CREATE FUNCTION afyadawa_private.hold_sales_return(_return uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r afyadawa_private.sales_returns;origin inventory_batches;b inventory_batches;quantity_left integer;take integer;held uuid;
BEGIN
 SELECT * INTO r FROM afyadawa_private.sales_returns WHERE id=_return;
 IF r.buyer_id IS NULL OR r.status<>'pending' THEN RAISE EXCEPTION 'Only a confirmed pharmacy return can set stock aside'; END IF;
 PERFORM require_business_permission(r.buyer_id,r.buyer_branch,'procurement.manage',true);
 IF EXISTS(SELECT 1 FROM afyadawa_private.sales_return_holds WHERE return_id=r.id) THEN RAISE EXCEPTION 'Return stock is already set aside'; END IF;
 SELECT * INTO origin FROM inventory_batches WHERE id=r.source_batch;
 quantity_left:=r.quantity;
 FOR b IN SELECT ib.* FROM inventory_batches ib WHERE ib.pharmacy_id=r.buyer_id AND ib.branch_id=r.buyer_branch AND ib.batch_number=origin.batch_number AND ib.expiry_date=origin.expiry_date AND ib.product_id=afyadawa_private.match_product(r.buyer_id,(SELECT to_jsonb(p) FROM products p WHERE p.id=origin.product_id)) AND EXISTS(SELECT 1 FROM stock_movements sm WHERE sm.batch_id=ib.id AND sm.pharmacy_id=r.buyer_id AND sm.reference_id=r.source_id AND sm.movement_type='stock_in') ORDER BY ib.id FOR UPDATE LOOP
  EXIT WHEN quantity_left=0;
  take:=least(quantity_left,afyadawa_private.continuity_batch_available(b.id,b.quantity));IF take<=0 THEN CONTINUE; END IF;
  UPDATE inventory_batches SET quantity=quantity-take WHERE id=b.id;
  INSERT INTO inventory_batches(pharmacy_id,branch_id,product_id,batch_number,expiry_date,quantity,cost_per_unit,quality_status,quality_reason) VALUES(r.buyer_id,b.branch_id,b.product_id,'RETURN-HOLD-'||r.id::text||'-'||b.id::text,b.expiry_date,take,b.cost_per_unit,'quarantined','Set aside for return '||r.id::text) RETURNING id INTO held;
  INSERT INTO afyadawa_private.sales_return_holds VALUES(r.id,b.id,held,take);
  INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by) VALUES(r.buyer_id,b.product_id,b.id,'return_hold',-take,r.id,'Set aside original order stock for return',auth.uid()),(r.buyer_id,b.product_id,held,'return_hold',take,r.id,'Quarantined pending return approval',auth.uid());
  quantity_left:=quantity_left-take;
 END LOOP;
 IF quantity_left<>0 THEN RAISE EXCEPTION 'Not enough unreserved stock from the original received batches to return'; END IF;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.hold_sales_return(uuid) FROM PUBLIC;

DO $migration$ DECLARE d text;needle text;first_pos integer;last_pos integer;BEGIN
 SELECT pg_get_functiondef('public.request_sales_return(uuid,text,uuid,uuid,uuid,integer,text,uuid)'::regprocedure) INTO d;
 needle:='IF data->>''buyer_id'' IS NOT NULL AND _business<>(data->>''buyer_id'')::uuid THEN RAISE EXCEPTION ''The connected pharmacy must request its own return''; END IF;';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review connected return initiation'; END IF;
 d:=replace(d,needle,'');
 first_pos:=strpos(d,' IF data->>''buyer_id'' IS NOT NULL THEN');
 last_pos:=strpos(d,' INSERT INTO afyadawa_private.sales_return_events');
 IF first_pos=0 OR last_pos<=first_pos THEN RAISE EXCEPTION 'Review return stock hold integration'; END IF;
 d:=substr(d,1,first_pos-1)||$replacement$
 IF data->>'buyer_id' IS NOT NULL THEN
  IF _business=(data->>'buyer_id')::uuid THEN
   PERFORM afyadawa_private.hold_sales_return(id);
  ELSE
   UPDATE afyadawa_private.sales_returns SET status='awaiting_customer' WHERE requester_business=_business AND request_id=_request;
   PERFORM notify_user((SELECT owner_id FROM pharmacies WHERE pharmacies.id=(data->>'buyer_id')::uuid),(data->>'buyer_id')::uuid,'info','Confirm requested return','Your supplier requested a return. Review its products and quantities.','#sales-returns');
  END IF;
 END IF;
$replacement$||substr(d,last_pos);
 EXECUTE d;
 SELECT pg_get_functiondef('public.update_sales_return(uuid,uuid,text,text)'::regprocedure) INTO d;
 needle:=' IF _action IN (''approve'',''reject'',''receive'') THEN';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review return customer confirmation'; END IF;
 d:=replace(d,needle,$replacement$
 IF _action IN ('accept','decline') OR (_action='cancel' AND r.status='awaiting_customer') THEN
  IF _action IN ('accept','decline') AND (r.buyer_id IS NULL OR _business<>r.buyer_id) THEN RAISE EXCEPTION 'Only the connected pharmacy can confirm or decline this return' USING ERRCODE='42501'; END IF;
  IF _action='cancel' AND (_business<>r.requester_business OR auth.uid()<>r.requested_by AND NOT is_pharmacy_owner(_business) AND NOT is_platform_admin()) THEN RAISE EXCEPTION 'Only the requester can withdraw this return' USING ERRCODE='42501'; END IF;
  IF (_action='accept' AND r.status IN ('pending','approved','shipped','received')) OR (_action='decline' AND r.status='rejected') THEN
   PERFORM set_config('afyadawa.return_inventory_write',hold_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN;
  END IF;
  IF r.status<>'awaiting_customer' THEN RAISE EXCEPTION 'This return is no longer awaiting pharmacy confirmation'; END IF;
  IF _action<>'accept' AND length(trim(coalesce(_note,'')))<3 THEN RAISE EXCEPTION 'Add a review reason'; END IF;
  UPDATE afyadawa_private.sales_returns SET status=CASE _action WHEN 'accept' THEN 'pending' WHEN 'decline' THEN 'rejected' ELSE 'cancelled' END WHERE id=r.id;
  IF _action='accept' THEN PERFORM afyadawa_private.hold_sales_return(r.id); END IF;
  INSERT INTO afyadawa_private.sales_return_events(return_id,action,actor_id,note) VALUES(r.id,_action,auth.uid(),nullif(trim(_note),''));
  INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_business,auth.uid(),'sales_return_'||_action,'sales_return',r.id::text,jsonb_build_object('source_id',r.source_id,'quantity',r.quantity));
  PERFORM notify_user(r.requested_by,r.requester_business,'info','Sales return '||_action,r.number,'#sales-returns');
  PERFORM set_config('afyadawa.return_inventory_write',hold_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN;
 END IF;
 IF _action IN ('approve','reject','receive') THEN
$replacement$);
 EXECUTE d;
END $migration$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name' IN ('request_sales_return','update_sales_return') THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef((f->>'signature')::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
