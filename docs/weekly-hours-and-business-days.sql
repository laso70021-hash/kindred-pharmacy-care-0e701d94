CREATE OR REPLACE FUNCTION public.validate_weekly_hours(_week jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=public,pg_temp AS $$
DECLARE day jsonb;
BEGIN
 IF jsonb_typeof(_week) IS DISTINCT FROM 'array' THEN RETURN false; END IF;
 IF jsonb_array_length(_week)<>7 THEN RETURN false; END IF;
 FOR day IN SELECT value FROM jsonb_array_elements(_week) LOOP
  IF jsonb_typeof(day->'enabled') IS DISTINCT FROM 'boolean' OR jsonb_typeof(day->'always_open') IS DISTINCT FROM 'boolean'
   OR coalesce(day->>'open','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR coalesce(day->>'close','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
   OR ((day->>'enabled')::boolean AND NOT (day->>'always_open')::boolean AND day->>'open'=day->>'close') THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.validate_weekly_hours(jsonb) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.preserve_business_time_history() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE rules jsonb; previous jsonb; history jsonb; branch record; effective date; before_config jsonb; after_config jsonb;
BEGIN
 previous:=coalesce(OLD.settings->'shifts','{}'::jsonb);
 rules:=previous||coalesce(NEW.settings->'shifts','{}'::jsonb);
 history:=coalesce(OLD.settings->'operating_time_history','[]'::jsonb);
 -- History is server-owned: ignore client-provided history even on unrelated settings saves.
 NEW.settings:=jsonb_set(coalesce(NEW.settings,'{}'),'{operating_time_history}',history);
 IF rules IS NOT DISTINCT FROM previous THEN RETURN NEW; END IF;
 IF auth.uid() IS NOT NULL AND NOT is_pharmacy_owner(OLD.id) THEN RAISE EXCEPTION 'Only the business owner can configure business time'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=coalesce(rules->>'timezone','Africa/Dar_es_Salaam')) THEN RAISE EXCEPTION 'Invalid business timezone'; END IF;
 IF coalesce(rules->>'turnover_time','00:00') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN RAISE EXCEPTION 'Invalid reporting turnover time'; END IF;
 IF rules ? 'weekly' AND NOT validate_weekly_hours(rules->'weekly') THEN RAISE EXCEPTION 'A valid seven-day weekly schedule is required'; END IF;
 FOR branch IN SELECT key,value FROM jsonb_each(coalesce(rules->'branches','{}'::jsonb)) LOOP
  IF NOT EXISTS(SELECT 1 FROM branches WHERE id::text=branch.key AND pharmacy_id=OLD.id) THEN RAISE EXCEPTION 'Branch belongs to another business'; END IF;
  IF branch.value ? 'weekly' AND NOT validate_weekly_hours(branch.value->'weekly') THEN RAISE EXCEPTION 'Invalid branch weekly schedule'; END IF;
 END LOOP;
 before_config:=jsonb_build_object('timezone',coalesce(previous->>'timezone','Africa/Dar_es_Salaam'),'turnover_time',coalesce(previous->>'turnover_time','00:00'));
 after_config:=jsonb_build_object('timezone',coalesce(rules->>'timezone','Africa/Dar_es_Salaam'),'turnover_time',coalesce(rules->>'turnover_time','00:00'));
 IF before_config IS DISTINCT FROM after_config THEN
  IF jsonb_array_length(history)=0 THEN history:=jsonb_build_array(before_config||jsonb_build_object('effective_day','0001-01-01')); END IF;
  effective:=greatest((now() AT TIME ZONE (before_config->>'timezone'))::date,(now() AT TIME ZONE (after_config->>'timezone'))::date)+1;
  IF ((effective+(after_config->>'turnover_time')::time) AT TIME ZONE (after_config->>'timezone'))<=(((effective-1)+(before_config->>'turnover_time')::time) AT TIME ZONE (before_config->>'timezone')) THEN
   RAISE EXCEPTION 'This timezone and turnover change would create an invalid reporting period';
  END IF;
  IF ((effective+time '00:00') AT TIME ZONE (after_config->>'timezone'))<=(((effective-1)+time '00:00') AT TIME ZONE (before_config->>'timezone')) THEN RAISE EXCEPTION 'This timezone change would create an invalid calendar period'; END IF;
  history:=history||jsonb_build_array(after_config||jsonb_build_object('effective_day',effective,'updated_at',now(),'updated_by',auth.uid()));
 END IF;
 NEW.settings:=jsonb_set(jsonb_set(NEW.settings,'{shifts}',rules),'{operating_time_history}',history);
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(OLD.id,auth.uid(),'business_time_settings_changed','pharmacies',OLD.id::text,
  jsonb_build_object('previous',previous,'next',rules,'reporting_effective_day',effective));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.preserve_business_time_history() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER preserve_business_time_history BEFORE UPDATE OF settings ON public.pharmacies
FOR EACH ROW WHEN (OLD.settings IS DISTINCT FROM NEW.settings) EXECUTE FUNCTION public.preserve_business_time_history();

CREATE OR REPLACE FUNCTION public.shift_rules(_pharmacy uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT jsonb_build_object('timezone','Africa/Dar_es_Salaam','turnover_time','00:00','overtime_minutes',60,'manager_review_minutes',120,
 'forgotten_hours',24,'inactivity_minutes',30,'closing_reminder_minutes',30,'days',jsonb_build_array(0,1,2,3,4,5,6),
 'open','08:00','close','20:00','always_open',false,'branches','{}'::jsonb)
 || coalesce((SELECT settings->'shifts' FROM pharmacies WHERE id=_pharmacy),'{}'::jsonb)
 || jsonb_build_object('operating_configured',EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND ((settings->'shifts') ? 'weekly' OR (settings->'shifts') ? 'open')))
 WHERE user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()
$$;
REVOKE ALL ON FUNCTION public.shift_rules(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.shift_rules(uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.business_day_summary(_pharmacy uuid,_day date DEFAULT NULL,_branch uuid DEFAULT NULL,_calendar boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE settings jsonb; history jsonb; config jsonb; next_config jsonb; active_config jsonb; start_at timestamptz; end_at timestamptz; totals jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT has_business_permission(_pharmacy,_branch,'reports.finance',false) THEN RAISE EXCEPTION 'Business finance access required'; END IF;
 SELECT p.settings INTO settings FROM pharmacies p WHERE p.id=_pharmacy;
 history:=coalesce(settings->'operating_time_history','[]'::jsonb);
 IF jsonb_array_length(history)=0 THEN history:=jsonb_build_array(jsonb_build_object('effective_day','0001-01-01','timezone',coalesce(settings->'shifts'->>'timezone','Africa/Dar_es_Salaam'),'turnover_time',coalesce(settings->'shifts'->>'turnover_time','00:00'))); END IF;
 SELECT value INTO active_config FROM jsonb_array_elements(history) WITH ORDINALITY v(value,n)
 WHERE (((value->>'effective_day')::date+(value->>'turnover_time')::time) AT TIME ZONE (value->>'timezone'))<=now()
 ORDER BY (value->>'effective_day')::date DESC,n DESC LIMIT 1;
 IF _day IS NULL THEN _day:=((now() AT TIME ZONE (active_config->>'timezone'))-CASE WHEN _calendar THEN interval '0' ELSE ((active_config->>'turnover_time')::time-time '00:00') END)::date; END IF;
 SELECT value INTO config FROM jsonb_array_elements(history) WITH ORDINALITY v(value,n) WHERE (value->>'effective_day')::date<=_day ORDER BY (value->>'effective_day')::date DESC,n DESC LIMIT 1;
 SELECT value INTO next_config FROM jsonb_array_elements(history) WITH ORDINALITY v(value,n) WHERE (value->>'effective_day')::date<=_day+1 ORDER BY (value->>'effective_day')::date DESC,n DESC LIMIT 1;
 start_at:=(_day+CASE WHEN _calendar THEN time '00:00' ELSE (config->>'turnover_time')::time END) AT TIME ZONE (config->>'timezone');
 end_at:=((_day+1)+CASE WHEN _calendar THEN time '00:00' ELSE (next_config->>'turnover_time')::time END) AT TIME ZONE (next_config->>'timezone');
 SELECT jsonb_build_object('transactions',count(*),'sales',coalesce(sum(total),0),'discounts',coalesce(sum(discount),0),'tax',coalesce(sum(tax),0)) INTO totals
 FROM sales WHERE pharmacy_id=_pharmacy AND (_branch IS NULL OR branch_id=_branch) AND created_at>=start_at AND created_at<end_at;
 RETURN totals||jsonb_build_object('day',_day,'start_at',start_at,'end_at',end_at,'timezone',config->>'timezone','end_timezone',next_config->>'timezone','turnover_time',CASE WHEN _calendar THEN '00:00' ELSE config->>'turnover_time' END,
 'server_time',clock_timestamp(),'configuration_history',history,'provisional',end_at>now());
END $$;
REVOKE ALL ON FUNCTION public.business_day_summary(uuid,date,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.business_day_summary(uuid,date,uuid,boolean) TO authenticated;
