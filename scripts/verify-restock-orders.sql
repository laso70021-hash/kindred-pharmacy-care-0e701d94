-- All order, notification, read-receipt and inventory fixtures roll back together.
BEGIN;
CREATE TEMP TABLE order_fixture AS SELECT gen_random_uuid() buyer_user,gen_random_uuid() supplier_user,gen_random_uuid() staff_user,gen_random_uuid() outsider,gen_random_uuid() buyer,gen_random_uuid() supplier,gen_random_uuid() branch,gen_random_uuid() other_branch,gen_random_uuid() supplier_branch,gen_random_uuid() product,gen_random_uuid() stock_product,gen_random_uuid() key1,gen_random_uuid() key2;
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data)
 SELECT u,u::text||'@restock-test.invalid',now(),'{}','{}' FROM order_fixture f CROSS JOIN LATERAL unnest(ARRAY[f.buyer_user,f.supplier_user,f.staff_user,f.outsider]) u;
SELECT set_config('app.registration_write','on',true);
INSERT INTO pharmacies(id,name,owner_id,business_type,status,trial_ends_at,plan_id)
 SELECT buyer,'ROLLBACK ONLY order buyer',buyer_user,'pharmacy','trial'::pharmacy_status,now()+interval '1 day',(SELECT id FROM subscription_plans ORDER BY max_employees DESC NULLS FIRST LIMIT 1) FROM order_fixture
 UNION ALL SELECT supplier,'ROLLBACK ONLY order supplier',supplier_user,'supplier','trial'::pharmacy_status,now()+interval '1 day',(SELECT id FROM subscription_plans ORDER BY max_employees DESC NULLS FIRST LIMIT 1) FROM order_fixture;
SELECT set_config('app.registration_write','off',true);
INSERT INTO branches(id,pharmacy_id,name,code,is_main)
 SELECT branch,buyer,'Order branch','ORDER-TEST',true FROM order_fixture
 UNION ALL SELECT other_branch,buyer,'Other branch','ORDER-OTHER',false FROM order_fixture
 UNION ALL SELECT supplier_branch,supplier,'Supplier branch','ORDER-SUP',true FROM order_fixture;
INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions)
 SELECT buyer,'order-reader','Order reader','inventory_manager',ARRAY['procurement.view','prices.buying','reports.export','inventory.view'] FROM order_fixture;
INSERT INTO pharmacy_memberships(pharmacy_id,user_id,role,branch_id,access_role_id,is_active)
 SELECT f.buyer,f.staff_user,'inventory_manager',f.branch,r.id,true FROM order_fixture f JOIN pharmacy_access_roles r ON r.pharmacy_id=f.buyer AND r.code='order-reader';
INSERT INTO products(id,pharmacy_id,name,sku,cost_price,selling_price,is_active)
 SELECT product,supplier,'ROLLBACK ONLY order product',product::text,40,100,true FROM order_fixture
 UNION ALL SELECT stock_product,buyer,'ROLLBACK ONLY stock value',stock_product::text,999,1000,true FROM order_fixture;
INSERT INTO inventory_batches(pharmacy_id,branch_id,product_id,batch_number,quantity,cost_per_unit,expiry_date)
 SELECT buyer,branch,stock_product,'COST-NULL',2,NULL,current_date+50 FROM order_fixture
 UNION ALL SELECT buyer,branch,stock_product,'EXPIRED-ZERO',3,0,current_date-1 FROM order_fixture;
