DO $$ DECLARE supplier uuid;actor uuid;buyer uuid;buyer_actor uuid;other_actor uuid;mid uuid;mid2 uuid;mid3 uuid;reply uuid;before_supplier integer;before_buyer integer;before_other integer;summary jsonb;denied boolean;
BEGIN
 SELECT o.supplier_id,s.owner_id,o.buyer_pharmacy_id,b.owner_id INTO supplier,actor,buyer,buyer_actor
 FROM wholesale_orders o JOIN pharmacies s ON s.id=o.supplier_id JOIN pharmacies b ON b.id=o.buyer_pharmacy_id
 WHERE s.business_type='supplier' AND pharmacy_is_current(s.id) AND pharmacy_is_current(b.id) AND s.owner_id IS NOT NULL AND b.owner_id IS NOT NULL LIMIT 1;
 IF supplier IS NULL THEN RAISE EXCEPTION 'Current buyer and supplier fixture required'; END IF;
 PERFORM set_config('request.jwt.claim.role','authenticated',true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);before_supplier:=(business_chat_unread(supplier)->>'total')::integer;
 SELECT user_id INTO other_actor FROM user_roles WHERE role='super_admin' AND user_id<>actor LIMIT 1;
 IF other_actor IS NOT NULL THEN PERFORM set_config('request.jwt.claim.sub',other_actor::text,true);before_other:=(business_chat_unread(supplier)->>'total')::integer;END IF;
 PERFORM set_config('request.jwt.claim.sub',buyer_actor::text,true);before_buyer:=(business_chat_unread(buyer)->>'total')::integer;
 mid:=send_business_chat_message(buyer,supplier,'buyer','Unread fixture one',gen_random_uuid(),NULL);
 mid2:=send_business_chat_message(buyer,supplier,'buyer','Unread fixture two',gen_random_uuid(),NULL);
 IF (business_chat_unread(buyer)->>'total')::integer<>before_buyer THEN RAISE EXCEPTION 'Own outgoing messages counted as unread'; END IF;
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 PERFORM set_config('afyadawa.rpc_definer','off',true);summary:=business_chat_unread(supplier);
 IF current_setting('afyadawa.rpc_definer',true)<>'off' THEN RAISE EXCEPTION 'Unread count leaked trusted flag'; END IF;
 IF (summary->>'total')::integer<>before_supplier+2 THEN RAISE EXCEPTION 'Supplier unread count missing incoming messages'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(summary->'conversations') c WHERE c->>'buyerId'=buyer::text AND c->>'supplierId'=supplier::text AND c->>'side'='supplier' AND (c->>'unread')::integer>=2) THEN RAISE EXCEPTION 'Per-conversation unread count missing'; END IF;
 PERFORM update_business_chat_activity(buyer,supplier,'supplier',gen_random_uuid(),false,ARRAY[mid]);
 IF (business_chat_unread(supplier)->>'total')::integer<>before_supplier+1 THEN RAISE EXCEPTION 'Viewing one message did not clear exactly one unread'; END IF;
 PERFORM update_business_chat_activity(buyer,supplier,'supplier',gen_random_uuid(),false,ARRAY[mid]);
 IF (business_chat_unread(supplier)->>'total')::integer<>before_supplier+1 THEN RAISE EXCEPTION 'Repeated view decremented unread twice'; END IF;
 IF other_actor IS NOT NULL THEN
  PERFORM set_config('request.jwt.claim.sub',other_actor::text,true);
  IF (business_chat_unread(supplier)->>'total')::integer<>before_other+2 THEN RAISE EXCEPTION 'One user cleared another user unread count'; END IF;
 END IF;
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 reply:=send_business_chat_message(buyer,supplier,'supplier','Unread fixture reply',gen_random_uuid(),mid);
 PERFORM set_config('request.jwt.claim.sub',buyer_actor::text,true);
 IF (business_chat_unread(buyer)->>'total')::integer<>before_buyer+1 THEN RAISE EXCEPTION 'Pharmacy unread reply missing'; END IF;
 mid3:=send_business_chat_message(buyer,supplier,'buyer','New message after viewing',gen_random_uuid(),NULL);
 PERFORM update_business_chat_activity(buyer,supplier,'buyer',gen_random_uuid(),false,ARRAY[reply]);
 IF (business_chat_unread(buyer)->>'total')::integer<>before_buyer THEN RAISE EXCEPTION 'Pharmacy view did not clear unread reply'; END IF;
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 IF (business_chat_unread(supplier)->>'total')::integer<>before_supplier+2 THEN RAISE EXCEPTION 'New message after viewing did not alert'; END IF;
 PERFORM update_business_chat_activity(buyer,supplier,'supplier',gen_random_uuid(),false,ARRAY[mid2,mid3]);
 IF (business_chat_unread(supplier)->>'total')::integer<>before_supplier THEN RAISE EXCEPTION 'Viewed messages remain unread'; END IF;
 PERFORM set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 denied:=false;BEGIN PERFORM business_chat_unread(supplier);EXCEPTION WHEN insufficient_privilege THEN denied:=true;END;
 IF NOT denied THEN RAISE EXCEPTION 'Unrelated user read tenant unread counts'; END IF;
END $$;
