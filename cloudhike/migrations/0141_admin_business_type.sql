CREATE TABLE afyadawa_private.business_type_changes(
 actor_id uuid NOT NULL,request_id uuid NOT NULL,business_id uuid NOT NULL REFERENCES public.pharmacies(id),
 payload jsonb NOT NULL,result jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,request_id));
ALTER TABLE afyadawa_private.business_type_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.business_type_changes FORCE ROW LEVEL SECURITY;
CREATE POLICY native_only ON afyadawa_private.business_type_changes FOR ALL
 USING(current_setting('afyadawa.rpc_definer',true)='on') WITH CHECK(current_setting('afyadawa.rpc_definer',true)='on');
REVOKE ALL ON afyadawa_private.business_type_changes FROM PUBLIC;

CREATE FUNCTION public.admin_change_business_type(_business uuid,_expected_type text,_type text,_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');actor uuid:=auth.uid();
 p pharmacies;previous afyadawa_private.business_type_changes;payload jsonb;answer jsonb;old_role user_role;new_role user_role;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF actor IS NULL OR NOT is_platform_admin() THEN RAISE EXCEPTION 'Platform administrator required' USING ERRCODE='42501';END IF;
 IF _business IS NULL OR _request IS NULL OR _type IS NULL OR _type NOT IN('pharmacy','supplier') OR _expected_type IS NULL OR _expected_type NOT IN('pharmacy','supplier') THEN RAISE EXCEPTION 'Choose Pharmacy or Supplier';END IF;
 SELECT * INTO p FROM pharmacies WHERE id=_business FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Business not found';END IF;
 payload:=jsonb_build_object('business',_business,'expected',_expected_type,'type',_type);
 SELECT * INTO previous FROM afyadawa_private.business_type_changes WHERE actor_id=actor AND request_id=_request;
 IF FOUND THEN
  IF previous.payload IS DISTINCT FROM payload THEN RAISE EXCEPTION 'Request key already used for another change';END IF;
  PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN previous.result;
 END IF;
 IF p.business_type IS DISTINCT FROM _expected_type THEN RAISE EXCEPTION 'Business type changed since you opened this form. Reload the business list and try again.';END IF;
 answer:=jsonb_build_object('id',p.id,'previous_type',p.business_type,'business_type',_type,'changed',p.business_type IS DISTINCT FROM _type);
 IF p.business_type IS DISTINCT FROM _type THEN
  UPDATE pharmacies SET business_type=_type,settings=jsonb_set(coalesce(settings,'{}'),'{account_type}',to_jsonb(_type)),updated_at=clock_timestamp() WHERE id=p.id;
  -- Reconcile only provider roles. Preserve all other businesses and staff access.
  IF p.owner_id IS NOT NULL AND p.status IN('active','trial','suspended') AND EXISTS(SELECT 1 FROM auth.users WHERE id=p.owner_id AND email_confirmed_at IS NOT NULL) THEN
   old_role:=CASE WHEN p.business_type='supplier' THEN 'supplier'::user_role ELSE 'pharmacy_owner'::user_role END;
   new_role:=CASE WHEN _type='supplier' THEN 'supplier'::user_role ELSE 'pharmacy_owner'::user_role END;
   INSERT INTO user_roles(user_id,role) VALUES(p.owner_id,new_role) ON CONFLICT DO NOTHING;
   DELETE FROM user_roles WHERE user_id=p.owner_id AND role=old_role AND NOT EXISTS(SELECT 1 FROM pharmacies WHERE owner_id=p.owner_id AND business_type=p.business_type);
  END IF;
  INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details)
  VALUES(p.id,actor,'business_type_changed','pharmacies',p.id::text,jsonb_build_object('before',p.business_type,'after',_type,'request',_request));
 END IF;
 INSERT INTO afyadawa_private.business_type_changes(actor_id,request_id,business_id,payload,result) VALUES(actor,_request,p.id,payload,answer);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.admin_change_business_type(uuid,text,text,uuid) FROM PUBLIC;

-- Existing dashboard polling must see architecture changes even when an owner
-- already has both provider roles for different businesses.
DO $$ DECLARE d text;needle text;BEGIN
 SELECT pg_get_functiondef('public.my_dashboard_roles()'::regprocedure) INTO d;
 needle:='  RETURN answer;';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Dashboard role refresh boundary changed';END IF;
 d:=replace(d,needle,$patch$  answer:=answer||jsonb_build_object('business_types',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'type',p.business_type) ORDER BY p.id),'[]') FROM pharmacies p WHERE p.owner_id=auth.uid() OR EXISTS(SELECT 1 FROM pharmacy_memberships m WHERE m.pharmacy_id=p.id AND m.user_id=auth.uid())));
  RETURN answer;$patch$);
 EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(CASE WHEN f->>'name'='my_dashboard_roles' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.my_dashboard_roles()'::regprocedure))) ELSE f END),'[]') FROM jsonb_array_elements(document->'functions')f WHERE f->>'name'<>'admin_change_business_type')||
 (SELECT jsonb_build_array(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid='public.admin_change_business_type(uuid,text,text,uuid)'::regprocedure)) WHERE singleton;
