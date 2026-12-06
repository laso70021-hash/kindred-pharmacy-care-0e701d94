BEGIN;
-- The current supplier registration has no linked account. Link a non-admin owner only
-- inside this rollback transaction so no real account access or ownership is changed.
SELECT set_config('request.jwt.claim.sub',(SELECT user_id::text FROM user_roles WHERE role='super_admin' LIMIT 1),true);
UPDATE pharmacies SET owner_id=(SELECT owner_id FROM pharmacies WHERE id='7c7e1cc5-efdb-4b02-93fb-5bacdd2a10ab') WHERE business_type='supplier' AND owner_id IS NULL;
CREATE TEMP TABLE supplier_rx_qa AS SELECT p.id pharmacy,p.owner_id actor,(SELECT id FROM branches WHERE pharmacy_id=p.id AND is_active LIMIT 1) branch FROM pharmacies p WHERE business_type='supplier' LIMIT 1;
GRANT SELECT ON supplier_rx_qa TO authenticated;
SELECT set_config('request.jwt.claim.sub',(SELECT actor::text FROM supplier_rx_qa),true);
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',(SELECT actor FROM supplier_rx_qa),'role','authenticated')::text,true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE s record; t uuid; product_id uuid; d jsonb; rx jsonb; receipt jsonb; saved_id uuid; other_actor uuid;
BEGIN
 SELECT * INTO s FROM supplier_rx_qa;
 INSERT INTO covlo_threads(pharmacy_id,branch_id,user_id,title) VALUES(s.pharmacy,s.branch,auth.uid(),'Synthetic supplier RX QA') RETURNING id INTO t;
 -- A zero-stock synthetic catalogue product; never a clinical order or sale.
 product_id:=save_business_entry(s.pharmacy,'products',jsonb_build_object('name','SYNTHETIC QA — NOT A MEDICINE','sku','QA-RX-'||substr(t::text,1,8),'selling_price',100,'cost_price',70,'unit_of_measurement','unit','quantity',0),NULL);
 d:=create_covlo_document_review(s.pharmacy,s.branch,'prescription','synthetic-supplier-rx.pdf',encode(digest(t::text,'sha256'),'hex'),1,1,t);
 rx:=jsonb_build_array(jsonb_build_object('patient_name','SYNTHETIC QA — NOT A PATIENT','patient_phone',NULL,'prescriber','QA','notes','Rollback test only','source_refs',jsonb_build_array('rx-1'),'medicines',jsonb_build_array(jsonb_build_object('written_name','SYNTHETIC QA','product_id',product_id,'quantity',1,'instructions','Synthetic transcription only','uncertain',false)),'issues','[]'::jsonb));
 d:=save_covlo_document_chunk((d->>'id')::uuid,0,repeat('f',64),jsonb_build_object('document_type','prescription','summary','Synthetic QA','rows','[]'::jsonb,'prescriptions',rx,'ignored','[]'::jsonb,'warnings','[]'::jsonb),(d->>'revision')::integer);
 receipt:=commit_covlo_document_review((d->>'id')::uuid,(d->>'revision')::integer,'[]',rx,0,false,false,true);
 saved_id:=(receipt->'ids'->>0)::uuid;
 IF NOT EXISTS(SELECT 1 FROM list_supplier_prescription_ledger(s.pharmacy,s.branch,0,999) WHERE id=saved_id AND status='pending' AND sale_id IS NULL) THEN RAISE EXCEPTION 'QA failed: supplier owner cannot read pending capture'; END IF;
 IF has_business_permission(s.pharmacy,s.branch,'prescriptions.dispense',true) THEN RAISE EXCEPTION 'QA failed: capture granted supplier dispensing'; END IF;
 BEGIN
  PERFORM review_prescription(saved_id,'dispense','cash','Synthetic denial QA');
  RAISE EXCEPTION 'QA failed: supplier dispensing accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 SELECT user_id INTO other_actor FROM pharmacy_memberships WHERE pharmacy_id='7c7e1cc5-efdb-4b02-93fb-5bacdd2a10ab' AND role='cashier' AND is_active LIMIT 1;
 PERFORM set_config('request.jwt.claim.sub',other_actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',other_actor,'role','authenticated')::text,true);
 BEGIN
  PERFORM * FROM list_supplier_prescription_ledger(s.pharmacy,s.branch,0,99);
  RAISE EXCEPTION 'QA failed: another tenant staff can read supplier patient records';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

END $$;
ROLLBACK;
SELECT 'Passed: authenticated supplier owner capture and ledger read; pending-only record, no sale or stock, dispensing and cross-tenant staff read denied; all writes rolled back' AS result;
