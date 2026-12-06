CREATE INDEX IF NOT EXISTS reporting_sales_scope ON public.sales(pharmacy_id,created_at,branch_id);
CREATE INDEX IF NOT EXISTS reporting_shift_scope ON public.employee_shifts(pharmacy_id,started_at,branch_id);

CREATE FUNCTION afyadawa_private.report_branch_allowed(_pharmacy uuid,_branch uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT can_reconcile_shift(_pharmacy,_branch) AND has_business_permission(_pharmacy,_branch,'reports.view',false);
$$;
CREATE FUNCTION afyadawa_private.can_monitor_shifts(_pharmacy uuid,_branch uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT auth.uid() IS NOT NULL AND (is_pharmacy_owner(_pharmacy) OR is_platform_admin() OR has_business_permission(_pharmacy,_branch,'shifts.manage') OR has_business_permission(_pharmacy,_branch,'shifts.branch') OR (has_business_permission(_pharmacy,_branch,'shifts.view') AND coalesce((afyadawa_private.operation_policy(_pharmacy,auth.uid(),_branch)->>'manager_access')::boolean,false)));
$$;
REVOKE ALL ON FUNCTION afyadawa_private.report_branch_allowed(uuid,uuid),afyadawa_private.can_monitor_shifts(uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.reporting_context(_pharmacy uuid,_branch uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE p pharmacies; selected uuid[]; can_finance boolean; can_monitor boolean;
BEGIN
 IF auth.uid() IS NULL OR NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION 'Business access denied'; END IF;
 SELECT * INTO p FROM pharmacies WHERE id=_pharmacy;
 IF _branch IS NOT NULL AND NOT can_access_branch(_pharmacy,_branch) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
 SELECT coalesce(array_agg(id),'{}') INTO selected FROM branches WHERE pharmacy_id=_pharmacy AND (_branch IS NULL OR id=_branch) AND can_access_branch(_pharmacy,id);
 can_finance:=afyadawa_private.report_branch_allowed(_pharmacy,_branch) OR (_branch IS NULL AND EXISTS(SELECT 1 FROM unnest(selected) b WHERE afyadawa_private.report_branch_allowed(_pharmacy,b)));
 can_monitor:=afyadawa_private.can_monitor_shifts(_pharmacy,_branch) OR (_branch IS NULL AND EXISTS(SELECT 1 FROM unnest(selected) b WHERE afyadawa_private.can_monitor_shifts(_pharmacy,b)));
 RETURN jsonb_build_object('business',jsonb_build_object('id',p.id,'name',p.name,'business_type',p.business_type,'currency','TZS'),'timezone',coalesce(p.settings->'shifts'->>'timezone','Africa/Dar_es_Salaam'),'server_time',clock_timestamp(),
 'branches',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'timezone',coalesce(p.settings->'operations'->'branch_timezones'->>id::text,p.settings->'shifts'->>'timezone','Africa/Dar_es_Salaam')) ORDER BY name),'[]') FROM branches WHERE id=ANY(selected)),
 'capabilities',jsonb_build_object('finance',can_finance,'monitor',can_monitor,'organization',afyadawa_private.report_branch_allowed(_pharmacy,NULL),'settings',has_business_permission(_pharmacy,NULL,'settings.manage'),'targets',has_business_permission(_pharmacy,_branch,'targets.manage'),'analytics',has_business_permission(_pharmacy,_branch,'reports.analytics'),'ranking',has_business_permission(_pharmacy,_branch,'reports.ranking'),'employee_reports',has_business_permission(_pharmacy,_branch,'shifts.reports'),'export',has_business_permission(_pharmacy,_branch,'reports.export'),'email',has_business_permission(_pharmacy,_branch,'shifts.email'),'profit',has_business_permission(_pharmacy,_branch,'reports.profit')),
 'features',(SELECT report_features FROM subscription_plans WHERE id=p.plan_id),
 'preferences',(SELECT jsonb_build_object('layout',layout,'theme',theme) FROM business_report_preferences WHERE pharmacy_id=p.id AND user_id=auth.uid()),
 'policy',afyadawa_private.operation_policy(_pharmacy,auth.uid(),_branch));
