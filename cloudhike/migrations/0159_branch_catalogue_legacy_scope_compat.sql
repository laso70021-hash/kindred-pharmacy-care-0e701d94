-- Bring older production save_business_entry permission scoping up to the
-- contract consumed by 0158. This is a no-op once 0158 has already applied.
DO $$
DECLARE
 impl regprocedure;
 source_name text;
 d text;
 old_scope text;
 new_scope text;
BEGIN
 source_name:=(regexp_match(pg_get_functiondef('public.save_business_entry(uuid,text,jsonb,uuid)'::regprocedure),
   'afyadawa_auth_impl\.([a-z0-9_]+)\('))[1];
 impl:=to_regprocedure(format('afyadawa_auth_impl.%I(uuid,text,jsonb,uuid)',source_name));
 IF impl IS NULL THEN RAISE EXCEPTION 'save_business_entry implementation not found'; END IF;
 d:=pg_get_functiondef(impl);
 old_scope:='CASE WHEN _module=''batches'' THEN (SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(trim(_row->>''branch_code'')) LIMIT 1) ELSE NULL END';
 new_scope:='CASE WHEN _module=''batches'' OR (_module=''products'' AND _id IS NULL) OR (_module=''categories'' AND nullif(btrim(_row->>''branch_code''),'''') IS NOT NULL) THEN (SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(trim(_row->>''branch_code'')) LIMIT 1) ELSE NULL END';
 IF position(new_scope IN d)>0 THEN
  NULL;
 ELSIF position(old_scope IN d)>0 THEN
  d:=replace(d,old_scope,new_scope);
  EXECUTE d;
 ELSE
  RAISE EXCEPTION 'Legacy save_business_entry branch permission contract changed';
 END IF;
END $$;
