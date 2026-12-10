DO $$ DECLARE canonical uuid; source uuid; supplier uuid; actor uuid; buyer uuid; qty bigint; result uuid; denied boolean; sample jsonb; branch uuid; row_json jsonb; order_row record; stock_before bigint; stock_after bigint;
BEGIN
 SELECT coalesce(merged_into,id),id,pharmacy_id INTO canonical,source,supplier FROM products WHERE id='35c4ee3b-c76f-4222-ae0e-fc3a92ae046f';
 IF canonical=source OR canonical IS NULL THEN RAISE EXCEPTION 'Amoxy duplicate not consolidated'; END IF;
 SELECT owner_id INTO actor FROM pharmacies WHERE id=supplier;
 SELECT owner_id INTO buyer FROM pharmacies WHERE id='e4d9a6e3-ce6d-41e4-8ec4-acdd95e33200';
 PERFORM set_config('request.jwt.claim.role','authenticated',true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 SELECT to_jsonb(p) INTO sample FROM products p WHERE id=canonical;
 IF afyadawa_private.match_product(supplier,sample||'{"strength":"250mg","dosage_form":"","packaging":"","brand_name":"","generic_name":""}')<>canonical THEN RAISE EXCEPTION 'Equivalent strength did not match'; END IF;
 IF afyadawa_private.product_compatible(sample,sample||'{"strength":"500mg"}') OR afyadawa_private.product_compatible(sample,sample||'{"unit_of_measurement":"tablet"}') OR afyadawa_private.product_compatible(sample,sample||'{"packaging":"Box of 20"}') OR afyadawa_private.product_compatible(sample,sample||'{"dosage_form":"Capsule"}') THEN RAISE EXCEPTION 'Distinct variants merged'; END IF;
 IF afyadawa_private.match_product(gen_random_uuid(),sample) IS NOT NULL THEN RAISE EXCEPTION 'Cross-tenant identity reused'; END IF;
 IF EXISTS(SELECT 1 FROM inventory_batches WHERE product_id=source) THEN RAISE EXCEPTION 'Stock still split across identities'; END IF;
 SELECT sum(quantity) INTO qty FROM inventory_batches WHERE product_id=canonical AND expiry_date>=current_date;
 IF qty<3 THEN RAISE EXCEPTION 'Expected combined Amoxy stock of at least 3 boxes, got %',qty; END IF;
 denied:=false;BEGIN
  INSERT INTO products(pharmacy_id,name,strength,unit_of_measurement,sku,selling_price) VALUES(supplier,sample->>'name','250mg','box','DUP-TEST-'||gen_random_uuid()::text,1);
 EXCEPTION WHEN unique_violation THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Direct duplicate creation allowed'; END IF;
 denied:=false;BEGIN UPDATE products SET is_active=true WHERE id=source; EXCEPTION WHEN OTHERS THEN denied:=true;END;
 IF NOT denied THEN RAISE EXCEPTION 'Retired duplicate reactivated'; END IF;
 denied:=false;BEGIN UPDATE products SET merged_into=NULL WHERE id=source; EXCEPTION WHEN OTHERS THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Client changed a server-owned identity link'; END IF;
 SELECT branch_id INTO branch FROM inventory_batches WHERE product_id=canonical LIMIT 1;
 SELECT coalesce(sum(quantity),0) INTO stock_before FROM inventory_batches WHERE product_id=canonical;
 row_json:=sample||jsonb_build_object('sku','NEW-IMPORT-'||gen_random_uuid()::text,'strength','250mg','quantity','0','category_name',NULL,'supplier_name',NULL);
 result:=save_business_entry(supplier,'products',row_json,NULL);
 IF result<>canonical THEN RAISE EXCEPTION 'Import created a fresh product instead of canonical identity'; END IF;
 SELECT coalesce(sum(quantity),0) INTO stock_after FROM inventory_batches WHERE product_id=canonical;
 IF stock_before<>stock_after THEN RAISE EXCEPTION 'Zero quantity import altered stock'; END IF;
 IF NOT EXISTS(SELECT 1 FROM afyadawa_private.product_identifiers WHERE pharmacy_id=supplier AND identifier=lower(row_json->>'sku') AND product_id=canonical) THEN RAISE EXCEPTION 'Imported SKU alias not preserved'; END IF;
 -- Old SKU receipts are redirected without changing units, expiry or branch.
 result:=save_business_entry(supplier,'batches',jsonb_build_object('product_sku',(SELECT sku FROM products WHERE id=source),'branch_code',(SELECT code FROM branches WHERE id=branch),'batch_number','IDENTITY-ROLLBACK-'||gen_random_uuid()::text,'quantity',1,'cost_per_unit',6500,'expiry_date','2029-12-31'),NULL);
 IF NOT EXISTS(SELECT 1 FROM inventory_batches WHERE id=result AND product_id=canonical AND branch_id=branch AND quantity=1) THEN RAISE EXCEPTION 'Old SKU receipt did not use canonical identity'; END IF;
 -- The actual pending Amoxy line can now allocate its requested 3 boxes from
 -- both original batches, with the existing FIFO/expiry/reservation RPC.
 SELECT o.id,i.id item_id INTO order_row FROM wholesale_orders o JOIN wholesale_order_items i ON i.order_id=o.id WHERE o.order_number='QR-261208-B34B2' AND o.status='payment_submitted' AND i.supplier_product_id=canonical;
 IF order_row.id IS NULL THEN RAISE EXCEPTION 'Pending Amoxy order fixture unavailable'; END IF;
 -- Test this one line independently of genuine shortages in other medicines.
 DELETE FROM wholesale_order_items WHERE order_id=order_row.id AND id<>order_row.item_id;
 PERFORM review_wholesale_order(order_row.id,'accept','Rollback-only consolidated Amoxy allocation');
 IF (SELECT status FROM wholesale_orders WHERE id=order_row.id)<>'confirmed' OR (SELECT sum(quantity) FROM wholesale_order_allocations WHERE order_id=order_row.id)<>3 THEN RAISE EXCEPTION 'Combined batches did not fulfill the original product'; END IF;
 IF (SELECT count(DISTINCT source_batch_id) FROM wholesale_order_allocations WHERE order_id=order_row.id)<2 THEN RAISE EXCEPTION 'Expected FIFO across the original batches'; END IF;
END $$;
