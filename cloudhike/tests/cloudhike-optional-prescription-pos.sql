-- No real transaction is retained. Exercise the same RPC as the durable POS outbox.
BEGIN;
SET LOCAL afyadawa.rpc_definer='on';
DO $$
DECLARE tenant uuid; actor uuid; branch uuid; product uuid; price numeric; stock_before bigint; rx_before integer; key uuid:=gen_random_uuid(); captured timestamptz:=clock_timestamp(); payload jsonb; saved jsonb; replay jsonb; sale uuid; checks integer:=0;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment='development') THEN RAISE EXCEPTION 'Development target required'; END IF;
 SELECT p.pharmacy_id,h.owner_id,b.branch_id,p.id,p.selling_price INTO STRICT tenant,actor,branch,product,price FROM products p JOIN pharmacies h ON h.id=p.pharmacy_id JOIN inventory_batches b ON b.product_id=p.id WHERE h.business_type='pharmacy' AND pharmacy_is_current(h.id) AND p.is_prescription_required AND p.is_active AND p.selling_price>0 AND b.quantity>1 AND b.expiry_date>=current_date AND b.quality_status='released' ORDER BY b.id LIMIT 1;
 PERFORM set_config('request.jwt.claim.sub',actor::text,true); PERFORM set_config('request.jwt.claim.role','authenticated',true);
 UPDATE employee_shifts SET started_at=clock_timestamp()-interval '1 minute',status='active',branch_id=branch WHERE id=(SELECT id FROM employee_shifts WHERE pharmacy_id=tenant AND user_id=actor AND ended_at IS NULL LIMIT 1);
 IF NOT FOUND THEN INSERT INTO employee_shifts(pharmacy_id,user_id,branch_id,status,started_at) VALUES(tenant,actor,branch,'active',clock_timestamp()-interval '1 minute'); END IF;
 SELECT sum(quantity) INTO stock_before FROM inventory_batches WHERE product_id=product AND branch_id=branch;
 SELECT count(*) INTO rx_before FROM prescriptions WHERE pharmacy_id=tenant;
 payload:=jsonb_build_object('items',jsonb_build_array(jsonb_build_object('product_id',product,'quantity',1,'unit_price',price)),'method','cash','discount',0,'reference','ROLLBACK-OPTIONAL-QUEUE');
 saved:=sync_offline_operation(key,tenant,branch,'sale',payload,captured);sale:=(saved->>'id')::uuid;
 IF sale IS NULL OR NOT EXISTS(SELECT 1 FROM sales WHERE id=sale AND pharmacy_id=tenant AND branch_id=branch AND total=price) THEN RAISE EXCEPTION 'Normal POS sale did not save'; END IF;checks:=checks+1;
 IF (SELECT sum(amount) FROM sale_payments WHERE sale_id=sale) IS DISTINCT FROM price THEN RAISE EXCEPTION 'Payment not atomic'; END IF;checks:=checks+1;
 IF (SELECT sum(quantity) FROM inventory_batches WHERE product_id=product AND branch_id=branch)<>stock_before-1 THEN RAISE EXCEPTION 'FIFO stock not decremented'; END IF;checks:=checks+1;
 IF (SELECT count(*) FROM prescriptions WHERE pharmacy_id=tenant)<>rx_before THEN RAISE EXCEPTION 'Normal checkout created a prescription review'; END IF;checks:=checks+1;
 IF NOT (SELECT is_prescription_required FROM products WHERE id=product) THEN RAISE EXCEPTION 'Product classification was changed'; END IF;checks:=checks+1;
 replay:=sync_offline_operation(key,tenant,branch,'sale',payload,captured);
 IF replay->>'id'<>sale::text OR (SELECT sum(quantity) FROM inventory_batches WHERE product_id=product AND branch_id=branch)<>stock_before-1 THEN RAISE EXCEPTION 'Retry duplicated the sale or stock movement'; END IF;checks:=checks+1;
 RAISE NOTICE 'CLOUDHIKE_OPTIONAL_RX_POS_CHECKS_PASSED:%',checks;
END $$;
ROLLBACK;
