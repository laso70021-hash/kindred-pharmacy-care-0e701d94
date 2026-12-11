-- New catalogue products retain the source Code as their visible SKU too.
-- Existing catalogue matches and external-code aliases are unchanged.
DO $$ DECLARE d text;needle text;
BEGIN
 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO d;
 needle:='sku:=CASE WHEN cfg.code_mode=''sku'' THEN v_code ELSE ''EL-''||substr(md5(v_code),1,20) END;';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Source code SKU assignment changed';END IF;
 EXECUTE replace(d,needle,'sku:=v_code;');
END $$;
