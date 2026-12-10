-- CloudHike development only. Every fixture, payment proof, stock move and notice rolls back.
BEGIN;
SET LOCAL afyadawa.rpc_definer='on';
DO $$
DECLARE fixture wholesale_orders; buyer_actor uuid; supplier_actor uuid; product uuid; source_item wholesale_order_items; source_allocation wholesale_order_allocations;
 offer uuid; offer2 uuid; receipt uuid:=gen_random_uuid(); line uuid:=gen_random_uuid(); key uuid:=gen_random_uuid(); payload jsonb; review jsonb; denied boolean; preview jsonb; matched uuid;
 stock_before numeric; stock_after numeric; batches_before integer; checks integer:=0; failure_status text; allocation_id uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment='development') THEN RAISE EXCEPTION 'CloudHike development target required'; END IF;
 SELECT * INTO STRICT fixture FROM wholesale_orders WHERE order_number='WO-261203-2B93A';
 SELECT owner_id INTO STRICT buyer_actor FROM pharmacies WHERE id=fixture.buyer_pharmacy_id;
 SELECT owner_id INTO STRICT supplier_actor FROM pharmacies WHERE id=fixture.supplier_id;
 SELECT i.* INTO STRICT source_item FROM wholesale_order_items i WHERE i.order_id=fixture.id AND EXISTS(SELECT 1 FROM wholesale_order_allocations a WHERE a.item_id=i.id AND a.expiry_date>=current_date) ORDER BY i.id LIMIT 1;
 SELECT * INTO STRICT source_allocation FROM wholesale_order_allocations WHERE item_id=source_item.id AND expiry_date>=current_date ORDER BY id LIMIT 1;
 SELECT p.id INTO STRICT product FROM products p WHERE p.pharmacy_id=fixture.supplier_id AND p.is_active AND p.selling_price>0 AND afyadawa_private.orderable_stock(p.id,NULL)>=1 AND EXISTS(SELECT 1 FROM inventory_batches b WHERE b.product_id=p.id AND b.quantity>0 AND b.expiry_date>=current_date AND b.quality_status='released') ORDER BY p.id LIMIT 1;
 PERFORM set_config('request.jwt.claim.role','authenticated',true);
 PERFORM set_config('request.jwt.claim.sub',supplier_actor::text,true);
 SELECT sum(quantity) INTO stock_before FROM inventory_batches WHERE pharmacy_id=fixture.supplier_id;
 payload:=jsonb_build_array(jsonb_build_object('product_id',product,'quantity',1));
 offer:=create_supplier_customer_order(fixture.supplier_id,fixture.buyer_pharmacy_id,fixture.branch_id,payload,'Rollback verification',key);
 IF (SELECT status FROM wholesale_orders WHERE id=offer)<>'quoted' OR (SELECT order_origin FROM wholesale_orders WHERE id=offer)<>'supplier' THEN RAISE EXCEPTION 'Supplier-created order did not await customer approval'; END IF; checks:=checks+1;
 IF create_supplier_customer_order(fixture.supplier_id,fixture.buyer_pharmacy_id,fixture.branch_id,payload,'Rollback verification',key)<>offer THEN RAISE EXCEPTION 'Supplier order retry duplicated the order'; END IF; checks:=checks+1;
 denied:=false; BEGIN PERFORM create_supplier_customer_order(fixture.supplier_id,fixture.buyer_pharmacy_id,fixture.branch_id,payload,'Changed payload',key); EXCEPTION WHEN OTHERS THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Changed supplier order retry accepted'; END IF; checks:=checks+1;
 denied:=false; BEGIN PERFORM advance_wholesale_order(offer,'preparing','Unapproved'); EXCEPTION WHEN OTHERS THEN denied:=true; END;
 IF NOT denied OR (SELECT status FROM wholesale_orders WHERE id=offer)<>'quoted' THEN RAISE EXCEPTION 'Supplier bypassed customer approval'; END IF; checks:=checks+1;
 SELECT sum(quantity) INTO stock_after FROM inventory_batches WHERE pharmacy_id=fixture.supplier_id;
 IF stock_before IS DISTINCT FROM stock_after THEN RAISE EXCEPTION 'Unapproved order moved stock'; END IF; checks:=checks+1;
 PERFORM set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 denied:=false; BEGIN PERFORM create_supplier_customer_order(fixture.supplier_id,fixture.buyer_pharmacy_id,fixture.branch_id,payload,'Rollback verification',key); EXCEPTION WHEN OTHERS THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Unauthorized caller replayed supplier order'; END IF; checks:=checks+1;
 PERFORM set_config('request.jwt.claim.sub',buyer_actor::text,true);
 PERFORM respond_wholesale_quote(offer,false,'pending','',NULL);
 IF (SELECT status FROM wholesale_orders WHERE id=offer)<>'cancelled' THEN RAISE EXCEPTION 'Customer rejection failed'; END IF; checks:=checks+1;
 PERFORM set_config('request.jwt.claim.sub',supplier_actor::text,true);
 offer2:=create_supplier_customer_order(fixture.supplier_id,fixture.buyer_pharmacy_id,fixture.branch_id,payload,'Rollback approval verification',gen_random_uuid());
 PERFORM set_config('request.jwt.claim.sub',buyer_actor::text,true);
 PERFORM respond_wholesale_quote(offer2,true,'cash','ROLLBACK-TEST-ONLY',NULL);
 IF (SELECT status FROM wholesale_orders WHERE id=offer2)<>'payment_submitted' THEN RAISE EXCEPTION 'Customer approval did not return the order to supplier confirmation'; END IF; checks:=checks+1;
 PERFORM set_config('request.jwt.claim.sub',supplier_actor::text,true);
 PERFORM review_wholesale_order(offer2,'accept','Rollback test payment proof');
 IF (SELECT status FROM wholesale_orders WHERE id=offer2)<>'confirmed' THEN RAISE EXCEPTION 'Supplier confirmation failed'; END IF; checks:=checks+1;
 PERFORM advance_wholesale_order(offer2,'preparing','Rollback status: preparing');
 IF NOT EXISTS(SELECT 1 FROM wholesale_order_events WHERE order_id=offer2 AND status='preparing' AND note='Rollback status: preparing') THEN RAISE EXCEPTION 'Preparing history missing'; END IF; checks:=checks+1;
 FOR allocation_id IN SELECT id FROM wholesale_order_allocations WHERE order_id=offer2 LOOP
  PERFORM review_supplier_allocation(allocation_id,'pick','Rollback picking');
  PERFORM review_supplier_allocation(allocation_id,'pack','Rollback packing');
  PERFORM review_supplier_allocation(allocation_id,'approve_quality','Rollback quality check');
 END LOOP;
 -- Seed physical shipment evidence only inside this rolled-back fixture. Order
 -- progression must still satisfy the real packing, quality and shipment guards.
 INSERT INTO delivery_jobs(tracking_number,pharmacy_id,buyer_pharmacy_id,wholesale_order_id,pickup_branch_id,dropoff_address,recipient_name,created_by)
 SELECT 'TEST-'||gen_random_uuid()::text,fixture.supplier_id,fixture.buyer_pharmacy_id,offer2,b.branch_id,'Rollback fixture address','Rollback recipient',supplier_actor
 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=offer2 GROUP BY b.branch_id;
 FOREACH failure_status IN ARRAY ARRAY['dispatched','in_transit','delivered'] LOOP
  IF failure_status<>'dispatched' THEN UPDATE delivery_jobs SET status=failure_status WHERE wholesale_order_id=offer2; END IF;
  PERFORM advance_wholesale_order(offer2,failure_status,'Rollback status: '||failure_status);
  IF (SELECT status FROM wholesale_orders WHERE id=offer2)<>failure_status OR NOT EXISTS(SELECT 1 FROM wholesale_order_events WHERE order_id=offer2 AND status=failure_status) THEN RAISE EXCEPTION 'Status or pharmacy history missing: %',failure_status; END IF;
  checks:=checks+1;
 END LOOP;

 -- A historical delivered-manifest fixture exercises receiving without sending a real shipment.
 -- Use a unique supplier identity so real receipts added since this test was
 -- written cannot turn the new-product scenario into an existing-product case.
 source_item.supplier_product_id:=gen_random_uuid();
 source_item.product_name:='Rollback receive '||source_item.supplier_product_id::text;
 INSERT INTO products(id,pharmacy_id,name,sku,selling_price,cost_price)
 VALUES(source_item.supplier_product_id,fixture.supplier_id,source_item.product_name,'TEST-'||source_item.supplier_product_id::text,source_item.unit_price,source_item.unit_price);
 INSERT INTO wholesale_orders(id,order_number,buyer_pharmacy_id,supplier_id,branch_id,status,total_amount,payment_method,created_by)
 VALUES(receipt,'TEST-RECEIVE-'||receipt::text,fixture.buyer_pharmacy_id,fixture.supplier_id,fixture.branch_id,'delivered',source_item.unit_price,'cash',buyer_actor);
 INSERT INTO wholesale_order_items(id,order_id,supplier_product_id,product_name,quantity,unit_price,total_price) VALUES(line,receipt,source_item.supplier_product_id,source_item.product_name,1,source_item.unit_price,source_item.unit_price);
 INSERT INTO wholesale_order_allocations(order_id,item_id,batch_number,expiry_date,quantity,warehouse_status,quality_status) VALUES(receipt,line,source_allocation.batch_number,source_allocation.expiry_date,1,'legacy','legacy');
 PERFORM set_config('request.jwt.claim.sub',buyer_actor::text,true);
 preview:=order_receiving_products(receipt);
 IF jsonb_array_length(preview)<>1 OR NOT (preview->0->>'is_new')::boolean THEN RAISE EXCEPTION 'Expected exact-identity new product fixture'; END IF; checks:=checks+1;
 review:=jsonb_build_array(jsonb_build_object('item_id',line,'condition','good'));
 denied:=false; BEGIN PERFORM receive_order_products(receipt,review,'Missing price'); EXCEPTION WHEN OTHERS THEN denied:=true; END;
 IF NOT denied OR (SELECT status FROM wholesale_orders WHERE id=receipt)<>'delivered' THEN RAISE EXCEPTION 'New product received without a selling price'; END IF; checks:=checks+1;
 review:=jsonb_build_array(jsonb_build_object('item_id',line,'condition','good','selling_price',725));
 PERFORM receive_order_products(receipt,review,'Rollback price test');
 matched:=afyadawa_private.receiving_product_match(fixture.buyer_pharmacy_id,source_item.supplier_product_id);
 IF (SELECT selling_price FROM products WHERE id=matched)<>725 OR (SELECT status FROM wholesale_orders WHERE id=receipt)<>'completed' THEN RAISE EXCEPTION 'Receipt did not save the buyer selling price atomically'; END IF; checks:=checks+1;
 SELECT count(*) INTO batches_before FROM stock_movements WHERE reference_id=receipt AND movement_type='stock_in';
 PERFORM receive_order_products(receipt,review,'Retry');
 IF (SELECT count(*) FROM stock_movements WHERE reference_id=receipt AND movement_type='stock_in')<>batches_before THEN RAISE EXCEPTION 'Receiving retry duplicated stock'; END IF; checks:=checks+1;
 preview:=order_receiving_products(receipt);
 IF (preview->0->>'is_new')::boolean OR (preview->0->>'selling_price')::numeric<>725 OR preview->0->>'product_id'<>matched::text THEN RAISE EXCEPTION 'Existing inventory product and selling price were not loaded'; END IF; checks:=checks+1;
 denied:=false; BEGIN PERFORM receive_order_products(receipt,jsonb_build_array(jsonb_build_object('item_id',line,'condition','good','selling_price',726)),'Changed retry'); EXCEPTION WHEN OTHERS THEN denied:=true; END;
 IF NOT denied OR (SELECT selling_price FROM products WHERE id=matched)<>725 THEN RAISE EXCEPTION 'Changed retry altered an already received product price'; END IF; checks:=checks+1;
 PERFORM set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 denied:=false; BEGIN PERFORM receive_order_products(receipt,review,'Unauthorized replay'); EXCEPTION WHEN OTHERS THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Unauthorized receiving replay accepted'; END IF; checks:=checks+1;
 RAISE NOTICE 'CLOUDHIKE_FEATURE_CHECKS_PASSED:%',checks;
END $$;
ROLLBACK;
