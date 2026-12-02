-- Synthetic records only; the entire scenario rolls back, including notifications/report queue rows.
BEGIN;
CREATE TEMP TABLE blind_fixture AS SELECT gen_random_uuid() pharmacy,gen_random_uuid() branch,gen_random_uuid() employee,gen_random_uuid() shift,gen_random_uuid() request,gen_random_uuid() product,gen_random_uuid() operation,
 (SELECT owner_id FROM pharmacies WHERE owner_id IS NOT NULL LIMIT 1) owner;
GRANT SELECT ON blind_fixture TO authenticated;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',(SELECT user_id FROM user_roles WHERE role='super_admin' LIMIT 1),'role','authenticated')::text,true);
INSERT INTO auth.users(id,email,raw_user_meta_data,raw_app_meta_data,email_confirmed_at) SELECT employee,employee::text||'@blind-test.invalid','{}','{}',now() FROM blind_fixture;
INSERT INTO pharmacies(id,name,owner_id,status,trial_ends_at,plan_id) SELECT pharmacy,'ROLLBACK ONLY blind closing verification',owner,'trial',now()+interval '1 day',(SELECT id FROM subscription_plans ORDER BY max_employees DESC NULLS FIRST LIMIT 1) FROM blind_fixture;
INSERT INTO branches(id,pharmacy_id,name,code,is_main) SELECT branch,pharmacy,'Rollback fixture','BLIND-TEST',true FROM blind_fixture;
INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions) SELECT pharmacy,'blind-cashier','Rollback cashier','cashier',ARRAY['shifts.view','sales.create','sales.payments','sales.history','prices.selling'] FROM blind_fixture;
INSERT INTO pharmacy_memberships(pharmacy_id,user_id,role,branch_id,access_role_id) SELECT f.pharmacy,f.employee,'cashier',f.branch,r.id FROM blind_fixture f JOIN pharmacy_access_roles r ON r.pharmacy_id=f.pharmacy AND r.code='blind-cashier' LIMIT 1;
INSERT INTO employee_shifts(id,pharmacy_id,branch_id,user_id,started_at,scheduled_minutes,opening_cash) SELECT shift,pharmacy,branch,employee,now()-interval '1 hour',480,100 FROM blind_fixture;

INSERT INTO products(id,pharmacy_id,name,sku,cost_price,selling_price,is_active) SELECT product,pharmacy,'ROLLBACK ONLY stock verification',product::text,40,100,true FROM blind_fixture;
INSERT INTO inventory_batches(pharmacy_id,branch_id,product_id,batch_number,quantity,cost_per_unit,expiry_date) SELECT pharmacy,branch,product,'EXPIRED',5,40,current_date-1 FROM blind_fixture;
INSERT INTO inventory_batches(pharmacy_id,branch_id,product_id,batch_number,quantity,cost_per_unit,expiry_date) SELECT pharmacy,branch,product,'SELLABLE',1,40,current_date+1 FROM blind_fixture;
-- Keep the verification connection privileged for assertions; RPCs still enforce the employee JWT.
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',employee,'role','authenticated')::text,true) FROM blind_fixture;
DO $$ DECLARE f record; denied boolean:=false; receipt jsonb; again jsonb; payload jsonb; created_sale uuid; BEGIN
 SELECT * INTO f FROM blind_fixture;
 BEGIN PERFORM create_sale(f.pharmacy,f.branch,jsonb_build_array(jsonb_build_object('product_id',f.product,'quantity',2)),'cash',0,''); EXCEPTION WHEN SQLSTATE 'PST01' THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Expired stock was allowed'; END IF;
 payload:=jsonb_build_object('items',jsonb_build_array(jsonb_build_object('product_id',f.product,'quantity',2,'unit_price',100)),'method','cash');
 receipt:=sync_offline_operation_v2(f.operation,f.pharmacy,f.branch,'sale',payload,now());
 again:=sync_offline_operation_v2(f.operation,f.pharmacy,f.branch,'sale',payload,now());
 IF receipt->>'status'<>'rejected' OR receipt IS DISTINCT FROM again THEN RAISE EXCEPTION 'Rejection receipt is not durable/idempotent'; END IF;
 denied:=false; BEGIN PERFORM sync_offline_operation(f.operation,f.pharmacy,f.branch,'sale',payload,now()); EXCEPTION WHEN SQLSTATE 'PST01' THEN denied:=true; END; IF NOT denied THEN RAISE EXCEPTION 'Legacy client did not receive its rejection exception'; END IF;
 IF EXISTS(SELECT 1 FROM sales WHERE pharmacy_id=f.pharmacy) OR EXISTS(SELECT 1 FROM stock_movements WHERE pharmacy_id=f.pharmacy AND movement_type='sale') THEN RAISE EXCEPTION 'Rejected sale left financial records'; END IF;
 IF (SELECT quantity FROM inventory_batches WHERE product_id=f.product AND batch_number='SELLABLE')<>1 THEN RAISE EXCEPTION 'Rejected sale changed stock'; END IF;
 created_sale:=create_sale(f.pharmacy,f.branch,jsonb_build_array(jsonb_build_object('product_id',f.product,'quantity',1)),'cash',0,'');
 denied:=false;
 BEGIN PERFORM create_sale(f.pharmacy,f.branch,jsonb_build_array(jsonb_build_object('product_id',f.product,'quantity',1)),'cash',0,''); EXCEPTION WHEN SQLSTATE 'PST01' THEN denied:=true; END;
 IF NOT denied OR (SELECT count(*) FROM sales WHERE pharmacy_id=f.pharmacy)<>1 OR (SELECT count(*) FROM sale_payments WHERE sale_id=created_sale)<>1 THEN RAISE EXCEPTION 'Last available unit was sold twice'; END IF;
 PERFORM submit_blind_shift_close(f.shift,200,0,0,0,'Rollback-only physical count',f.request);
 PERFORM submit_blind_shift_close(f.shift,200,0,0,0,'Rollback-only physical count',f.request);
 denied:=false; BEGIN PERFORM end_shift_sales_report(f.shift); EXCEPTION WHEN raise_exception THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Cashier read privileged report'; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.owner,'role','authenticated')::text,true);
 receipt:=end_shift_sales_report(f.shift);
 again:=end_shift_sales_report(f.shift,true);
 IF receipt IS DISTINCT FROM again OR receipt->>'status'<>'ready' OR (receipt->'payload'->'summary'->>'transactions')::int<>1 THEN RAISE EXCEPTION 'Saved close report or retry is invalid'; END IF;
 IF jsonb_array_length(receipt->'payload'->'products')<>1 OR jsonb_array_length(receipt->'payload'->'payments')<>1 THEN RAISE EXCEPTION 'Product/payment report incomplete'; END IF;
 IF (SELECT count(*) FROM shift_sales_reports WHERE shift_id=f.shift)<>1 THEN RAISE EXCEPTION 'Retry duplicated report'; END IF;
 UPDATE shift_sales_reports SET status='failed',payload='{}'::jsonb WHERE shift_id=f.shift;
 receipt:=end_shift_sales_report(f.shift,true);
 IF receipt->>'status'<>'ready' OR (SELECT count(*) FROM shift_sales_reports WHERE shift_id=f.shift)<>1 THEN RAISE EXCEPTION 'Failed-report regeneration was not idempotent'; END IF;
END $$;
RESET ROLE;
SELECT 'PASS: expired stock rejected, durable rejection receipt, rollback, one final unit, idempotent close, saved product/payment report and cashier denial. Fixtures rolled back.' result;
ROLLBACK;
