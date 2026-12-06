-- Populate overview cards in the same guarded read as sales, without waiting
-- for full contact, inventory or audit-log lists in the administration shell.
DO $$ DECLARE definition text; anchor text:='PERFORM set_config(''afyadawa.rpc_definer'',prior,true); RETURN answer;'; BEGIN
 definition:=pg_get_functiondef('public.admin_dashboard_records(date,date)'::regprocedure);
 IF strpos(definition,anchor)=0 THEN RAISE EXCEPTION 'Unexpected administrator overview definition'; END IF;
 definition:=replace(definition,anchor,$patch$
 answer:=answer||jsonb_build_object(
  'pharmacyCount',(SELECT count(*) FROM public.pharmacies),
  'pharmaciesInPeriod',(SELECT count(*) FROM public.pharmacies WHERE (_from IS NULL OR (created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date>=_from) AND (_to IS NULL OR (created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date<=_to)),
  'userCount',(SELECT count(*) FROM public.profiles),
  'usersInPeriod',(SELECT count(*) FROM public.profiles WHERE (_from IS NULL OR (created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date>=_from) AND (_to IS NULL OR (created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date<=_to)),
  'planBusinesses',coalesce((SELECT jsonb_agg(jsonb_build_object('plan',coalesce(s.name,'Unassigned'),'status',p.status,'trial_ends_at',p.trial_ends_at,'subscription_ends_at',p.subscription_ends_at) ORDER BY p.id) FROM public.pharmacies p LEFT JOIN public.subscription_plans s ON s.id=p.plan_id),'[]'::jsonb));
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN answer;
 $patch$);
 EXECUTE definition;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'='admin_dashboard_records' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.admin_dashboard_records(date,date)'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
