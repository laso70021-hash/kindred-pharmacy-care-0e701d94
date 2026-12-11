-- Match the entry service's case-insensitive batch identity during preview too.
DO $$ DECLARE d text; old_key text;
BEGIN
 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO d;
 old_key:='jsonb_build_array(b.product_id::text,b.batch_number,to_char(b.expiry_date,''YYYY-MM-DD''))';
 IF position(old_key IN d)=0 THEN RAISE EXCEPTION 'Batch lookup identity contract changed';END IF;
 d:=replace(d,old_key,'jsonb_build_array(b.product_id::text,lower(trim(b.batch_number)),to_char(b.expiry_date,''YYYY-MM-DD''))');
 d:=replace(d,'jsonb_build_array(pid::text,batch,expiry)','jsonb_build_array(pid::text,lower(trim(batch)),expiry)');
 d:=replace(d,'coalesce(pid::text,sku)||''/''||batch||''/''||expiry','coalesce(pid::text,sku)||''/''||lower(trim(batch))||''/''||expiry');
 EXECUTE d;
END $$;
