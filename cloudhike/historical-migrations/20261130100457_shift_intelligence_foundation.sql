CREATE OR REPLACE FUNCTION public.business_permission_codes()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ SELECT ARRAY['dashboard.view','dashboard.branch','dashboard.organization','products.view','products.catalogue','products.create','products.edit','products.delete','products.import','products.export','prices.buying','prices.selling','inventory.view','inventory.organization','inventory.adjust','inventory.receive','inventory.transfer','inventory.approve_transfer','inventory.dispatch','inventory.batches','inventory.valuation','inventory.alerts','sales.pos','sales.create','sales.payments','sales.discount','sales.cancel','sales.history','sales.receipts','prescriptions.view','prescriptions.create','prescriptions.dispense','suppliers.view','suppliers.create','suppliers.edit','procurement.view','procurement.manage','procurement.receive','branches.view','branches.manage','branches.create','branches.all','staff.view','staff.invite','staff.roles','staff.permissions','staff.suspend','staff.history','reports.view','reports.export','reports.finance','reports.organization','expenses.manage','documents.view','documents.manage','deliveries.view','deliveries.manage','ai.use','shifts.view','shifts.manage','settings.manage','shifts.start','shifts.end','shifts.own','shifts.branch','shifts.organization','shifts.finance','shifts.reports','shifts.export','shifts.email','shifts.review','shifts.close_admin','shifts.settings','reports.analytics','reports.ranking','reports.profit','targets.manage']::text[] $function$;


ALTER TABLE public.subscription_plans ADD COLUMN report_features jsonb NOT NULL DEFAULT '{"shift_manager":true,"employee_reports":true,"analytics":true,"ranking":true,"themes":true,"email":true,"targets":true,"exports":true}'::jsonb;

CREATE TABLE public.business_report_preferences (
 pharmacy_id uuid NOT NULL REFERENCES pharmacies(id), user_id uuid NOT NULL REFERENCES profiles(id),
 layout jsonb NOT NULL DEFAULT '[]', theme text NOT NULL DEFAULT 'light-navy', revision integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(pharmacy_id,user_id)
);
ALTER TABLE public.business_report_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_report_preferences ON public.business_report_preferences FOR SELECT TO authenticated USING(user_id=auth.uid() AND user_belongs_to_pharmacy(pharmacy_id));
GRANT SELECT ON public.business_report_preferences TO authenticated;

