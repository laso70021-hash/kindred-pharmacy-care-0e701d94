-- Validate permissions once for the locked, fully reviewed import. Reuse the
-- entry service's batch/movement/audit contract without per-row form validation.
DO $$ DECLARE d text; needle text;
BEGIN
 SELECT pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure) INTO d;
 d:=replace(d,'DECLARE source_prior text:=','DECLARE stock_batch uuid;just_created boolean;source_prior text:=');
 d:=replace(d,'PERFORM require_business_permission(_business,_branch,''products.edit'',true);','');
 d:=replace(d,'PERFORM require_business_permission(_business,_branch,''products.create'',true);','');
 needle:='FOR r IN SELECT value FROM jsonb_array_elements(prepared->''rows'') LOOP';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Stock commit loop changed';END IF;
 d:=replace(d,needle,$patch$
 IF _kind='stock' THEN
  PERFORM require_business_permission(_business,_branch,'products.edit',true);
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(prepared->'rows') x WHERE (x->>'create_product')::boolean) THEN
   PERFORM require_business_permission(_business,_branch,'products.create',true);
  END IF;
 END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(prepared->'rows') LOOP
  just_created:=false;$patch$);
 d:=replace(d,'PERFORM set_config(''afyadawa.source_catalogue_import'',source_prior,true);','just_created:=true;PERFORM set_config(''afyadawa.source_catalogue_import'',source_prior,true);');
 needle:='UPDATE products SET sku=coalesce(nullif(trim(sku),''''),r->>''sku''),cost_price=(r->>''cost'')::numeric,selling_price=(r->>''retail'')::numeric,wholesale_price=(r->>''wholesale'')::numeric WHERE id=pid AND pharmacy_id=_business;';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Stock price write contract changed';END IF;
 d:=replace(d,needle,'IF NOT just_created THEN '||needle||'END IF;');
 needle:='PERFORM save_business_entry(_business,''batches'',jsonb_build_object(''product_sku'',r->>''sku'',''branch_code'',branch_code,''batch_number'',r->>''batch_number'',''expiry_date'',r->>''expiry_date'',''quantity'',r->>''quantity'',''cost_per_unit'',r->>''cost''),NULL);';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Stock receipt contract changed';END IF;
 d:=replace(d,needle,$patch$
 PERFORM pg_advisory_xact_lock(hashtextextended(_business::text||pid::text||_branch::text||lower(trim(r->>'batch_number')),932));
 IF EXISTS(SELECT 1 FROM inventory_batches b WHERE b.pharmacy_id=_business AND b.product_id=pid AND b.branch_id=_branch AND lower(trim(b.batch_number))=lower(trim(r->>'batch_number'))) THEN RAISE EXCEPTION 'Batch already exists; use stock correction';END IF;
 INSERT INTO inventory_batches(pharmacy_id,product_id,branch_id,batch_number,quantity,cost_per_unit,expiry_date,received_date)
 VALUES(_business,pid,_branch,r->>'batch_number',(r->>'quantity')::integer,(r->>'cost')::numeric,(r->>'expiry_date')::date,current_date) RETURNING id INTO stock_batch;
 INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,notes,created_by)
 VALUES(_business,pid,stock_batch,'stock_in',(r->>'quantity')::integer,'Opening stock / batch receipt',auth.uid());
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id) VALUES(_business,auth.uid(),'created','batches',stock_batch::text);
 $patch$);EXECUTE d;

 -- Ordinary receiving uses the same lock as bulk receiving.
 SELECT pg_get_functiondef('afyadawa_auth_impl.source_b7f4b280b6c8bb6a91db(uuid,text,jsonb,uuid)'::regprocedure) INTO d;
 needle:='IF EXISTS(SELECT 1 FROM inventory_batches WHERE pharmacy_id=_pharmacy AND product_id=v_product AND branch_id=v_branch AND lower(batch_number)=lower(_row->>''batch_number''))';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Ordinary receiving duplicate guard changed';END IF;
 EXECUTE replace(d,needle,'PERFORM pg_advisory_xact_lock(hashtextextended(_pharmacy::text||v_product::text||v_branch::text||lower(trim(_row->>''batch_number'')),932)); '||needle);
END $$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'='enterprise_commit_import' THEN
 jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
 FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
