DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
CREATE OR REPLACE FUNCTION public.invite_supplier_employee(_pharmacy uuid,_profile uuid,_branches uuid[],_organization boolean,_name text,_email text,_phone text DEFAULT '',_department text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');r pharmacy_access_roles;invite_id uuid;
BEGIN
 PERFORM require_business_permission(_pharmacy,null,'staff.invite',true);
 PERFORM require_business_permission(_pharmacy,null,'staff.roles',true);
 IF length(trim(coalesce(_name,''))) NOT BETWEEN 2 AND 120 OR length(_email)>255 OR _email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR length(coalesce(_phone,''))>80 OR length(coalesce(_department,''))>200 OR coalesce(cardinality(_branches),0)>50 OR _organization IS NULL THEN RAISE EXCEPTION 'Check employee name, email and branch assignment'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier') THEN RAISE EXCEPTION 'Supplier business required'; END IF;
 SELECT * INTO r FROM pharmacy_access_roles WHERE pharmacy_id=_pharmacy AND pharmacy_access_roles.id=_profile;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Choose an existing permission profile from this supplier'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(_branches) b WHERE NOT EXISTS(SELECT 1 FROM branches WHERE branches.id=b AND pharmacy_id=_pharmacy AND is_active)) THEN RAISE EXCEPTION 'Every assigned warehouse must belong to this supplier'; END IF;
 IF cardinality(_branches)=0 AND NOT _organization THEN RAISE EXCEPTION 'Select at least one warehouse or explicitly authorize business-wide access'; END IF;
 IF _organization AND cardinality(_branches)>0 THEN RAISE EXCEPTION 'Choose assigned warehouses or business-wide access'; END IF;
 -- Existing delegation, plan seat limits, duplicate email and invitation guards
 -- apply to this insert. Account creation remains the invited employee's action.
 INSERT INTO pharmacy_invites(pharmacy_id,email,full_name,phone,job_title,role,access_role_id,branch_ids,branch_id,organization_access,employment_status,invited_by)
 VALUES(_pharmacy,lower(trim(_email)),trim(_name),nullif(trim(_phone),''),nullif(trim(_department),''),r.legacy_role,r.id,coalesce(_branches,'{}'),CASE WHEN cardinality(_branches)=1 THEN _branches[1] END,_organization,'active',auth.uid()) RETURNING pharmacy_invites.id INTO invite_id;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'supplier_employee_invited','pharmacy_invites',invite_id::text,jsonb_build_object('profile_id',r.id,'branches',_branches,'organization_access',_organization));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN invite_id;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.invite_supplier_employee(uuid,uuid,uuid[],boolean,text,text,text,text) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions') f WHERE f->>'name'<>'invite_supplier_employee')||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='invite_supplier_employee')) WHERE singleton;

