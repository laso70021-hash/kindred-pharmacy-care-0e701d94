-- Development only; all sale/payment/FIFO/notification fixtures roll back.
BEGIN;
SET LOCAL afyadawa.rpc_definer='on';
DO $$
DECLARE tenant uuid; actor uuid; warehouse uuid; product uuid; other_branch uuid; sale uuid; price numeric; before_stock bigint; denied boolean; total numeric; checks integer:=0;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment='development') THEN RAISE EXCEPTION 'Development target required'; END IF;
 SELECT p.id,p.owner_id INTO STRICT tenant,actor FROM pharmacies p WHERE business_type='supplier' AND pharmacy_is_current(p.id) AND EXISTS(SELECT 1 FROM inventory_batches b JOIN products q ON q.id=b.product_id WHERE b.pharmacy_id=p.id AND b.quantity>2 AND b.expiry_date>=current_date AND b.quality_status='released' AND q.is_active AND q.selling_price>0) ORDER BY p.id LIMIT 1;
 SELECT b.branch_id,b.product_id,p.selling_price INTO STRICT warehouse,product,price FROM inventory_batches b JOIN products p ON p.id=b.product_id WHERE b.pharmacy_id=tenant AND b.quantity>2 AND b.expiry_date>=current_date AND b.quality_status='released' AND p.is_active AND p.selling_price>0 LIMIT 1;
 SELECT id INTO STRICT other_branch FROM branches WHERE pharmacy_id<>tenant LIMIT 1;
 SELECT sum(quantity) INTO before_stock FROM inventory_batches WHERE product_id=product AND branch_id=warehouse;
 PERFORM set_config('request.jwt.claim.sub',actor::text,true); PERFORM set_config('request.jwt.claim.role','authenticated',true);
 IF NOT has_business_permission(tenant,warehouse,'sales.create',true) THEN RAISE EXCEPTION 'Supplier owner cannot sell'; END IF; checks:=checks+1;
 -- Keep the fixture independent of yesterday's real shift. This update/insert
 -- and the sale below are in the same rollback-only transaction.
 UPDATE employee_shifts SET started_at=clock_timestamp()-interval '1 minute',status='active',branch_id=warehouse WHERE id=(SELECT id FROM employee_shifts WHERE pharmacy_id=tenant AND user_id=actor AND ended_at IS NULL LIMIT 1);
 IF NOT FOUND THEN INSERT INTO employee_shifts(pharmacy_id,user_id,branch_id,status,started_at) VALUES(tenant,actor,warehouse,'active',clock_timestamp()-interval '1 minute'); END IF;
 sale:=create_sale(tenant,warehouse,jsonb_build_array(jsonb_build_object('product_id',product,'quantity',1)),'cash',0,'ROLLBACK-SUPPLIER-POS');
 SELECT s.total INTO total FROM sales s WHERE s.id=sale AND s.pharmacy_id=tenant AND s.branch_id=warehouse;
 IF total IS DISTINCT FROM price THEN RAISE EXCEPTION 'Supplier POS price/tenant mismatch'; END IF; checks:=checks+1;
 IF (SELECT sum(amount) FROM sale_payments WHERE sale_id=sale) IS DISTINCT FROM price THEN RAISE EXCEPTION 'Payment not atomic'; END IF; checks:=checks+1;
 IF (SELECT sum(quantity) FROM inventory_batches WHERE product_id=product AND branch_id=warehouse)<>before_stock-1 THEN RAISE EXCEPTION 'FIFO stock not decremented'; END IF; checks:=checks+1;
 IF (SELECT sum(quantity) FROM stock_movements WHERE reference_id=sale AND movement_type='sale')<>-1 THEN RAISE EXCEPTION 'Sale movement missing'; END IF; checks:=checks+1;
 denied:=false; BEGIN PERFORM create_sale(tenant,other_branch,jsonb_build_array(jsonb_build_object('product_id',product,'quantity',1)),'cash',0,NULL); EXCEPTION WHEN OTHERS THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Foreign tenant warehouse accepted'; END IF; checks:=checks+1;
 PERFORM set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 denied:=false; BEGIN PERFORM create_sale(tenant,warehouse,jsonb_build_array(jsonb_build_object('product_id',product,'quantity',1)),'cash',0,NULL); EXCEPTION WHEN OTHERS THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Outsider sold supplier stock'; END IF; checks:=checks+1;
 RAISE NOTICE 'CLOUDHIKE_SUPPLIER_POS_CHECKS_PASSED:%',checks;
END $$;
ROLLBACK;