DO $$
DECLARE f record; first_order uuid; merged uuid; payload jsonb; rejected boolean; value jsonb; n integer;
BEGIN
 SELECT * INTO f FROM order_fixture;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.buyer_user,'role','authenticated')::text,true);
 payload:=jsonb_build_array(jsonb_build_object('product_id',f.product,'quantity',2,'unit_price',100));
 first_order:=submit_restock_order(f.buyer,f.supplier,f.branch,payload,'Rollback test',NULL,NULL,f.key1);
 IF submit_restock_order(f.buyer,f.supplier,f.branch,payload,'Rollback test',NULL,NULL,f.key1)<>first_order THEN RAISE EXCEPTION 'Retry created a different order'; END IF;
 IF (SELECT count(*) FROM wholesale_orders WHERE buyer_pharmacy_id=f.buyer)<>1 THEN RAISE EXCEPTION 'Duplicate order'; END IF;
 IF (SELECT count(*) FROM notifications WHERE pharmacy_id IN(f.buyer,f.supplier) AND title LIKE 'Order %')<>3 THEN RAISE EXCEPTION 'Authorized participants not notified exactly once'; END IF;
 IF (SELECT status FROM wholesale_orders WHERE id=first_order)<>'quote_requested' THEN RAISE EXCEPTION 'Submission must not confirm payment'; END IF;
 value:=wholesale_order_readers(first_order,true);
 IF jsonb_array_length(value)<>1 THEN RAISE EXCEPTION 'Opening did not record view'; END IF;
 SELECT revision INTO n FROM wholesale_orders WHERE id=first_order;
 merged:=submit_restock_order(f.buyer,f.supplier,f.branch,payload,'More',first_order,n,f.key2);
 IF merged<>first_order OR (SELECT quantity FROM wholesale_order_items WHERE order_id=first_order)<>4 OR (SELECT total_amount FROM wholesale_orders WHERE id=first_order)<>400 THEN RAISE EXCEPTION 'Merge quantities or totals incorrect'; END IF;
 IF submit_restock_order(f.buyer,f.supplier,f.branch,payload,'More',first_order,n,f.key2)<>first_order OR (SELECT quantity FROM wholesale_order_items WHERE order_id=first_order)<>4 THEN RAISE EXCEPTION 'Merge retry duplicated quantities'; END IF;
 IF (wholesale_order_readers(first_order,false)->0->>'current')::boolean THEN RAISE EXCEPTION 'Old view incorrectly marks changed order seen'; END IF;
 rejected:=false;
 BEGIN PERFORM submit_restock_order(f.buyer,f.supplier,f.branch,payload,'Changed',first_order,n,gen_random_uuid()); EXCEPTION WHEN others THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Stale order revision accepted'; END IF;
 rejected:=false;
 BEGIN PERFORM submit_restock_order(f.buyer,f.supplier,f.branch,jsonb_build_array(jsonb_build_object('product_id',f.product,'quantity',2,'unit_price',1)),'Bad price',NULL,NULL,gen_random_uuid()); EXCEPTION WHEN others THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Forged price accepted'; END IF;
 value:=inventory_stock_value(f.buyer,f.branch,'ROLLBACK ONLY stock');
 IF jsonb_array_length(value->'rows')<>2 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(value->'rows') r WHERE r->>'batch'='COST-NULL' AND r->'unitCost'='null'::jsonb) THEN RAISE EXCEPTION 'Missing batch cost was replaced'; END IF;
 value:=wholesale_order_export(first_order);
 IF value->>'reference' IS NULL OR jsonb_array_length(value->'items')<>1 THEN RAISE EXCEPTION 'Order export missing'; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.staff_user,'role','authenticated')::text,true);
 PERFORM wholesale_order_readers(first_order,true);
 rejected:=false;BEGIN PERFORM inventory_stock_value(f.buyer,f.other_branch,'');EXCEPTION WHEN others THEN rejected:=true;END;
 IF NOT rejected THEN RAISE EXCEPTION 'Another branch stock leaked'; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.outsider,'role','authenticated')::text,true);
 rejected:=false;BEGIN PERFORM wholesale_order_readers(first_order,true);EXCEPTION WHEN others THEN rejected:=true;END;
 IF NOT rejected THEN RAISE EXCEPTION 'Outsider saw shared order'; END IF;
 rejected:=false;BEGIN PERFORM wholesale_order_export(first_order);EXCEPTION WHEN others THEN rejected:=true;END;
 IF NOT rejected THEN RAISE EXCEPTION 'Outsider exported order'; END IF;
 IF EXISTS(SELECT 1 FROM inventory_batches WHERE pharmacy_id=f.supplier) OR (SELECT sum(quantity) FROM inventory_batches WHERE pharmacy_id=f.buyer)<>5 THEN RAISE EXCEPTION 'Order changed inventory before receipt'; END IF;
END $$;
ROLLBACK;
SELECT 'Restock submission, merge, retries, revisions, shared notifications, views, export and branch guards passed; all fixtures rolled back' as result;
