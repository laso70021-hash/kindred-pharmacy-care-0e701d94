-- Disambiguate row input variables from catalogue/code-table columns.
DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO d;
 d:=replace(d,'code text;name text;','v_code text;v_name text;');
 d:=replace(d,'name:=trim','v_name:=trim');d:=replace(d,'code:=trim','v_code:=trim');
 d:=replace(d,'IF name=','IF v_name=');d:=replace(d,'length(name)','length(v_name)');d:=replace(d,'lower(name)','lower(v_name)');
 d:=replace(d,'IF code=','IF v_code=');d:=replace(d,'products.sku=code','products.sku=v_code');d:=replace(d,'c.code=code','c.code=v_code');
 d:=replace(d,'''name'',name,','''name'',v_name,');d:=replace(d,'''code'',code,','''code'',v_code,');EXECUTE d;
END $$;
