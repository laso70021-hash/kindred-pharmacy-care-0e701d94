-- Synthetic QA only. Every write, notification and audit row is rolled back.
BEGIN;
CREATE TEMP TABLE covlo_qa_scope AS
 SELECT p.id pharmacy,p.owner_id actor,(SELECT id FROM branches WHERE pharmacy_id=p.id AND is_active ORDER BY is_main DESC,id LIMIT 1) branch,
 (SELECT id FROM branches WHERE pharmacy_id<>p.id AND is_active LIMIT 1) other_branch
 FROM pharmacies p WHERE p.id='7c7e1cc5-efdb-4b02-93fb-5bacdd2a10ab';
GRANT SELECT ON covlo_qa_scope TO authenticated;
SELECT set_config('request.jwt.claim.sub',(SELECT actor::text FROM covlo_qa_scope),true);
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',(SELECT actor FROM covlo_qa_scope),'role','authenticated')::text,true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE s record; t uuid; d jsonb; r jsonb; approved jsonb; receipt jsonb; saved_id uuid; before_attendance integer; p products; rx jsonb; staff_id uuid; staff_branch uuid;
BEGIN
 SELECT * INTO s FROM covlo_qa_scope;
 IF s.branch IS NULL OR s.actor IS NULL OR is_platform_admin() THEN RAISE EXCEPTION 'QA requires an ordinary business owner and active branch'; END IF;
 SELECT count(*) INTO before_attendance FROM employee_shifts WHERE pharmacy_id=s.pharmacy;
 INSERT INTO covlo_threads(pharmacy_id,branch_id,user_id,title) VALUES(s.pharmacy,s.branch,auth.uid(),'Synthetic document security QA') RETURNING id INTO t;
 BEGIN
  PERFORM create_covlo_document_review(s.pharmacy,s.other_branch,'inventory','qa.pdf',repeat('a',64),1,1,t);
  RAISE EXCEPTION 'QA failed: cross-tenant branch accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE 'QA failed:%' THEN RAISE; END IF; END;
 d:=create_covlo_document_review(s.pharmacy,s.branch,'inventory','synthetic-qa.pdf',repeat('a',64),1,1,t);
 approved:=jsonb_build_array(jsonb_build_object('existing_product_id',NULL,'source_name','SYNTHETIC QA PRODUCT','name','SYNTHETIC QA PRODUCT','sku','COVLO-QA-'||substr(t::text,1,8),'generic_name',NULL,'brand_name',NULL,'dosage_form','tablet','strength',NULL,'unit_of_measurement','tablet','packaging',NULL,'category_name',NULL,'quantity',2,'cost_price',100,'selling_price',150,'batch_number',NULL,'expiry_date',NULL,'source_refs',jsonb_build_array('row-1'),'suggested_fields','[]'::jsonb,'issues','[]'::jsonb));
 r:=jsonb_build_object('document_type','inventory','summary','Synthetic test','rows',approved,'prescriptions','[]'::jsonb,'ignored','[]'::jsonb,'warnings','[]'::jsonb);
 d:=save_covlo_document_chunk((d->>'id')::uuid,0,repeat('b',64),r,(d->>'revision')::integer);
 IF save_covlo_document_chunk((d->>'id')::uuid,0,repeat('b',64),r,1)->>'revision'<>d->>'revision' THEN RAISE EXCEPTION 'QA failed: section replay was not idempotent'; END IF;
 BEGIN
  PERFORM commit_covlo_document_review((d->>'id')::uuid,(d->>'revision')::integer,approved,'[]',0,false,false,false);
  RAISE EXCEPTION 'QA failed: missing confirmation accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE 'QA failed:%' THEN RAISE; END IF; END;
 BEGIN
  PERFORM commit_covlo_document_review((d->>'id')::uuid,1,approved,'[]',0,false,false,true);
  RAISE EXCEPTION 'QA failed: stale revision accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN
  PERFORM commit_covlo_document_review((d->>'id')::uuid,(d->>'revision')::integer,approved,'[]',0,true,false,true);
  RAISE EXCEPTION 'QA failed: receiving stock without batch/expiry accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE 'QA failed:%' THEN RAISE; END IF; END;
 receipt:=commit_covlo_document_review((d->>'id')::uuid,(d->>'revision')::integer,approved,'[]',0,false,false,true);
 IF receipt->>'products_created'<>'1' THEN RAISE EXCEPTION 'QA failed: approved catalogue row not inserted'; END IF;
 IF commit_covlo_document_review((d->>'id')::uuid,(d->>'revision')::integer,approved,'[]',0,false,false,true)<>receipt THEN RAISE EXCEPTION 'QA failed: commit replay changed receipt'; END IF;
 SELECT * INTO p FROM products WHERE pharmacy_id=s.pharmacy AND sku=approved->0->>'sku';
 IF p.id IS NULL OR EXISTS(SELECT 1 FROM inventory_batches WHERE product_id=p.id) THEN RAISE EXCEPTION 'QA failed: catalogue-only import created stock'; END IF;
 -- A second review of the same file must not duplicate inventory.
 d:=create_covlo_document_review(s.pharmacy,s.branch,'inventory','renamed-file.pdf',repeat('a',64),1,1,t);
 d:=save_covlo_document_chunk((d->>'id')::uuid,0,repeat('b',64),r,(d->>'revision')::integer);
 BEGIN
  PERFORM commit_covlo_document_review((d->>'id')::uuid,(d->>'revision')::integer,approved,'[]',0,false,false,true);
  RAISE EXCEPTION 'QA failed: duplicate file accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE 'QA failed:%' THEN RAISE; END IF; END;
 -- Prescription capture creates a pending ledger entry and no sale/stock movement.
 d:=create_covlo_document_review(s.pharmacy,s.branch,'prescription','synthetic-rx.pdf',repeat('c',64),1,1,t);
 rx:=jsonb_build_array(jsonb_build_object('patient_name','SYNTHETIC QA — NOT A PATIENT','patient_phone',NULL,'prescriber','Synthetic QA','notes','Rollback test only','source_refs',jsonb_build_array('rx-1'),'medicines',jsonb_build_array(jsonb_build_object('written_name',p.name,'product_id',p.id,'quantity',1,'instructions','Synthetic transcription only','uncertain',false)),'issues','[]'::jsonb));
 r:=jsonb_build_object('document_type','prescription','summary','Synthetic QA','rows','[]'::jsonb,'prescriptions',rx,'ignored','[]'::jsonb,'warnings','[]'::jsonb);
 d:=save_covlo_document_chunk((d->>'id')::uuid,0,repeat('d',64),r,(d->>'revision')::integer);
 receipt:=commit_covlo_document_review((d->>'id')::uuid,(d->>'revision')::integer,'[]',rx,0,false,false,true);
 saved_id:=(receipt->'ids'->>0)::uuid;
 IF NOT EXISTS(SELECT 1 FROM prescriptions WHERE id=saved_id AND status='pending' AND sale_id IS NULL AND created_by=auth.uid()) THEN RAISE EXCEPTION 'QA failed: prescription bypassed pending clinical review'; END IF;
 IF (SELECT count(*) FROM employee_shifts WHERE pharmacy_id=s.pharmacy)<>before_attendance THEN RAISE EXCEPTION 'QA failed: document workflow changed attendance'; END IF;
 DELETE FROM covlo_threads WHERE id=t;
 IF NOT EXISTS(SELECT 1 FROM covlo_document_reviews WHERE id=(d->>'id')::uuid AND status='committed' AND thread_id IS NULL) THEN RAISE EXCEPTION 'QA failed: chat deletion erased the committed document receipt'; END IF;

 SELECT user_id,coalesce(branch_id,branch_ids[1]) INTO staff_id,staff_branch FROM pharmacy_memberships WHERE pharmacy_id=s.pharmacy AND is_active AND role='cashier' LIMIT 1;
 IF staff_id IS NULL OR staff_branch IS NULL THEN RAISE EXCEPTION 'QA requires an assigned cashier'; END IF;
 PERFORM set_config('request.jwt.claim.sub',staff_id::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',staff_id,'role','authenticated')::text,true);
 IF EXISTS(SELECT 1 FROM covlo_document_reviews WHERE id=(d->>'id')::uuid) THEN RAISE EXCEPTION 'QA failed: staff can read another user private document review'; END IF;
 IF has_business_permission(s.pharmacy,staff_branch,'products.import',true) THEN RAISE EXCEPTION 'QA requires cashier without import permission'; END IF;
 BEGIN
  PERFORM create_covlo_document_review(s.pharmacy,staff_branch,'inventory','staff-denial.pdf',repeat('e',64),1,1,gen_random_uuid());
  RAISE EXCEPTION 'QA failed: unauthorized staff import accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE 'QA failed:%' THEN RAISE; END IF; END;

END $$;
ROLLBACK;
SELECT 'Passed: private-review RLS, unauthorized staff denial, branch denial, confirmation, revisions, section/commit replay, duplicate file denial, catalogue-only stock, pending prescription, no attendance side effects, chat deletion retaining receipts; all QA writes rolled back' AS result;
