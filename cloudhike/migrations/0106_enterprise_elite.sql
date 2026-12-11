-- Optional business-specific services. Existing plans and business records are unchanged.
CREATE TABLE afyadawa_private.enterprise_configurations(
 business_id uuid PRIMARY KEY REFERENCES public.pharmacies(id),active boolean NOT NULL DEFAULT false,
 ends_at timestamptz,features text[] NOT NULL DEFAULT '{}',
 max_branches integer CHECK(max_branches BETWEEN 1 AND 100000),max_employees integer CHECK(max_employees BETWEEN 1 AND 1000000),
 ai_monthly_tokens integer CHECK(ai_monthly_tokens BETWEEN 0 AND 2000000000),price_tzs numeric(18,2) CHECK(price_tzs>=0 AND price_tzs<'Infinity'),
 billing_period text NOT NULL DEFAULT 'annual' CHECK(billing_period IN('monthly','annual','custom')),
 retail_markup numeric(12,4) NOT NULL DEFAULT 0 CHECK(retail_markup BETWEEN 0 AND 100000),
 wholesale_markup numeric(12,4) NOT NULL DEFAULT 0 CHECK(wholesale_markup BETWEEN 0 AND 100000),
 allow_price_override boolean NOT NULL DEFAULT true,code_mode text NOT NULL DEFAULT 'external' CHECK(code_mode IN('sku','external')),
 note text NOT NULL DEFAULT '' CHECK(length(note)<=2000),revision integer NOT NULL DEFAULT 1,
 updated_by uuid NOT NULL,updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(features <@ ARRAY['custom_imports','custom_pricing','import_ai','forecasting','ai','delivery']::text[])
);
CREATE TABLE afyadawa_private.enterprise_requests(business_id uuid NOT NULL,actor_id uuid NOT NULL,request_id uuid NOT NULL,payload jsonb NOT NULL,result jsonb NOT NULL,PRIMARY KEY(business_id,actor_id,request_id));
CREATE TABLE afyadawa_private.enterprise_imports(id uuid PRIMARY KEY,business_id uuid NOT NULL REFERENCES public.pharmacies(id),branch_id uuid NOT NULL REFERENCES public.branches(id),kind text NOT NULL,fingerprint text NOT NULL,rows integer NOT NULL,actor_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(business_id,branch_id,kind,fingerprint));
CREATE TABLE afyadawa_private.enterprise_product_codes(business_id uuid NOT NULL REFERENCES public.pharmacies(id),code text NOT NULL,product_id uuid NOT NULL REFERENCES public.products(id),PRIMARY KEY(business_id,code));
DO $$ DECLARE t text;BEGIN FOREACH t IN ARRAY ARRAY['enterprise_configurations','enterprise_requests','enterprise_imports','enterprise_product_codes'] LOOP
 EXECUTE format('ALTER TABLE afyadawa_private.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('ALTER TABLE afyadawa_private.%I FORCE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY native_only ON afyadawa_private.%I FOR ALL USING(current_setting(''afyadawa.rpc_definer'',true)=''on'') WITH CHECK(current_setting(''afyadawa.rpc_definer'',true)=''on'')',t);
 EXECUTE format('REVOKE ALL ON afyadawa_private.%I FROM PUBLIC',t);
END LOOP;END $$;

CREATE FUNCTION afyadawa_private.enterprise_active(_business uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM afyadawa_private.enterprise_configurations WHERE business_id=_business AND active AND(ends_at IS NULL OR ends_at>now()))
$$;
REVOKE ALL ON FUNCTION afyadawa_private.enterprise_active(uuid) FROM PUBLIC;

CREATE FUNCTION public.enterprise_configuration(_business uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');answer jsonb;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';END IF;
 IF _business IS NULL THEN
  IF NOT is_platform_admin() THEN RAISE EXCEPTION 'Platform administrator required' USING ERRCODE='42501';END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'business_type',p.business_type,'account_type',coalesce(p.settings->>'account_type',p.business_type),'business_category',coalesce(p.settings->>'business_category','Medicine'),'configuration',to_jsonb(e)) ORDER BY p.name,p.id),'[]') INTO answer FROM pharmacies p LEFT JOIN afyadawa_private.enterprise_configurations e ON e.business_id=p.id;
 ELSE
  IF NOT(is_platform_admin() OR user_belongs_to_pharmacy(_business)) THEN RAISE EXCEPTION 'Business access denied' USING ERRCODE='42501';END IF;
  SELECT to_jsonb(e)-CASE WHEN is_platform_admin() THEN ARRAY[]::text[] ELSE ARRAY['note','updated_by'] END INTO answer FROM afyadawa_private.enterprise_configurations e WHERE business_id=_business;
 END IF;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.admin_save_enterprise(_business uuid,_revision integer,_payload jsonb,_request uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');old afyadawa_private.enterprise_configurations;answer jsonb;request_row afyadawa_private.enterprise_requests;f text;branches integer;staff integer;features text[];
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF auth.uid() IS NULL OR NOT is_platform_admin() THEN RAISE EXCEPTION 'Platform administrator required' USING ERRCODE='42501';END IF;
 IF _request IS NULL OR _payload IS NULL OR jsonb_typeof(_payload)<>'object' THEN RAISE EXCEPTION 'Configuration and request required';END IF;
 PERFORM 1 FROM pharmacies WHERE id=_business FOR UPDATE;IF NOT FOUND THEN RAISE EXCEPTION 'Business not found';END IF;
 SELECT * INTO request_row FROM afyadawa_private.enterprise_requests WHERE business_id=_business AND actor_id=auth.uid() AND request_id=_request;
 IF FOUND THEN
  IF request_row.payload IS DISTINCT FROM jsonb_build_object('revision',_revision,'configuration',_payload) THEN RAISE EXCEPTION 'Request key already used';END IF;
  PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN request_row.result;
 END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(_payload) k WHERE k NOT IN('active','ends_at','features','max_branches','max_employees','ai_monthly_tokens','price_tzs','billing_period','retail_markup','wholesale_markup','allow_price_override','code_mode','note')) THEN RAISE EXCEPTION 'Unknown configuration field';END IF;
 SELECT * INTO old FROM afyadawa_private.enterprise_configurations WHERE business_id=_business FOR UPDATE;
 IF coalesce(old.revision,0) IS DISTINCT FROM _revision THEN RAISE EXCEPTION 'Configuration changed. Reload before saving' USING ERRCODE='40001';END IF;
 SELECT coalesce(array_agg(value),ARRAY[]::text[]) INTO features FROM jsonb_array_elements_text(_payload->'features');
 IF EXISTS(SELECT 1 FROM unnest(features) v WHERE v NOT IN('custom_imports','custom_pricing','import_ai','forecasting','ai','delivery')) THEN RAISE EXCEPTION 'Unsupported enterprise feature';END IF;
 SELECT count(*) INTO branches FROM public.branches WHERE pharmacy_id=_business AND is_active;
 SELECT (SELECT count(*) FROM pharmacy_memberships WHERE pharmacy_id=_business AND is_active)+(SELECT count(*) FROM pharmacy_invites WHERE pharmacy_id=_business AND accepted_at IS NULL AND expires_at>now()) INTO staff;
 IF (_payload->>'max_branches')::integer<branches OR (_payload->>'max_employees')::integer<staff THEN RAISE EXCEPTION 'Limits cannot be lower than existing branches or staff';END IF;
 INSERT INTO afyadawa_private.enterprise_configurations(business_id,active,ends_at,features,max_branches,max_employees,ai_monthly_tokens,price_tzs,billing_period,retail_markup,wholesale_markup,allow_price_override,code_mode,note,revision,updated_by)
 VALUES(_business,coalesce((_payload->>'active')::boolean,false),nullif(_payload->>'ends_at','')::timestamptz,features,(_payload->>'max_branches')::integer,(_payload->>'max_employees')::integer,(_payload->>'ai_monthly_tokens')::integer,(_payload->>'price_tzs')::numeric,coalesce(_payload->>'billing_period','annual'),coalesce((_payload->>'retail_markup')::numeric,0),coalesce((_payload->>'wholesale_markup')::numeric,0),coalesce((_payload->>'allow_price_override')::boolean,true),coalesce(_payload->>'code_mode','external'),coalesce(_payload->>'note',''),_revision+1,auth.uid())
 ON CONFLICT(business_id) DO UPDATE SET active=excluded.active,ends_at=excluded.ends_at,features=excluded.features,max_branches=excluded.max_branches,max_employees=excluded.max_employees,ai_monthly_tokens=excluded.ai_monthly_tokens,price_tzs=excluded.price_tzs,billing_period=excluded.billing_period,retail_markup=excluded.retail_markup,wholesale_markup=excluded.wholesale_markup,allow_price_override=excluded.allow_price_override,code_mode=excluded.code_mode,note=excluded.note,revision=excluded.revision,updated_by=excluded.updated_by,updated_at=now() RETURNING to_jsonb(enterprise_configurations) INTO answer;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_business,auth.uid(),'enterprise_configuration_saved','enterprise_elite',_business::text,jsonb_build_object('before',to_jsonb(old),'after',answer));
 INSERT INTO afyadawa_private.enterprise_requests VALUES(_business,auth.uid(),_request,jsonb_build_object('revision',_revision,'configuration',_payload),answer);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

