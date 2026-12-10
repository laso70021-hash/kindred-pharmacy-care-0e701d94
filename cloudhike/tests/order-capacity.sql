DO $$ DECLARE supplier uuid; buyer uuid; branch uuid; warehouse uuid; actor uuid; product uuid:=gen_random_uuid(); empty_product uuid:=gen_random_uuid(); first_order uuid; second_order uuid; third_order uuid; denied boolean; before_orders bigint; actual bigint;
BEGIN
 SELECT p.id,p.owner_id,b.id INTO buyer,actor,branch FROM pharmacies p JOIN branches b ON b.pharmacy_id=p.id AND b.is_active WHERE p.business_type='pharmacy' AND pharmacy_is_current(p.id) AND p.owner_id IS NOT NULL ORDER BY p.id,b.id LIMIT 1;
 SELECT p.id,b.id INTO supplier,warehouse FROM pharmacies p JOIN branches b ON b.pharmacy_id=p.id AND b.is_active WHERE p.business_type='supplier' AND pharmacy_is_current(p.id) ORDER BY p.id,b.id LIMIT 1;
 PERFORM set_config('request.jwt.claim.role','authenticated',true);PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 -- Synthetic products and orders exist only in this rollback transaction.
 PERFORM set_config('request.jwt.claim.sub',(SELECT owner_id::text FROM pharmacies WHERE id=supplier),true);
 INSERT INTO products(id,pharmacy_id,name,sku,unit_of_measurement,selling_price,cost_price) VALUES(product,supplier,'Capacity test '||product::text,'CAP-'||product::text,'box',10,5),(empty_product,supplier,'Empty capacity test '||empty_product::text,'CAP-'||empty_product::text,'box',10,5);
 INSERT INTO inventory_batches(pharmacy_id,product_id,branch_id,batch_number,quantity,cost_per_unit,expiry_date) VALUES(supplier,product,warehouse,'CAPACITY-TEST',10,5,current_date+365),(supplier,empty_product,warehouse,'EXPIRED-TEST',10,5,current_date-1);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 SELECT count(*) INTO before_orders FROM wholesale_orders;
 denied:=false;BEGIN PERFORM request_wholesale_quote(buyer,supplier,branch,jsonb_build_array(jsonb_build_object('product_id',empty_product,'quantity',1)),'Rollback zero stock');EXCEPTION WHEN check_violation THEN denied:=true;END;
 IF NOT denied THEN RAISE EXCEPTION 'Out-of-stock product was orderable'; END IF;
 denied:=false;BEGIN PERFORM request_wholesale_quote(buyer,supplier,branch,jsonb_build_array(jsonb_build_object('product_id',product,'quantity',11)),'Rollback overstock');EXCEPTION WHEN check_violation THEN denied:=true;END;
 IF NOT denied OR (SELECT count(*) FROM wholesale_orders)<>before_orders THEN RAISE EXCEPTION 'Oversized request accepted or left partial order'; END IF;
 first_order:=request_wholesale_quote(buyer,supplier,branch,jsonb_build_array(jsonb_build_object('product_id',product,'quantity',6)),'Rollback first order');
 IF afyadawa_private.orderable_stock(product,NULL)<>4 THEN RAISE EXCEPTION 'Open order did not reduce order capacity'; END IF;
 denied:=false;BEGIN PERFORM place_wholesale_order(buyer,supplier,branch,jsonb_build_array(jsonb_build_object('product_id',product,'quantity',5)),'cash','ROLLBACK-ONLY',NULL);EXCEPTION WHEN check_violation THEN denied:=true;END;
 IF NOT denied THEN RAISE EXCEPTION 'New paid order exceeded remaining capacity'; END IF;
 second_order:=request_wholesale_quote(buyer,supplier,branch,jsonb_build_array(jsonb_build_object('product_id',product,'quantity',4)),'Rollback remaining stock');
 IF afyadawa_private.orderable_stock(product,NULL)<>0 THEN RAISE EXCEPTION 'Full capacity still orderable'; END IF;
 -- Duplicate lines cannot be used to bypass the product total.
 denied:=false;BEGIN INSERT INTO wholesale_order_items(order_id,supplier_product_id,product_name,quantity,unit_price,total_price) VALUES(second_order,product,'Duplicate capacity line',1,10,10);EXCEPTION WHEN check_violation THEN denied:=true;END;
 IF NOT denied THEN RAISE EXCEPTION 'Duplicate order line bypassed capacity'; END IF;
 PERFORM respond_wholesale_quote(first_order,false,'pending','',NULL);
 IF afyadawa_private.orderable_stock(product,NULL)<>6 THEN RAISE EXCEPTION 'Cancellation did not release capacity'; END IF;
 third_order:=request_wholesale_quote(buyer,supplier,branch,jsonb_build_array(jsonb_build_object('product_id',product,'quantity',6)),'Rollback released capacity');
 SELECT sum(i.quantity) INTO actual FROM wholesale_order_items i JOIN wholesale_orders o ON o.id=i.order_id WHERE i.supplier_product_id=product AND o.status IN ('quote_requested','quoted','payment_submitted');
 IF actual<>10 OR (SELECT sum(quantity) FROM inventory_batches WHERE product_id=product)<>10 THEN RAISE EXCEPTION 'Capacity math or physical stock changed'; END IF;
 IF EXISTS(SELECT 1 FROM supplier_catalog() WHERE product_id=product AND stock<>0) THEN RAISE EXCEPTION 'Catalogue ignored open orders'; END IF;
END $$;
