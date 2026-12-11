-- The same product/batch cannot be received twice by changing its expiry text.
DO $$ DECLARE d text;needle text;
BEGIN
 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO d;
 needle:='jsonb_build_array(b.product_id::text,lower(trim(b.batch_number)),to_char(b.expiry_date,''YYYY-MM-DD''))';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Batch preview lookup changed';END IF;
 d:=replace(d,needle,'jsonb_build_array(b.product_id::text,lower(trim(b.batch_number)))');
 d:=replace(d,'jsonb_build_array(pid::text,lower(trim(batch)),expiry)','jsonb_build_array(pid::text,lower(trim(batch)))');
 d:=replace(d,'||lower(trim(batch))||''/''||expiry END;','||lower(trim(batch)) END;');
 EXECUTE d;
END $$;