-- Optional overrides are applied at the same server gates as ordinary plans.
CREATE OR REPLACE FUNCTION public.pharmacy_plan_limits(_pharmacy_id uuid,OUT max_branches integer,OUT max_employees integer) RETURNS record LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT coalesce(CASE WHEN afyadawa_private.enterprise_active(p.id) THEN e.max_branches END,sp.max_branches,1),coalesce(CASE WHEN afyadawa_private.enterprise_active(p.id) THEN e.max_employees END,sp.max_employees,3)
 FROM pharmacies p LEFT JOIN subscription_plans sp ON sp.id=p.plan_id LEFT JOIN afyadawa_private.enterprise_configurations e ON e.business_id=p.id WHERE p.id=_pharmacy_id
$$;
CREATE OR REPLACE FUNCTION public.pharmacy_has_plan_feature(_pharmacy_id uuid,_feature text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');answer boolean;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT is_platform_admin() OR EXISTS(SELECT 1 FROM pharmacies p JOIN subscription_plans s ON s.id=p.plan_id LEFT JOIN afyadawa_private.enterprise_configurations e ON e.business_id=p.id WHERE p.id=_pharmacy_id AND user_belongs_to_pharmacy(p.id) AND pharmacy_is_current(p.id) AND ((afyadawa_private.enterprise_active(p.id) AND _feature=ANY(e.features)) OR CASE _feature WHEN 'ai' THEN s.has_ai_insights WHEN 'prescription' THEN s.has_prescription_stt_ttt WHEN 'forecasting' THEN s.has_advanced_ai_forecasting WHEN 'import_ai' THEN s.has_bulk_import_ocr WHEN 'delivery' THEN s.has_delivery_management ELSE false END)) INTO answer;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

-- Preserve the two operational architectures; Other Business uses retail stock/POS.
CREATE OR REPLACE FUNCTION public.create_registration(_user_id uuid,_payload jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');answer uuid;kind text:=coalesce(_payload->>'business_type','pharmacy');category text:=coalesce(_payload->>'business_category','Medicine');
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF auth.uid() IS DISTINCT FROM _user_id AND NOT is_platform_admin() THEN RAISE EXCEPTION 'Register your own account' USING ERRCODE='42501';END IF;
 IF kind NOT IN('pharmacy','supplier','other') OR category NOT IN('Cosmetics','Medicine','Other') THEN RAISE EXCEPTION 'Choose a valid business type and category';END IF;
 answer:=afyadawa_auth_impl.source_55fd9eba02611574290d(_user_id,jsonb_set(_payload,'{business_type}',to_jsonb(CASE WHEN kind='supplier' THEN 'supplier'::text ELSE 'pharmacy'::text END)));
 UPDATE pharmacies SET settings=coalesce(settings,'{}')||jsonb_build_object('account_type',kind,'business_category',category) WHERE id=answer;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

-- Reuse AI admission permissions and transaction/quota lock; only its effective plan changes.
DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('afyadawa_auth_impl.source_e51de8bb7faa60b26e82(uuid,uuid,uuid,uuid,text,integer,text)'::regprocedure) INTO d;
 IF position('v_limit := v_plan.covlo_monthly_token_limit;' in d)=0 THEN RAISE EXCEPTION 'AI budget contract changed';END IF;
 d:=replace(d,'IF NOT v_has_plan_feature THEN','v_has_plan_feature := v_has_plan_feature OR (afyadawa_private.enterprise_active(_pharmacy_id) AND EXISTS(SELECT 1 FROM afyadawa_private.enterprise_configurations WHERE business_id=_pharmacy_id AND v_feature=ANY(features))); IF NOT v_has_plan_feature THEN');
 d:=replace(d,'v_limit := v_plan.covlo_monthly_token_limit;','v_limit := coalesce((SELECT ai_monthly_tokens FROM afyadawa_private.enterprise_configurations WHERE business_id=_pharmacy_id AND afyadawa_private.enterprise_active(_pharmacy_id)),v_plan.covlo_monthly_token_limit);');EXECUTE d;
END $$;

REVOKE ALL ON FUNCTION public.enterprise_configuration(uuid),public.admin_save_enterprise(uuid,integer,jsonb,uuid) FROM PUBLIC;
-- Native RPC contracts, not direct client access to the private tables.
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions')f WHERE f->>'name' NOT IN('enterprise_configuration','admin_save_enterprise','create_registration','pharmacy_plan_limits','pharmacy_has_plan_feature'))||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid IN('public.enterprise_configuration(uuid)'::regprocedure,'public.admin_save_enterprise(uuid,integer,jsonb,uuid)'::regprocedure,'public.create_registration(uuid,jsonb)'::regprocedure,'public.pharmacy_plan_limits(uuid)'::regprocedure,'public.pharmacy_has_plan_feature(uuid,text)'::regprocedure))) WHERE singleton;
