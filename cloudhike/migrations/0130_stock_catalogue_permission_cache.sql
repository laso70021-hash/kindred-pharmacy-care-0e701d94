-- Check new-product permission once per preview, not once per spreadsheet row.
DO $$ DECLARE d text; needle text;
BEGIN
 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO d;
 needle:='DECLARE incoming_codes jsonb:=';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Stock catalogue permission contract changed';END IF;
 d:=replace(d,needle,'DECLARE create_allowed boolean; incoming_codes jsonb:=');
 needle:='PERFORM require_business_permission(_business,_branch,''products.create'',true);';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Stock catalogue creation guard changed';END IF;
 d:=replace(d,needle,'IF create_allowed IS NULL THEN create_allowed:=false; '||needle||' create_allowed:=true;END IF; IF NOT create_allowed THEN RAISE EXCEPTION ''Product creation permission required'' USING ERRCODE=''42501'';END IF;');
 EXECUTE d;
END $$;