END $$;

CREATE FUNCTION public.reporting_source(_pharmacy uuid,_filters jsonb,_kind text DEFAULT 'analytics',_as_of timestamptz DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE p pharmacies; b uuid:=try_uuid(_filters->>'branch_id'); d1 date; d2 date; permitted uuid[]; organization boolean; profit boolean; facts jsonb; staff jsonb; shifts jsonb; wholesale jsonb; mode_permission text; feature text; at_time timestamptz:=coalesce(_as_of,clock_timestamp()); zone text;
BEGIN
 IF auth.uid() IS NULL OR NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION 'Business access denied'; END IF;
 IF jsonb_typeof(_filters)<>'object' OR _filters - ARRAY['starts_on','ends_on','branch_id','employee_ids','shift_ids','category_ids','product_groups','channels','grouping','ranking_metric','starts_at','ends_at'] <> '{}' THEN RAISE EXCEPTION 'Invalid report filters'; END IF;
 IF coalesce(_filters->>'branch_id','')<>'' AND b IS NULL THEN RAISE EXCEPTION 'Invalid branch'; END IF;
 IF coalesce(_filters->>'starts_on','') !~ '^\d{4}-\d{2}-\d{2}$' OR coalesce(_filters->>'ends_on','') !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Calendar reporting dates required'; END IF;
 d1:=(_filters->>'starts_on')::date;d2:=(_filters->>'ends_on')::date;
 IF d2<d1 OR d2-d1>3660 OR at_time>clock_timestamp()+interval '5 seconds' THEN RAISE EXCEPTION 'Invalid report period'; END IF;
 FOR feature IN SELECT unnest(ARRAY['employee_ids','shift_ids','category_ids','product_groups','channels']) LOOP
  IF _filters ? feature AND (jsonb_typeof(_filters->feature)<>'array' OR jsonb_array_length(_filters->feature)>200) THEN RAISE EXCEPTION 'Invalid selection filter'; END IF;
 END LOOP;
 feature:=CASE _kind WHEN 'analytics' THEN 'analytics' WHEN 'ranking' THEN 'ranking' WHEN 'employee' THEN 'employee_reports' WHEN 'shift' THEN 'shift_manager' WHEN 'targets' THEN 'targets' END;
 mode_permission:=CASE _kind WHEN 'analytics' THEN 'reports.analytics' WHEN 'ranking' THEN 'reports.ranking' WHEN 'employee' THEN 'shifts.reports' WHEN 'shift' THEN 'shifts.manage' WHEN 'targets' THEN 'reports.view' END;
 IF feature IS NULL OR NOT report_feature_enabled(_pharmacy,feature) THEN RAISE EXCEPTION 'Reporting feature unavailable'; END IF;
 organization:=b IS NULL AND afyadawa_private.report_branch_allowed(_pharmacy,NULL) AND has_business_permission(_pharmacy,NULL,mode_permission);
 SELECT coalesce(array_agg(id),'{}') INTO permitted FROM branches WHERE pharmacy_id=_pharmacy AND (b IS NULL OR id=b) AND afyadawa_private.report_branch_allowed(_pharmacy,id) AND has_business_permission(_pharmacy,id,mode_permission);
 IF b IS NOT NULL AND NOT b=ANY(permitted) OR NOT organization AND cardinality(permitted)=0 THEN RAISE EXCEPTION 'Authorized financial report scope required'; END IF;
 SELECT * INTO p FROM pharmacies WHERE id=_pharmacy;zone:=coalesce(p.settings->'operations'->'branch_timezones'->>b::text,p.settings->'shifts'->>'timezone','Africa/Dar_es_Salaam');
 profit:=has_business_permission(_pharmacy,b,'reports.profit') AND has_business_permission(_pharmacy,b,'prices.buying');
 IF b IS NULL AND NOT organization THEN profit:=NOT EXISTS(SELECT 1 FROM unnest(permitted) x WHERE NOT has_business_permission(_pharmacy,x,'reports.profit') OR NOT has_business_permission(_pharmacy,x,'prices.buying')); END IF;
 IF (SELECT count(*) FROM sales WHERE pharmacy_id=_pharmacy AND created_at>=d1::timestamptz-interval '2 days' AND created_at<(d2+1)::timestamptz+interval '2 days' AND (branch_id=ANY(permitted) OR branch_id IS NULL AND organization))>100000 THEN RAISE EXCEPTION 'Choose a narrower reporting period (over 100,000 transactions)'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'branch_id',s.branch_id,'branch_name',coalesce(s.report_branch_name,br.name,'Unassigned branch'),'employee_id',s.cashier_id,'employee_name',coalesce(s.report_employee_name,pr.full_name,'Unassigned employee'),'avatar_url',pr.avatar_url,'shift_id',s.shift_id,'created_at',s.created_at,'local_at',s.created_at AT TIME ZONE coalesce(p.settings->'operations'->'branch_timezones'->>s.branch_id::text,p.settings->'shifts'->>'timezone','Africa/Dar_es_Salaam'),'channel',coalesce(s.report_channel,'unclassified'),'status',s.payment_status,'subtotal',s.subtotal,'discount',s.discount,'tax',s.tax,'total',s.total,
 'items',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'product_id',i.product_id,'name',coalesce(i.report_product_name,product.name,'Historical product'),'quantity',i.quantity,'unit_price',i.unit_price,'total',i.total_price,'unit_cost',CASE WHEN profit THEN i.report_unit_cost END,'classification',coalesce(i.report_classification,'unknown'),'unit_multiplier',i.report_unit_multiplier,'base_unit',i.report_base_unit,'category_id',coalesce(i.report_category_id,product.category_id),'category',coalesce(i.report_category_name,c.name,'Unclassified'),'group',coalesce(i.report_group_name,nullif(product.dosage_form,''),'Unclassified'),'historical_attributes',i.report_classification IS NULL) ORDER BY i.id),'[]') FROM sale_items i LEFT JOIN products product ON product.id=i.product_id LEFT JOIN categories c ON c.id=product.category_id WHERE i.sale_id=s.id)) ORDER BY s.created_at,s.id),'[]') INTO facts
 FROM sales s LEFT JOIN branches br ON br.id=s.branch_id LEFT JOIN profiles pr ON pr.id=s.cashier_id
 WHERE s.pharmacy_id=_pharmacy AND (s.branch_id=ANY(permitted) OR s.branch_id IS NULL AND organization) AND s.created_at<=at_time
 AND s.created_at>=d1::timestamptz-interval '2 days' AND s.created_at<(d2+1)::timestamptz+interval '2 days'
 AND (s.created_at AT TIME ZONE coalesce(p.settings->'operations'->'branch_timezones'->>s.branch_id::text,p.settings->'shifts'->>'timezone','Africa/Dar_es_Salaam'))::date BETWEEN d1 AND d2
 AND (coalesce(_filters->>'starts_at','')='' OR s.created_at>=(_filters->>'starts_at')::timestamptz) AND (coalesce(_filters->>'ends_at','')='' OR s.created_at<(_filters->>'ends_at')::timestamptz)
 AND (jsonb_array_length(coalesce(_filters->'employee_ids','[]'))=0 OR s.cashier_id::text IN (SELECT jsonb_array_elements_text(_filters->'employee_ids')))
 AND (jsonb_array_length(coalesce(_filters->'shift_ids','[]'))=0 OR s.shift_id::text IN (SELECT jsonb_array_elements_text(_filters->'shift_ids')));
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'branch_id',s.branch_id,'branch_name',coalesce(br.name,'Unassigned branch'),'user_id',s.user_id,'employee_name',coalesce(pr.full_name,'Historical employee'),'avatar_url',pr.avatar_url,'role',m.role,'status',s.status,'started_at',s.started_at,'ended_at',s.ended_at,'shift_number',s.shift_number,'opening_cash',s.opening_cash,'counted_cash',s.counted_cash,'expected_cash',s.expected_cash,'cash_difference',s.cash_difference,'review_status',s.review_status,'review_note',s.review_note,'break_seconds',s.break_seconds,'break_started_at',s.break_started_at,'last_activity_at',s.last_activity_at,'scheduled_minutes',s.scheduled_minutes,'extended_minutes',s.extended_minutes,
 'reconciliation',(SELECT jsonb_build_object('recorded',r.recorded,'variances',r.variances,'status',r.status,'revision',r.revision,'exceptions',r.exceptions,'declared',(SELECT jsonb_build_object('cash',d.cash,'mobile',d.mobile,'card',d.card,'bank',d.bank,'submitted_at',d.submitted_at) FROM shift_declarations d WHERE d.shift_id=s.id)) FROM shift_reconciliations r WHERE r.shift_id=s.id),
 'deliveries',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'revision',d.revision,'status',d.status,'attempts',d.attempts,'last_error',d.last_error,'sent_at',d.sent_at)),'[]') FROM shift_report_deliveries d WHERE d.shift_id=s.id)) ORDER BY s.started_at DESC,s.id),'[]') INTO shifts
 FROM employee_shifts s LEFT JOIN branches br ON br.id=s.branch_id LEFT JOIN profiles pr ON pr.id=s.user_id LEFT JOIN pharmacy_memberships m ON m.pharmacy_id=s.pharmacy_id AND m.user_id=s.user_id
 WHERE s.pharmacy_id=_pharmacy AND (s.branch_id=ANY(permitted) OR s.branch_id IS NULL AND organization) AND s.started_at<=at_time
 AND s.started_at<(d2+1)::timestamp AT TIME ZONE zone AND coalesce(s.ended_at,at_time)>=d1::timestamp AT TIME ZONE zone
 AND (jsonb_array_length(coalesce(_filters->'employee_ids','[]'))=0 OR s.user_id::text IN (SELECT jsonb_array_elements_text(_filters->'employee_ids')))
 AND (jsonb_array_length(coalesce(_filters->'shift_ids','[]'))=0 OR s.id::text IN (SELECT jsonb_array_elements_text(_filters->'shift_ids')));
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',pr.id,'name',pr.full_name,'avatar_url',pr.avatar_url,'role',m.role,'branch_ids',m.branch_ids,'branch_id',m.branch_id)),'[]') INTO staff FROM pharmacy_memberships m JOIN profiles pr ON pr.id=m.user_id WHERE m.pharmacy_id=_pharmacy AND m.is_active AND (organization OR m.branch_id=ANY(permitted) OR m.branch_ids&&permitted OR m.branch_id IS NULL AND cardinality(m.branch_ids)=0);
 -- Supplier confirmations are organization-scoped unless reliable historical supplier-branch attribution exists.
 IF p.business_type='supplier' AND organization THEN
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',o.id,'branch_id',NULL,'branch_name','Unassigned supplier branch','employee_id',o.reviewed_by,'employee_name',coalesce(pr.full_name,'Unassigned employee'),'avatar_url',pr.avatar_url,'shift_id',NULL,'created_at',o.reviewed_at,'local_at',o.reviewed_at AT TIME ZONE zone,'channel','wholesale','status','paid','subtotal',o.total_amount,'discount',0,'tax',0,'total',o.total_amount,'items',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'product_id',i.supplier_product_id,'name',i.product_name,'quantity',i.quantity,'unit_price',i.unit_price,'total',i.total_price,'classification','unknown','unit_multiplier',NULL,'base_unit',NULL,'unit_cost',NULL,'category','Unclassified','category_id',NULL,'group','Unclassified','historical_attributes',true)),'[]') FROM wholesale_order_items i WHERE i.order_id=o.id)) ORDER BY o.reviewed_at,o.id),'[]') INTO wholesale
 FROM wholesale_orders o LEFT JOIN profiles pr ON pr.id=o.reviewed_by WHERE o.supplier_id=_pharmacy AND o.status IN ('confirmed','shipped','delivered') AND o.reviewed_at<=at_time AND (o.reviewed_at AT TIME ZONE zone)::date BETWEEN d1 AND d2
 AND (jsonb_array_length(coalesce(_filters->'employee_ids','[]'))=0 OR o.reviewed_by::text IN (SELECT jsonb_array_elements_text(_filters->'employee_ids')));
 facts:=facts||wholesale;
 END IF;
 RETURN jsonb_build_object('business',jsonb_build_object('id',p.id,'name',p.name,'business_type',p.business_type,'currency','TZS'),'timezone',zone,'as_of',at_time,'scope',jsonb_build_object('branch_id',b,'branch_ids',permitted,'organization',organization,'profit',profit),'sales',facts,'shifts',shifts,'staff',staff,
 'targets',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM sales_targets t WHERE t.pharmacy_id=p.id AND (t.branch_id=ANY(permitted) OR t.branch_id IS NULL AND organization) AND t.status='active' AND t.starts_on<=d2 AND t.ends_on>=d1),
 'expenses',CASE WHEN organization THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'date',expense_date,'amount',amount,'category',category)),'[]') FROM expenses WHERE pharmacy_id=p.id AND expense_date BETWEEN d1 AND d2 AND created_at<=at_time) ELSE NULL END,
 'coverage',jsonb_build_object('partial_refunds_recorded',false,'supplier_branch_attribution',false,'medicine_classification','Only transaction-time verified classifications and unit conversion snapshots qualify','costs','Historical unsnapshotted costs are unavailable','calendar_days','Inclusive local calendar dates; exclusive next midnight','refund_policy','Fully refunded transactions contribute zero revenue and units; cancelled/void/pending are excluded'));
