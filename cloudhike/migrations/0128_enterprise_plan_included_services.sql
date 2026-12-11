-- Resolve plan-included services without rewriting agreements or operational data.
CREATE FUNCTION afyadawa_private.enterprise_effective_configuration(_business uuid)
RETURNS afyadawa_private.enterprise_configurations LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
 cfg afyadawa_private.enterprise_configurations; included boolean; service_end timestamptz; saved_revision integer;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT s.slug='enterprise',CASE WHEN p.status='trial' THEN p.trial_ends_at ELSE p.subscription_ends_at END
 INTO included,service_end FROM pharmacies p JOIN subscription_plans s ON s.id=p.plan_id WHERE p.id=_business;
 SELECT * INTO cfg FROM afyadawa_private.enterprise_configurations WHERE business_id=_business;
 saved_revision:=coalesce(cfg.revision,0);
 IF included THEN
  IF NOT coalesce(cfg.active AND (cfg.ends_at IS NULL OR cfg.ends_at>now()),false) THEN
   cfg:=jsonb_populate_record(NULL::afyadawa_private.enterprise_configurations,jsonb_build_object(
    'business_id',_business,'active',true,'ends_at',service_end,'features',jsonb_build_array(),
    'billing_period','annual','retail_markup',0,'wholesale_markup',0,'allow_price_override',true,
    'code_mode','external','note','','revision',saved_revision));
  END IF;
  cfg.features:=ARRAY(SELECT DISTINCT f FROM unnest(coalesce(cfg.features,'{}')||ARRAY['custom_imports','custom_pricing'])f ORDER BY f);
 END IF;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN cfg;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.enterprise_effective_configuration(uuid) FROM PUBLIC;

DO $$ DECLARE d text; needle text;
BEGIN
 SELECT pg_get_functiondef('public.enterprise_configuration(uuid)'::regprocedure) INTO d;
 needle:='SELECT to_jsonb(e)-CASE WHEN is_platform_admin() THEN ARRAY[]::text[] ELSE ARRAY[''note'',''updated_by''] END INTO answer FROM afyadawa_private.enterprise_configurations e WHERE business_id=_business;';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Enterprise configuration contract changed';END IF;
 d:=replace(d,needle,'SELECT to_jsonb(e)-CASE WHEN is_platform_admin() THEN ARRAY[]::text[] ELSE ARRAY[''note'',''updated_by''] END INTO answer FROM afyadawa_private.enterprise_effective_configuration(_business) e WHERE e.business_id IS NOT NULL;');
 d:=replace(d,'''business_type'',p.business_type,','''business_type'',p.business_type,''plan_slug'',(SELECT slug FROM subscription_plans WHERE id=p.plan_id),');
 EXECUTE d;

 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO d;
 needle:='SELECT * INTO cfg FROM afyadawa_private.enterprise_configurations WHERE business_id=_business;';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Enterprise preview contract changed';END IF;
 d:=replace(d,'IF NOT afyadawa_private.enterprise_active(_business) OR NOT pharmacy_is_current(_business)', 'IF NOT pharmacy_is_current(_business)');
 d:=replace(d,needle,'SELECT * INTO cfg FROM afyadawa_private.enterprise_effective_configuration(_business); IF NOT coalesce(cfg.active AND (cfg.ends_at IS NULL OR cfg.ends_at>now()),false) THEN RAISE EXCEPTION ''Enterprise service must be current'' USING ERRCODE=''42501'';END IF;');EXECUTE d;

 SELECT pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure) INTO d;
 needle:='SELECT code_mode FROM afyadawa_private.enterprise_configurations WHERE business_id=_business';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Enterprise commit contract changed';END IF;
 EXECUTE replace(d,needle,'SELECT code_mode FROM afyadawa_private.enterprise_effective_configuration(_business)');

 SELECT pg_get_functiondef('public.enterprise_product_choices(uuid,uuid)'::regprocedure) INTO d;
 needle:='IF NOT afyadawa_private.enterprise_active(_business) OR NOT EXISTS(SELECT 1 FROM afyadawa_private.enterprise_configurations WHERE business_id=_business AND ''custom_pricing''=ANY(features))';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Enterprise choices contract changed';END IF;
 EXECUTE replace(d,needle,'IF NOT EXISTS(SELECT 1 FROM afyadawa_private.enterprise_effective_configuration(_business) e WHERE e.active AND (e.ends_at IS NULL OR e.ends_at>now()) AND ''custom_pricing''=ANY(e.features))');
END $$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'=ANY(ARRAY['enterprise_configuration','enterprise_commit_import','enterprise_product_choices']) THEN
 jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
 FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
