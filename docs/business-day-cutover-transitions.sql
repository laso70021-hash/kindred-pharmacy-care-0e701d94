DO $patch$
DECLARE definition text; updated text;
BEGIN
 SELECT pg_get_functiondef('public.business_day_summary(uuid,date,uuid,boolean)'::regprocedure) INTO definition;
 updated:=replace(definition,'totals jsonb;','totals jsonb; automatic boolean:=_day IS NULL; steps integer:=0;');
 updated:=replace(updated,' SELECT value INTO config FROM',' LOOP SELECT value INTO config FROM');
 updated:=replace(updated,' SELECT jsonb_build_object(''transactions''',
 ' IF end_at<=start_at THEN RAISE EXCEPTION ''Invalid reporting period configuration''; END IF;
 IF NOT automatic OR (start_at<=now() AND end_at>now()) THEN EXIT; END IF;
 IF start_at>now() THEN _day:=_day-1; ELSE _day:=_day+1; END IF;
 steps:=steps+1; IF steps>5 THEN RAISE EXCEPTION ''Could not resolve current reporting period''; END IF;
 END LOOP;
 SELECT jsonb_build_object(''transactions''');
 IF updated=definition THEN RAISE EXCEPTION 'Reporting period anchor changed'; END IF;
 EXECUTE updated;
 SELECT pg_get_functiondef('public.preserve_business_time_history()'::regprocedure) INTO definition;
 updated:=replace(definition,'after_config jsonb;','after_config jsonb; prior_period jsonb;');
 updated:=replace(updated,'IF before_config IS DISTINCT FROM after_config THEN',
 'IF before_config IS DISTINCT FROM after_config THEN
 SELECT coalesce(jsonb_agg(value ORDER BY n),''[]''::jsonb) INTO history FROM jsonb_array_elements(history) WITH ORDINALITY v(value,n)
 WHERE (((value->>''effective_day'')::date+(value->>''turnover_time'')::time) AT TIME ZONE (value->>''timezone''))<=now();');
 updated:=replace(updated,'  IF ((effective+(after_config',
 '  SELECT value INTO prior_period FROM jsonb_array_elements(history) WITH ORDINALITY v(value,n) WHERE (value->>''effective_day'')::date<=effective-1 ORDER BY (value->>''effective_day'')::date DESC,n DESC LIMIT 1;
  IF ((effective+(after_config');
 updated:=replace(updated,'(((effective-1)+(before_config->>''turnover_time'')::time) AT TIME ZONE (before_config->>''timezone''))','(((effective-1)+(prior_period->>''turnover_time'')::time) AT TIME ZONE (prior_period->>''timezone''))');
 updated:=replace(updated,'(((effective-1)+time ''00:00'') AT TIME ZONE (before_config->>''timezone''))','(((effective-1)+time ''00:00'') AT TIME ZONE (prior_period->>''timezone''))');
 IF updated=definition THEN RAISE EXCEPTION 'Pending configuration anchor changed'; END IF;
 EXECUTE updated;
END $patch$;