END $$;

CREATE FUNCTION public.create_intelligence_report(_pharmacy uuid,_filters jsonb,_theme text,_kind text,_request uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE existing generated_business_reports; src jsonb; at_time timestamptz:=clock_timestamp(); mode text;
BEGIN
 mode:=CASE _kind WHEN 'sales-ranking' THEN 'analytics' WHEN 'employee' THEN 'employee' WHEN 'shift' THEN 'shift' WHEN 'targets' THEN 'targets' END;
 IF mode IS NULL OR _request IS NULL OR _theme<>ALL(ARRAY['light-navy','midnight-blue','electric-indigo','graphite-dark','sunset-orange','turquoise-contrast','purple-gradient']) THEN RAISE EXCEPTION 'Invalid report request'; END IF;
 IF _theme<>'light-navy' AND NOT report_feature_enabled(_pharmacy,'themes') THEN RAISE EXCEPTION 'Custom report themes unavailable'; END IF;
 SELECT * INTO existing FROM generated_business_reports WHERE id=_request;
 IF existing.id IS NOT NULL THEN
  IF existing.created_by<>auth.uid() OR existing.pharmacy_id<>_pharmacy OR existing.filters<>_filters OR existing.theme<>_theme OR existing.kind<>_kind THEN RAISE EXCEPTION 'Report request conflicts with an existing request'; END IF;
  at_time:=existing.as_of;
 END IF;
 src:=reporting_source(_pharmacy,_filters,mode,at_time);
 INSERT INTO generated_business_reports(id,pharmacy_id,branch_id,created_by,kind,filters,theme,as_of) VALUES(_request,_pharmacy,try_uuid(_filters->>'branch_id'),auth.uid(),_kind,_filters,_theme,at_time) ON CONFLICT(id) DO NOTHING;
 RETURN jsonb_build_object('id',_request,'theme',_theme,'kind',_kind,'filters',_filters,'source',src);
END $$;

CREATE FUNCTION public.get_intelligence_report(_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r generated_business_reports; mode text;
BEGIN
 SELECT * INTO r FROM generated_business_reports WHERE id=_id AND created_by=auth.uid();
 IF r.id IS NULL THEN RAISE EXCEPTION 'Report not found or access denied'; END IF;
 mode:=CASE r.kind WHEN 'sales-ranking' THEN 'analytics' ELSE r.kind END;
 RETURN jsonb_build_object('id',r.id,'theme',r.theme,'kind',r.kind,'filters',r.filters,'source',reporting_source(r.pharmacy_id,r.filters,mode,r.as_of));
END $$;

REVOKE ALL ON FUNCTION public.reporting_context(uuid,uuid),public.reporting_source(uuid,jsonb,text,timestamptz),public.create_intelligence_report(uuid,jsonb,text,text,uuid),public.get_intelligence_report(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reporting_context(uuid,uuid),public.reporting_source(uuid,jsonb,text,timestamptz),public.create_intelligence_report(uuid,jsonb,text,text,uuid),public.get_intelligence_report(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