CREATE TABLE public.sales_targets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pharmacy_id uuid NOT NULL REFERENCES pharmacies(id),
 branch_id uuid REFERENCES branches(id), employee_id uuid REFERENCES profiles(id), name text NOT NULL CHECK(length(name) BETWEEN 1 AND 150),
 amount numeric(18,2) NOT NULL CHECK(amount>0), currency text NOT NULL DEFAULT 'TZS' CHECK(currency='TZS'),
 period text NOT NULL CHECK(period IN ('day','week','month','quarter','year','custom')), starts_on date NOT NULL, ends_on date NOT NULL CHECK(ends_on>=starts_on),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')), revision integer NOT NULL DEFAULT 1,
 created_by uuid NOT NULL REFERENCES profiles(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sales_targets_scope ON public.sales_targets(pharmacy_id,branch_id,starts_on,ends_on);
ALTER TABLE public.sales_targets ENABLE ROW LEVEL SECURITY;
CREATE POLICY scoped_targets_read ON public.sales_targets FOR SELECT TO authenticated USING(has_business_permission(pharmacy_id,branch_id,'reports.view') AND can_reconcile_shift(pharmacy_id,branch_id));
GRANT SELECT ON public.sales_targets TO authenticated;

CREATE TABLE public.generated_business_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pharmacy_id uuid NOT NULL REFERENCES pharmacies(id), branch_id uuid REFERENCES branches(id),
 created_by uuid NOT NULL REFERENCES profiles(id), kind text NOT NULL CHECK(kind IN ('sales-ranking','employee','shift','targets')),
 filters jsonb NOT NULL, theme text NOT NULL, as_of timestamptz NOT NULL DEFAULT clock_timestamp(), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX generated_reports_scope ON public.generated_business_reports(pharmacy_id,created_by,created_at DESC);
ALTER TABLE public.generated_business_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY scoped_generated_reports ON public.generated_business_reports FOR SELECT TO authenticated USING(created_by=auth.uid() AND can_reconcile_shift(pharmacy_id,branch_id) AND has_business_permission(pharmacy_id,branch_id,'reports.view'));
GRANT SELECT ON public.generated_business_reports TO authenticated;

CREATE FUNCTION public.report_feature_enabled(_pharmacy uuid,_feature text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT auth.uid() IS NOT NULL AND (is_platform_admin() OR EXISTS(SELECT 1 FROM pharmacies p JOIN subscription_plans s ON s.id=p.plan_id WHERE p.id=_pharmacy AND user_belongs_to_pharmacy(p.id) AND pharmacy_is_current(p.id) AND coalesce((s.report_features->>_feature)::boolean,false)))
 AND _feature=ANY(ARRAY['shift_manager','employee_reports','analytics','ranking','themes','email','targets','exports']);
$$;

CREATE FUNCTION public.admin_set_report_features(_plan uuid,_features jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT is_platform_admin() THEN RAISE EXCEPTION 'Administrator required'; END IF;
 IF jsonb_typeof(_features)<>'object' OR EXISTS(SELECT 1 FROM jsonb_each(_features) e WHERE e.key<>ALL(ARRAY['shift_manager','employee_reports','analytics','ranking','themes','email','targets','exports']) OR jsonb_typeof(e.value)<>'boolean') THEN RAISE EXCEPTION 'Invalid reporting entitlements'; END IF;
 UPDATE subscription_plans SET report_features=report_features||_features,updated_at=now() WHERE id=_plan;
 IF NOT FOUND THEN RAISE EXCEPTION 'Plan not found'; END IF;
 INSERT INTO audit_logs(user_id,action,entity,entity_id,details) VALUES(auth.uid(),'report_entitlements_updated','subscription_plans',_plan::text,_features);
END $$;

-- Explicitly delegated finance access is separate from operational shift-manager visibility.
CREATE OR REPLACE FUNCTION public.can_reconcile_shift(_pharmacy uuid,_branch uuid DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy)
 AND (_branch IS NULL OR EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy))
 AND (is_platform_admin() OR is_pharmacy_owner(_pharmacy) OR (
 afyadawa_private.permission_base(_pharmacy,_branch,'reports.finance',false)
 AND (afyadawa_private.permission_base(_pharmacy,_branch,'shifts.finance',false) OR
 (EXISTS(SELECT 1 FROM pharmacy_memberships m WHERE m.pharmacy_id=_pharmacy AND m.user_id=auth.uid() AND m.role='manager' AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive') AND afyadawa_private.permission_base(_pharmacy,_branch,'shifts.manage',false)))));
$$;

CREATE FUNCTION afyadawa_private.operation_policy(_pharmacy uuid,_user uuid,_branch uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT jsonb_build_object('show_modal',NOT (is_pharmacy_owner(_pharmacy) AND _user=auth.uid()),'require_active',NOT can_reconcile_shift(_pharmacy,_branch),'manager_access',false,'require_opening_cash',true,'require_closing_cash',true,'require_closing_note',false,'allow_overnight',true,'maximum_hours',24,'variance_threshold',0)
 || coalesce(p.settings->'operations'->'shift_defaults','{}')
 || coalesce(p.settings->'operations'->'branch_policies'->_branch::text,'{}')
 || coalesce(p.settings->'operations'->'employee_policies'->_user::text,'{}')
 || coalesce(p.settings->'operations'->'employee_branch_policies'->_user::text->_branch::text,'{}')
 FROM pharmacies p WHERE p.id=_pharmacy;
$$;
REVOKE ALL ON FUNCTION afyadawa_private.operation_policy(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.my_operation_policy(_pharmacy uuid,_branch uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) OR (_branch IS NOT NULL AND NOT can_access_branch(_pharmacy,_branch)) THEN RAISE EXCEPTION 'Assigned business and branch required'; END IF;
 RETURN afyadawa_private.operation_policy(_pharmacy,auth.uid(),_branch);
END $$;

CREATE FUNCTION public.save_operational_settings(_pharmacy uuid,_configuration jsonb,_revision integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE p pharmacies; key text; v jsonb; pol jsonb;
BEGIN
 PERFORM require_business_permission(_pharmacy,NULL,'settings.manage',true);
 IF NOT (is_pharmacy_owner(_pharmacy) OR is_platform_admin() OR afyadawa_private.permission_base(_pharmacy,NULL,'shifts.settings',true)) THEN RAISE EXCEPTION 'Authorized operational settings manager required'; END IF;
 SELECT * INTO p FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 IF coalesce((p.settings->'operations'->>'revision')::int,0) IS DISTINCT FROM _revision THEN RAISE EXCEPTION 'Settings changed. Reload before saving'; END IF;
 IF jsonb_typeof(_configuration)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(_configuration) k WHERE k<>ALL(ARRAY['shift_defaults','branch_policies','employee_policies','employee_branch_policies','expiry','batch','proforma','branch_timezones','email_reports','report_recipients','default_theme'])) THEN RAISE EXCEPTION 'Unknown operational setting'; END IF;
 IF _configuration ? 'employee_policies' OR _configuration ? 'employee_branch_policies' THEN PERFORM require_business_permission(_pharmacy,NULL,'staff.permissions',true); END IF;
 FOR pol IN SELECT coalesce(_configuration->'shift_defaults','{}') UNION ALL SELECT value FROM jsonb_each(coalesce(_configuration->'branch_policies','{}')) UNION ALL SELECT value FROM jsonb_each(coalesce(_configuration->'employee_policies','{}')) UNION ALL SELECT b.value FROM jsonb_each(coalesce(_configuration->'employee_branch_policies','{}')) e CROSS JOIN LATERAL jsonb_each(e.value) b LOOP
  IF jsonb_typeof(pol)<>'object' OR EXISTS(SELECT 1 FROM jsonb_each(pol) x WHERE CASE WHEN x.key IN ('show_modal','require_active','manager_access','require_opening_cash','require_closing_cash','require_closing_note','allow_overnight','reconciliation','notify_owner','require_review') THEN jsonb_typeof(x.value)<>'boolean' WHEN x.key='maximum_hours' THEN x.value::text !~ '^[0-9]+$' OR x.value::text::int NOT BETWEEN 1 AND 168 WHEN x.key='variance_threshold' THEN jsonb_typeof(x.value)<>'number' OR x.value::text::numeric<0 ELSE true END) THEN RAISE EXCEPTION 'Invalid shift policy'; END IF;
 END LOOP;
 FOR key IN SELECT jsonb_object_keys(coalesce(_configuration->'branch_policies','{}')) UNION SELECT jsonb_object_keys(coalesce(_configuration->'branch_timezones','{}')) LOOP
  IF NOT EXISTS(SELECT 1 FROM branches WHERE id::text=key AND pharmacy_id=_pharmacy) THEN RAISE EXCEPTION 'Branch belongs to another business'; END IF;
 END LOOP;
 FOR key,v IN SELECT * FROM jsonb_each(coalesce(_configuration->'branch_timezones','{}')) LOOP IF NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=v#>>'{}') THEN RAISE EXCEPTION 'Invalid timezone'; END IF; END LOOP;
 FOR key IN SELECT jsonb_object_keys(coalesce(_configuration->'employee_policies','{}')) UNION SELECT jsonb_object_keys(coalesce(_configuration->'employee_branch_policies','{}')) LOOP
  IF key IS DISTINCT FROM p.owner_id::text AND NOT EXISTS(SELECT 1 FROM pharmacy_memberships WHERE pharmacy_id=_pharmacy AND user_id::text=key AND is_active) THEN RAISE EXCEPTION 'Employee belongs to another business'; END IF;
 END LOOP;
 FOR key IN SELECT b.key FROM jsonb_each(coalesce(_configuration->'employee_branch_policies','{}')) e CROSS JOIN LATERAL jsonb_each(e.value) b LOOP IF NOT EXISTS(SELECT 1 FROM branches WHERE id::text=key AND pharmacy_id=_pharmacy) THEN RAISE EXCEPTION 'Invalid employee branch'; END IF; END LOOP;
 v:=coalesce(_configuration->'expiry','{}');
 IF v<>'{}' AND (jsonb_typeof(v->'enabled')<>'boolean' OR coalesce(v->>'unit','') NOT IN ('days','months','years') OR coalesce(v->>'duration','') !~ '^[0-9]+$' OR (v->>'duration')::int NOT BETWEEN 1 AND 3650) THEN RAISE EXCEPTION 'Invalid expiry suggestion settings'; END IF;
 v:=coalesce(_configuration->'batch','{}');
 IF v<>'{}' AND (jsonb_typeof(v->'enabled')<>'boolean' OR coalesce(v->>'prefix','') !~ '^[A-Z0-9-]{1,20}$' OR coalesce(v->>'format','') NOT IN ('year-sequence','date-sequence') OR coalesce(v->>'start','') !~ '^[0-9]+$' OR (v->>'start')::bigint NOT BETWEEN 1 AND 999999999) THEN RAISE EXCEPTION 'Invalid internal batch settings'; END IF;
 v:=coalesce(_configuration->'proforma','{}');
 IF v<>'{}' AND (coalesce(v->>'validity_days','') !~ '^[0-9]+$' OR (v->>'validity_days')::int NOT BETWEEN 1 AND 365 OR coalesce(v->>'prefix','PRO') !~ '^[A-Z0-9-]{1,20}$' OR length(v::text)>10000) THEN RAISE EXCEPTION 'Invalid proforma settings'; END IF;
 IF jsonb_typeof(coalesce(_configuration->'email_reports','true'))<>'boolean' OR jsonb_typeof(coalesce(_configuration->'report_recipients','[]'))<>'array' THEN RAISE EXCEPTION 'Invalid email preferences'; END IF;
 FOR v IN SELECT * FROM jsonb_array_elements(coalesce(_configuration->'report_recipients','[]')) LOOP IF NOT public.can_receive_business_report(_pharmacy,(v#>>'{}')::uuid) THEN RAISE EXCEPTION 'Unauthorized report recipient'; END IF; END LOOP;
 UPDATE pharmacies SET settings=jsonb_set(coalesce(settings,'{}'),'{operations}',_configuration||jsonb_build_object('revision',_revision+1)),updated_at=now() WHERE id=_pharmacy;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'operational_settings_updated','pharmacies',_pharmacy::text,jsonb_build_object('revision',_revision+1,'before',p.settings->'operations','after',_configuration));
END $$;

CREATE FUNCTION public.operational_settings(_pharmacy uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 PERFORM require_business_permission(_pharmacy,NULL,'settings.manage',false);
 RETURN coalesce((SELECT settings->'operations' FROM pharmacies WHERE id=_pharmacy),'{}')||jsonb_build_object('revision',coalesce((SELECT (settings->'operations'->>'revision')::int FROM pharmacies WHERE id=_pharmacy),0));
END $$;

CREATE FUNCTION public.save_report_preferences(_pharmacy uuid,_layout jsonb,_theme text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION 'Business access required'; END IF;
 IF jsonb_typeof(_layout)<>'array' OR jsonb_array_length(_layout)>30 OR length(_layout::text)>5000 OR _theme<>ALL(ARRAY['light-navy','midnight-blue','electric-indigo','graphite-dark','sunset-orange','turquoise-contrast','purple-gradient']) THEN RAISE EXCEPTION 'Invalid report preferences'; END IF;
 INSERT INTO business_report_preferences(pharmacy_id,user_id,layout,theme) VALUES(_pharmacy,auth.uid(),_layout,_theme) ON CONFLICT(pharmacy_id,user_id) DO UPDATE SET layout=excluded.layout,theme=excluded.theme,revision=business_report_preferences.revision+1,updated_at=now();
END $$;

CREATE FUNCTION public.save_sales_target(_pharmacy uuid,_row jsonb,_id uuid DEFAULT NULL,_revision integer DEFAULT 0) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE b uuid:=try_uuid(_row->>'branch_id'); u uuid:=try_uuid(_row->>'employee_id'); result uuid; previous sales_targets;
BEGIN
 PERFORM require_business_permission(_pharmacy,b,'targets.manage',true);
 IF NOT report_feature_enabled(_pharmacy,'targets') THEN RAISE EXCEPTION 'Sales targets unavailable on this plan'; END IF;
 IF _row - ARRAY['name','amount','period','starts_on','ends_on','branch_id','employee_id','status'] <> '{}' THEN RAISE EXCEPTION 'Unknown target field'; END IF;
 IF b IS NOT NULL AND NOT EXISTS(SELECT 1 FROM branches WHERE id=b AND pharmacy_id=_pharmacy) THEN RAISE EXCEPTION 'Invalid branch'; END IF;
 IF u IS NOT NULL AND NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND owner_id=u) AND NOT EXISTS(SELECT 1 FROM pharmacy_memberships m WHERE m.pharmacy_id=_pharmacy AND m.user_id=u AND m.is_active AND (b IS NULL OR CASE WHEN cardinality(m.branch_ids)>0 THEN b=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN b=m.branch_id ELSE true END)) THEN RAISE EXCEPTION 'Employee not assigned to target scope'; END IF;
 IF _id IS NOT NULL THEN
  SELECT * INTO previous FROM sales_targets WHERE id=_id AND pharmacy_id=_pharmacy FOR UPDATE;
  IF previous.id IS NULL OR previous.revision<>_revision THEN RAISE EXCEPTION 'Target changed. Reload before saving'; END IF;
  PERFORM require_business_permission(_pharmacy,previous.branch_id,'targets.manage',true);
  UPDATE sales_targets SET branch_id=b,employee_id=u,name=trim(_row->>'name'),amount=(_row->>'amount')::numeric,period=_row->>'period',starts_on=(_row->>'starts_on')::date,ends_on=(_row->>'ends_on')::date,status=coalesce(_row->>'status','active'),revision=revision+1,updated_at=now() WHERE id=_id RETURNING id INTO result;
 ELSE
  INSERT INTO sales_targets(pharmacy_id,branch_id,employee_id,name,amount,period,starts_on,ends_on,status,created_by) VALUES(_pharmacy,b,u,trim(_row->>'name'),(_row->>'amount')::numeric,_row->>'period',(_row->>'starts_on')::date,(_row->>'ends_on')::date,coalesce(_row->>'status','active'),auth.uid()) RETURNING id INTO result;
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'sales_target_saved','sales_targets',result::text,_row);
 RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.report_feature_enabled(uuid,text),public.admin_set_report_features(uuid,jsonb),public.my_operation_policy(uuid,uuid),public.save_operational_settings(uuid,jsonb,integer),public.operational_settings(uuid),public.save_report_preferences(uuid,jsonb,text),public.save_sales_target(uuid,jsonb,uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.report_feature_enabled(uuid,text),public.admin_set_report_features(uuid,jsonb),public.my_operation_policy(uuid,uuid),public.save_operational_settings(uuid,jsonb,integer),public.operational_settings(uuid),public.save_report_preferences(uuid,jsonb,text),public.save_sales_target(uuid,jsonb,uuid,integer) TO authenticated;
NOTIFY pgrst,'reload schema';
