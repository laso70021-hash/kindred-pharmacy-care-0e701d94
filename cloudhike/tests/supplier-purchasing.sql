DO $$ DECLARE admin uuid;owner uuid;staff uuid;plan uuid;s uuid:=gen_random_uuid();ph uuid:=gen_random_uuid();branch uuid:=gen_random_uuid();other_branch uuid:=gen_random_uuid();vendor uuid:=gen_random_uuid();foreign_vendor uuid:=gen_random_uuid();product uuid:=gen_random_uuid();foreign_product uuid:=gen_random_uuid();o uuid;r uuid;r2 uuid;rt uuid;line uuid;item uuid;b uuid;req uuid;payload jsonb;snap jsonb;denied boolean;before_stock integer;profile uuid;used_index integer;
BEGIN
 SELECT user_id INTO admin FROM user_roles WHERE role='super_admin' LIMIT 1;
 SELECT id INTO owner FROM profiles WHERE id<>admin ORDER BY created_at LIMIT 1;
 SELECT id INTO staff FROM profiles WHERE id NOT IN (admin,owner) ORDER BY created_at LIMIT 1;
 SELECT id INTO plan FROM subscription_plans ORDER BY max_branches DESC LIMIT 1;
 IF owner IS NULL OR staff IS NULL THEN RAISE EXCEPTION 'Fixture identities required'; END IF;
 PERFORM set_config('request.jwt.claim.role','authenticated',true);PERFORM set_config('request.jwt.claim.sub',admin::text,true);PERFORM set_config('afyadawa.rpc_definer','on',true);
 INSERT INTO pharmacies(id,name,owner_id,owner_name,business_type,plan_id,status,subscription_ends_at) VALUES(s,'Rollback purchasing supplier',owner,'Fixture','supplier',plan,'active',now()+interval '1 year'),(ph,'Rollback preserved pharmacy',owner,'Fixture','pharmacy',plan,'active',now()+interval '1 year');
 INSERT INTO branches(id,pharmacy_id,name,code) VALUES(branch,s,'Purchase warehouse','PURCH'),(other_branch,s,'Restricted warehouse','PURCH2');
 INSERT INTO suppliers(id,pharmacy_id,name) VALUES(vendor,s,'Owner-managed vendor'),(foreign_vendor,ph,'Other tenant vendor');
 INSERT INTO products(id,pharmacy_id,name,selling_price,cost_price,unit_of_measurement) VALUES(product,s,'Purchase fixture product',150,100,'tablet'),(foreign_product,ph,'Other tenant product',100,50,'tablet');
 PERFORM seed_business_access(s);
 SELECT id INTO profile FROM pharmacy_access_roles WHERE pharmacy_id=s AND code='inventory_manager';
 INSERT INTO pharmacy_memberships(pharmacy_id,user_id,role,branch_id,branch_ids,access_role_id,is_active) VALUES(s,staff,'inventory_manager',branch,ARRAY[branch],profile,true);
 PERFORM set_config('request.jwt.claim.sub',owner::text,true);
 payload:=jsonb_build_object('supplier_id',vendor,'category','wholesale','tax_rate',18,'items',jsonb_build_array(jsonb_build_object('product_id',product,'quantity',10,'unit_cost',100)));
 req:=gen_random_uuid();o:=supplier_purchasing_action(s,branch,'save_order',payload,req);
 IF supplier_purchasing_action(s,branch,'save_order',payload,req)<>o THEN RAISE EXCEPTION 'Draft retry duplicated order'; END IF;
 denied:=false;BEGIN PERFORM supplier_purchasing_action(s,branch,'save_order',payload||jsonb_build_object('note','changed'),req);EXCEPTION WHEN OTHERS THEN denied:=true;END;IF NOT denied THEN RAISE EXCEPTION 'Changed retry accepted'; END IF;
 IF EXISTS(SELECT 1 FROM inventory_batches WHERE pharmacy_id=s) THEN RAISE EXCEPTION 'Draft added stock'; END IF;
 denied:=false;BEGIN PERFORM supplier_purchasing_action(s,branch,'save_order',payload||jsonb_build_object('supplier_id',foreign_vendor),gen_random_uuid());EXCEPTION WHEN OTHERS THEN denied:=true;END;IF NOT denied THEN RAISE EXCEPTION 'Foreign supplier accepted'; END IF;
 denied:=false;BEGIN PERFORM supplier_purchasing_action(s,branch,'save_order',payload||jsonb_build_object('items',jsonb_build_array(jsonb_build_object('product_id',foreign_product,'quantity',1,'unit_cost',100))),gen_random_uuid());EXCEPTION WHEN OTHERS THEN denied:=true;END;IF NOT denied THEN RAISE EXCEPTION 'Foreign product accepted'; END IF;
 denied:=false;BEGIN PERFORM supplier_purchasing_snapshot(ph,branch);EXCEPTION WHEN OTHERS THEN denied:=true;END;IF NOT denied THEN RAISE EXCEPTION 'Pharmacy used supplier-only purchasing'; END IF;
 PERFORM supplier_purchasing_action(s,branch,'submit_order',jsonb_build_object('id',o,'revision',1),gen_random_uuid());
 IF (SELECT status FROM afyadawa_private.purchasing_orders WHERE id=o)<>'approved' THEN RAISE EXCEPTION 'Owner order not authorized'; END IF;
 SELECT id INTO line FROM afyadawa_private.purchasing_lines WHERE order_id=o;
 payload:=jsonb_build_object('supplier_id',vendor,'order_id',o,'category','wholesale','tax_rate',18,'invoice','ROLLBACK-INVOICE-1','received_date',current_date,'items',jsonb_build_array(jsonb_build_object('line_id',line,'product_id',product,'quantity',4,'unit_cost',100,'selling_price',150,'batch_number','UPSTREAM-BATCH','expiry_date',current_date+365)));
 req:=gen_random_uuid();r:=supplier_purchasing_action(s,branch,'receive',payload,req);
 IF supplier_purchasing_action(s,branch,'receive',payload,req)<>r OR (SELECT sum(quantity) FROM inventory_batches WHERE pharmacy_id=s)<>4 OR (SELECT status FROM afyadawa_private.purchasing_orders WHERE id=o)<>'partial' THEN RAISE EXCEPTION 'Partial receipt/retry stock incorrect'; END IF;
 denied:=false;BEGIN PERFORM supplier_purchasing_action(s,branch,'receive',payload,gen_random_uuid());EXCEPTION WHEN unique_violation THEN denied:=true;END;IF NOT denied THEN RAISE EXCEPTION 'Duplicate invoice added stock'; END IF;
 denied:=false;BEGIN PERFORM supplier_purchasing_action(s,branch,'receive',jsonb_set(payload,'{invoice}','"ROLLBACK-OVER"')||jsonb_build_object('items',jsonb_build_array(jsonb_build_object('line_id',line,'product_id',product,'quantity',7,'unit_cost',100,'selling_price',150,'batch_number','OVER','expiry_date',current_date+365))),gen_random_uuid());EXCEPTION WHEN OTHERS THEN denied:=true;END;IF NOT denied THEN RAISE EXCEPTION 'Over-receipt allowed'; END IF;
 payload:=jsonb_set(jsonb_set(payload,'{invoice}','"ROLLBACK-INVOICE-2"'),'{items,0,quantity}','6');
 r2:=supplier_purchasing_action(s,branch,'receive',payload,gen_random_uuid());
 IF (SELECT status FROM afyadawa_private.purchasing_orders WHERE id=o)<>'received' OR (SELECT sum(quantity) FROM inventory_batches WHERE pharmacy_id=s)<>10 THEN RAISE EXCEPTION 'Final receipt did not close order'; END IF;
 -- Reversing an unused receipt is audited and reopens just its unreceived quantity.
 req:=gen_random_uuid();PERFORM supplier_purchasing_action(s,branch,'reverse_receipt',jsonb_build_object('id',r2,'note','Correct invoice fixture'),req);
 PERFORM supplier_purchasing_action(s,branch,'reverse_receipt',jsonb_build_object('id',r2,'note','Correct invoice fixture'),req);
 IF (SELECT sum(quantity) FROM inventory_batches WHERE pharmacy_id=s)<>4 OR (SELECT status FROM afyadawa_private.purchasing_orders WHERE id=o)<>'partial' THEN RAISE EXCEPTION 'Receipt reversal repeated stock deduction'; END IF;
 SELECT id,batch_id INTO item,b FROM afyadawa_private.purchasing_receipt_items WHERE receipt_id=r;
 rt:=supplier_purchasing_action(s,branch,'request_return',jsonb_build_object('item_id',item,'quantity',2,'reason','Wrong supplied product'),gen_random_uuid());
 IF (SELECT quantity FROM inventory_batches WHERE id=b)<>4 THEN RAISE EXCEPTION 'Pending return silently moved stock'; END IF;
 snap:=supplier_purchasing_snapshot(s,branch)->'returns'->0;
 IF NOT (snap ? 'requested_by_name' AND snap ? 'reviewed_by_name')
    OR snap->>'requested_by_name' IS DISTINCT FROM (SELECT nullif(trim(full_name),'') FROM profiles WHERE id=auth.uid())
    OR snap->>'reviewed_by_name' IS NOT NULL THEN RAISE EXCEPTION 'Incorrect pending return actors'; END IF;
 req:=gen_random_uuid();PERFORM supplier_purchasing_action(s,branch,'approve_return',jsonb_build_object('id',rt,'note','Supplier agreed dispatch fixture'),req);
 PERFORM supplier_purchasing_action(s,branch,'approve_return',jsonb_build_object('id',rt,'note','Supplier agreed dispatch fixture'),req);
 IF (SELECT quantity FROM inventory_batches WHERE id=b)<>2 OR (SELECT credit FROM afyadawa_private.purchasing_returns WHERE id=rt)<>236 THEN RAISE EXCEPTION 'Return deduction/credit retry incorrect'; END IF;
 req:=gen_random_uuid();PERFORM supplier_purchasing_action(s,branch,'record_refund',jsonb_build_object('id',rt,'amount',100,'method','bank','reference','ROLLBACK-REFUND'),req);
 PERFORM supplier_purchasing_action(s,branch,'record_refund',jsonb_build_object('id',rt,'amount',100,'method','bank','reference','ROLLBACK-REFUND'),req);
 IF (SELECT sum(amount) FROM afyadawa_private.purchasing_refunds WHERE return_id=rt)<>100 THEN RAISE EXCEPTION 'Refund retry duplicated payment'; END IF;
 denied:=false;BEGIN PERFORM supplier_purchasing_action(s,branch,'record_refund',jsonb_build_object('id',rt,'amount',137,'method','bank','reference','OVER'),gen_random_uuid());EXCEPTION WHEN OTHERS THEN denied:=true;END;IF NOT denied THEN RAISE EXCEPTION 'Excess refund recorded'; END IF;
 denied:=false;BEGIN PERFORM supplier_purchasing_action(s,branch,'reverse_receipt',jsonb_build_object('id',r,'note','Unsafe correction'),gen_random_uuid());EXCEPTION WHEN OTHERS THEN denied:=true;END;IF NOT denied THEN RAISE EXCEPTION 'Returned receipt was reversed'; END IF;
 snap:=supplier_purchasing_snapshot(s,branch);
 IF snap#>>'{returns,0,reviewed_by}' IS DISTINCT FROM auth.uid()::text
    OR snap#>>'{returns,0,reviewed_by_name}' IS DISTINCT FROM (SELECT nullif(trim(full_name),'') FROM profiles WHERE id=auth.uid())
    OR jsonb_array_length(supplier_purchasing_snapshot(s,other_branch)->'returns')<>0 THEN RAISE EXCEPTION 'Incorrect return reviewer or branch scope'; END IF;
 IF jsonb_array_length(snap->'orders')<>1 OR jsonb_array_length(snap->'receipts')<>2 OR jsonb_array_length(snap->'returns')<>1 THEN RAISE EXCEPTION 'Purchase snapshot missing links'; END IF;
 IF jsonb_array_length(supplier_purchasing_snapshot(s,other_branch)->'orders')<>0 THEN RAISE EXCEPTION 'Warehouse records leaked'; END IF;
 -- Several fractional returns must consume exactly the original invoice credit.
 payload:=jsonb_build_object('supplier_id',vendor,'category','wholesale','tax_rate',18,'invoice','ROUNDING-INVOICE','received_date',current_date,'items',jsonb_build_array(jsonb_build_object('product_id',product,'quantity',3,'unit_cost',0.01,'selling_price',150,'batch_number','ROUNDING','expiry_date',current_date+365)));
 r2:=supplier_purchasing_action(s,branch,'receive',payload,gen_random_uuid());
 SELECT id INTO item FROM afyadawa_private.purchasing_receipt_items WHERE receipt_id=r2;
 FOR used_index IN 1..3 LOOP
  PERFORM supplier_purchasing_action(s,branch,'request_return',jsonb_build_object('item_id',item,'quantity',1,'reason','Fractional credit fixture'),gen_random_uuid());
 END LOOP;
 IF (SELECT sum(credit) FROM afyadawa_private.purchasing_returns WHERE item_id=item)<>0.04 THEN RAISE EXCEPTION 'Fractional returns lost or exceeded invoice credit'; END IF;
 PERFORM set_config('request.jwt.claim.sub',staff::text,true);
 denied:=false;BEGIN PERFORM supplier_purchasing_snapshot(s,other_branch);EXCEPTION WHEN OTHERS THEN denied:=true;END;IF NOT denied THEN RAISE EXCEPTION 'Staff crossed warehouse boundary'; END IF;
 payload:=jsonb_build_object('supplier_id',vendor,'category','wholesale','tax_rate',0,'items',jsonb_build_array(jsonb_build_object('product_id',product,'quantity',1,'unit_cost',100)));
 o:=supplier_purchasing_action(s,branch,'save_order',payload,gen_random_uuid());
 PERFORM supplier_purchasing_action(s,branch,'submit_order',jsonb_build_object('id',o,'revision',1),gen_random_uuid());
 IF (SELECT status FROM afyadawa_private.purchasing_orders WHERE id=o)<>'pending' THEN RAISE EXCEPTION 'Staff bypassed approval'; END IF;
 denied:=false;BEGIN PERFORM supplier_purchasing_action(s,branch,'approve_order',jsonb_build_object('id',o,'revision',2),gen_random_uuid());EXCEPTION WHEN OTHERS THEN denied:=true;END;IF NOT denied THEN RAISE EXCEPTION 'Staff self approved'; END IF;
 PERFORM set_config('request.jwt.claim.sub',owner::text,true);
 PERFORM supplier_purchasing_action(s,branch,'approve_order',jsonb_build_object('id',o,'revision',2),gen_random_uuid());
 -- Current native role/subscription checks also apply to previously saved idempotency keys.
 PERFORM set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 denied:=false;BEGIN PERFORM supplier_purchasing_snapshot(s,branch);EXCEPTION WHEN OTHERS THEN denied:=true;END;IF NOT denied THEN RAISE EXCEPTION 'Unrelated account read purchases'; END IF;
 PERFORM set_config('request.jwt.claim.sub',admin::text,true);UPDATE pharmacies SET subscription_ends_at=now()-interval '1 day' WHERE id=s;
 PERFORM set_config('request.jwt.claim.sub',owner::text,true);
 denied:=false;BEGIN PERFORM supplier_purchasing_action(s,branch,'save_order',payload,gen_random_uuid());EXCEPTION WHEN OTHERS THEN denied:=true;END;IF NOT denied THEN RAISE EXCEPTION 'Expired account wrote purchases'; END IF;
 PERFORM set_config('request.jwt.claim.sub',admin::text,true);
END $$;
