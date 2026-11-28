-- Central business-hours contract. No customer configurations are rewritten by deployment.
CREATE OR REPLACE FUNCTION public.validate_weekly_hours(_week jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=public,pg_temp AS $$
DECLARE day jsonb; opening integer; closing integer; bs integer; be integer; start_text text; end_text text;
BEGIN
 IF jsonb_typeof(_week) IS DISTINCT FROM 'array' THEN RETURN false; END IF;
 IF jsonb_array_length(_week)<>7 THEN RETURN false; END IF;
 FOR day IN SELECT value FROM jsonb_array_elements(_week) LOOP
  IF jsonb_typeof(day->'enabled') IS DISTINCT FROM 'boolean' OR jsonb_typeof(day->'always_open') IS DISTINCT FROM 'boolean'
   OR coalesce(day->>'open','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR coalesce(day->>'close','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
   OR ((day->>'enabled')::boolean AND NOT (day->>'always_open')::boolean AND day->>'open'=day->>'close') THEN RETURN false; END IF;
  start_text:=nullif(day->>'break_start','');end_text:=nullif(day->>'break_end','');
  IF (start_text IS NULL)<>(end_text IS NULL) THEN RETURN false; END IF;
  IF start_text IS NOT NULL THEN
   IF start_text !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR end_text !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR start_text=end_text THEN RETURN false; END IF;
   IF (day->>'enabled')::boolean THEN
    opening:=CASE WHEN (day->>'always_open')::boolean THEN 0 ELSE extract(hour from(day->>'open')::time)::int*60+extract(minute from(day->>'open')::time)::int END;
    closing:=CASE WHEN (day->>'always_open')::boolean THEN 1440 ELSE extract(hour from(day->>'close')::time)::int*60+extract(minute from(day->>'close')::time)::int END;
    IF closing<opening THEN closing:=closing+1440; END IF;
    bs:=extract(hour from start_text::time)::int*60+extract(minute from start_text::time)::int;
    be:=extract(hour from end_text::time)::int*60+extract(minute from end_text::time)::int;
    IF bs<opening THEN bs:=bs+1440; END IF;
    IF be<=bs%1440 THEN be:=be+1440; END IF;
    IF be<opening THEN be:=be+1440; END IF;
    IF bs<opening OR be>closing OR bs>=be THEN RETURN false; END IF;
   END IF;
  END IF;
 END LOOP;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.validate_weekly_hours(jsonb) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.business_hours_week(_rules jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path=public,pg_temp AS $$
 SELECT coalesce(_rules->'weekly',(SELECT jsonb_agg(jsonb_build_object('enabled',coalesce(_rules->'days','[0,1,2,3,4,5,6]'::jsonb) @> to_jsonb(ARRAY[i]),'open',coalesce(_rules->>'open','08:00'),'close',coalesce(_rules->>'close','20:00'),'always_open',coalesce((_rules->>'always_open')::boolean,false)) ORDER BY i) FROM generate_series(0,6)i))
$$;
REVOKE ALL ON FUNCTION public.business_hours_week(jsonb) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.evaluate_business_hours(_configuration jsonb,_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=public,pg_temp AS $$
DECLARE zone text:=_configuration->>'timezone'; week jsonb:=_configuration->'weekly'; enabled boolean:=(_configuration->>'enabled')::boolean;
 today date; d date; i int; day jsonb; opening timestamptz; closing timestamptz; bs timestamptz; be timestamptz;
 windows jsonb:='[]'; segments jsonb:='[]'; merged jsonb; operating jsonb; current_window jsonb; future_window jsonb; active_segment jsonb;
 next_open timestamptz; next_close timestamptz; next_change timestamptz; on_break boolean; continuous boolean; status text; progress numeric:=0;
BEGIN
 IF _at IS NULL OR NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=zone) OR NOT validate_weekly_hours(week) THEN RAISE EXCEPTION 'Valid timezone, server time and weekly schedule required'; END IF;
 today:=(_at AT TIME ZONE zone)::date;
 IF NOT enabled THEN RETURN jsonb_build_object('status','disabled','available',true,'server_time',_at,'timezone',zone,'local_time',to_char(_at AT TIME ZONE zone,'YYYY-MM-DD HH24:MI:SS'),'today',extract(dow from today),'today_schedule',week->extract(dow from today)::int,'progress',0,'next_opening_at',null,'next_closing_at',null,'next_change_at',null,'active_window',null,'next_window',null,'continuous_hours',false); END IF;
 FOR i IN -1..8 LOOP
  d:=today+i;day:=week->extract(dow from d)::int;
  IF NOT (day->>'enabled')::boolean THEN CONTINUE; END IF;
  opening:=(d+CASE WHEN (day->>'always_open')::boolean THEN time '00:00' ELSE (day->>'open')::time END) AT TIME ZONE zone;
  closing:=((d+CASE WHEN (day->>'always_open')::boolean OR (day->>'close')::time<(day->>'open')::time THEN 1 ELSE 0 END)+CASE WHEN (day->>'always_open')::boolean THEN time '00:00' ELSE (day->>'close')::time END) AT TIME ZONE zone;
  bs:=null;be:=null;
  IF nullif(day->>'break_start','') IS NOT NULL THEN
   bs:=((d+CASE WHEN NOT (day->>'always_open')::boolean AND (day->>'break_start')::time<(day->>'open')::time THEN 1 ELSE 0 END)+(day->>'break_start')::time) AT TIME ZONE zone;
   be:=(((bs AT TIME ZONE zone)::date+CASE WHEN (day->>'break_end')::time<=(day->>'break_start')::time THEN 1 ELSE 0 END)+(day->>'break_end')::time) AT TIME ZONE zone;
   bs:=greatest(opening,least(bs,closing));be:=greatest(bs,least(be,closing));
   IF bs=be THEN bs:=null;be:=null; END IF;
  END IF;
  windows:=windows||jsonb_build_array(jsonb_build_object('start',opening,'end',closing,'source_day',d,'schedule',day,'break_start_at',bs,'break_end_at',be));
  IF bs IS NULL THEN segments:=segments||jsonb_build_array(jsonb_build_object('start',opening,'end',closing));
  ELSE
   IF opening<bs THEN segments:=segments||jsonb_build_array(jsonb_build_object('start',opening,'end',bs)); END IF;
   IF be<closing THEN segments:=segments||jsonb_build_array(jsonb_build_object('start',be,'end',closing)); END IF;
  END IF;
 END LOOP;
 -- Merge touching/overlapping windows so midnight never creates a false closure.
 WITH source AS(SELECT (value->>'start')::timestamptz a,(value->>'end')::timestamptz b FROM jsonb_array_elements(segments)),
 prior AS(SELECT *,max(b) OVER(ORDER BY a,b ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) last_b FROM source),
 grouped AS(SELECT *,sum(CASE WHEN last_b IS NULL OR a>last_b THEN 1 ELSE 0 END) OVER(ORDER BY a,b) g FROM prior),
 ranges AS(SELECT min(a) a,max(b) b FROM grouped GROUP BY g)
 SELECT coalesce(jsonb_agg(jsonb_build_object('start',a,'end',b) ORDER BY a),'[]') INTO merged FROM ranges;
 WITH source AS(SELECT (value->>'start')::timestamptz a,(value->>'end')::timestamptz b FROM jsonb_array_elements(windows)),
 prior AS(SELECT *,max(b) OVER(ORDER BY a,b ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) last_b FROM source),
 grouped AS(SELECT *,sum(CASE WHEN last_b IS NULL OR a>last_b THEN 1 ELSE 0 END) OVER(ORDER BY a,b) g FROM prior),
 ranges AS(SELECT min(a) a,max(b) b FROM grouped GROUP BY g)
 SELECT coalesce(jsonb_agg(jsonb_build_object('start',a,'end',b) ORDER BY a),'[]') INTO operating FROM ranges;
 SELECT value INTO current_window FROM jsonb_array_elements(windows) WHERE (value->>'start')::timestamptz<=_at AND (value->>'end')::timestamptz>_at ORDER BY (value->>'start')::timestamptz DESC LIMIT 1;
 SELECT value INTO future_window FROM jsonb_array_elements(windows) WHERE (value->>'start')::timestamptz>_at ORDER BY (value->>'start')::timestamptz LIMIT 1;
 SELECT value INTO active_segment FROM jsonb_array_elements(merged) WHERE (value->>'start')::timestamptz<=_at AND (value->>'end')::timestamptz>_at LIMIT 1;
 on_break:=current_window IS NOT NULL AND active_segment IS NULL;
 SELECT bool_and((value->>'enabled')::boolean AND (value->>'always_open')::boolean) INTO continuous FROM jsonb_array_elements(week);
 SELECT min((value->>'start')::timestamptz) INTO next_open FROM jsonb_array_elements(merged) WHERE (value->>'start')::timestamptz>_at;
 IF active_segment IS NOT NULL THEN next_change:=(active_segment->>'end')::timestamptz; ELSE next_change:=next_open; END IF;
 IF NOT continuous THEN
  SELECT (value->>'end')::timestamptz INTO next_close FROM jsonb_array_elements(operating) WHERE (value->>'end')::timestamptz>_at ORDER BY (value->>'start')::timestamptz LIMIT 1;
 END IF;
 IF continuous AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(week) WHERE nullif(value->>'break_start','') IS NOT NULL) THEN next_change:=null;next_open:=null; END IF;
 status:=CASE WHEN active_segment IS NOT NULL THEN 'open' WHEN on_break THEN 'on_break' ELSE 'closed' END;
 IF current_window IS NOT NULL THEN progress:=least(100,greatest(0,100*extract(epoch from(_at-(current_window->>'start')::timestamptz))/nullif(extract(epoch from((current_window->>'end')::timestamptz-(current_window->>'start')::timestamptz)),0))); END IF;
 RETURN jsonb_build_object('status',status,'available',active_segment IS NOT NULL,'server_time',_at,'timezone',zone,'local_time',to_char(_at AT TIME ZONE zone,'YYYY-MM-DD HH24:MI:SS'),'today',extract(dow from today),'today_schedule',week->extract(dow from today)::int,'active_window',current_window,'next_window',future_window,'next_opening_at',next_open,'next_closing_at',next_close,'next_change_at',next_change,'progress',progress,'continuous_hours',continuous);
END $$;
REVOKE ALL ON FUNCTION public.evaluate_business_hours(jsonb,timestamptz) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.validate_business_hours_draft(_configuration jsonb) RETURNS void
LANGUAGE plpgsql STABLE SET search_path=public,pg_temp AS $$
BEGIN
 IF jsonb_typeof(_configuration) IS DISTINCT FROM 'object' OR NOT (_configuration ?& ARRAY['enabled','timezone','report_mode','turnover_time','weekly']) OR jsonb_typeof(_configuration->'enabled') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Complete business hours configuration required'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(_configuration) k(name) WHERE k.name<>ALL(ARRAY['enabled','timezone','report_mode','turnover_time','weekly'])) THEN RAISE EXCEPTION 'Unsupported business hours field'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=_configuration->>'timezone') OR coalesce(_configuration->>'report_mode','') NOT IN ('calendar','custom') OR coalesce(_configuration->>'turnover_time','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR NOT validate_weekly_hours(_configuration->'weekly') THEN RAISE EXCEPTION 'Invalid timezone, reporting period, weekly schedule or break'; END IF;
 IF _configuration->>'report_mode'='calendar' AND _configuration->>'turnover_time'<>'00:00' THEN RAISE EXCEPTION 'Calendar reporting begins at midnight'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.validate_business_hours_draft(jsonb) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.validate_business_hours_attributes() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE rules jsonb:=NEW.settings->'shifts'; previous jsonb:=OLD.settings->'shifts'; key text; before_hours jsonb; after_hours jsonb;
 keys text[]:=ARRAY['hours_enabled','timezone','report_mode','turnover_time','weekly','centralized_hours','open','close','days','always_open','branches'];
BEGIN
 IF rules IS NULL THEN RETURN NEW; END IF;
 FOREACH key IN ARRAY ARRAY['hours_enabled','centralized_hours'] LOOP
  IF rules ? key AND jsonb_typeof(rules->key) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Business hours flag % must be true or false',key; END IF;
 END LOOP;
 IF rules ? 'report_mode' AND coalesce(rules->>'report_mode','') NOT IN ('calendar','custom') THEN RAISE EXCEPTION 'Invalid reporting period mode'; END IF;
 SELECT coalesce(jsonb_object_agg(k,v),'{}') INTO before_hours FROM jsonb_each(coalesce(previous,'{}')) p(k,v) WHERE k=ANY(keys);
 SELECT coalesce(jsonb_object_agg(k,v),'{}') INTO after_hours FROM jsonb_each(rules) p(k,v) WHERE k=ANY(keys);
 rules:=rules-ARRAY['hours_updated_at','hours_updated_by'];
 IF before_hours IS DISTINCT FROM after_hours THEN rules:=rules||jsonb_build_object('hours_updated_at',clock_timestamp(),'hours_updated_by',auth.uid());
 ELSE
  FOREACH key IN ARRAY ARRAY['hours_updated_at','hours_updated_by'] LOOP IF previous ? key THEN rules:=jsonb_set(rules,ARRAY[key],previous->key); END IF; END LOOP;
 END IF;
 IF previous IS NULL AND rules='{}'::jsonb THEN NEW.settings:=NEW.settings-'shifts';
 ELSE NEW.settings:=jsonb_set(NEW.settings,'{shifts}',rules); END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_business_hours_attributes() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER business_hours_attributes BEFORE UPDATE OF settings ON public.pharmacies
FOR EACH ROW WHEN ((OLD.settings->'shifts') IS DISTINCT FROM (NEW.settings->'shifts')) EXECUTE FUNCTION public.validate_business_hours_attributes();

CREATE OR REPLACE FUNCTION public.business_hours_configuration(_pharmacy uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE rules jsonb; draft jsonb; moment timestamptz:=clock_timestamp();
BEGIN
 IF auth.uid() IS NULL OR NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Business access denied'; END IF;
 rules:=shift_rules(_pharmacy);
 draft:=jsonb_build_object('enabled',coalesce((rules->>'hours_enabled')::boolean,(rules->>'operating_configured')::boolean,false),'timezone',rules->>'timezone','report_mode',CASE WHEN coalesce(rules->>'turnover_time','00:00')<>'00:00' THEN 'custom' ELSE coalesce(rules->>'report_mode','calendar') END,'turnover_time',coalesce(rules->>'turnover_time','00:00'),'weekly',business_hours_week(rules));
 RETURN jsonb_build_object('configuration',draft,'status',evaluate_business_hours(draft,moment),'server_time',moment,'can_edit',is_pharmacy_owner(_pharmacy) AND pharmacy_is_current(_pharmacy),'centralized',coalesce((rules->>'centralized_hours')::boolean,false),'updated_at',rules->>'hours_updated_at','updated_by',rules->>'hours_updated_by','reporting_history',(SELECT coalesce(settings->'operating_time_history','[]'::jsonb) FROM pharmacies WHERE id=_pharmacy));
END $$;
REVOKE ALL ON FUNCTION public.business_hours_configuration(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.business_hours_configuration(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.preview_business_hours(_pharmacy uuid,_configuration jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT is_pharmacy_owner(_pharmacy) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Business owner access required'; END IF;
 PERFORM validate_business_hours_draft(_configuration);
 RETURN evaluate_business_hours(_configuration,clock_timestamp());
END $$;
REVOKE ALL ON FUNCTION public.preview_business_hours(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.preview_business_hours(uuid,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_business_hours(_pharmacy uuid,_configuration jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE current_settings jsonb; rules jsonb;
BEGIN
 IF NOT is_pharmacy_owner(_pharmacy) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Business owner access required'; END IF;
 IF NOT pharmacy_is_current(_pharmacy) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Current subscription required'; END IF;
 PERFORM validate_business_hours_draft(_configuration);
 SELECT coalesce(settings,'{}'::jsonb) INTO current_settings FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 rules:=coalesce(current_settings->'shifts','{}'::jsonb)||jsonb_build_object('hours_enabled',(_configuration->>'enabled')::boolean,'timezone',_configuration->>'timezone','report_mode',_configuration->>'report_mode','turnover_time',_configuration->>'turnover_time','weekly',_configuration->'weekly','centralized_hours',true,'hours_updated_at',clock_timestamp(),'hours_updated_by',auth.uid());
 UPDATE pharmacies SET settings=jsonb_set(current_settings,'{shifts}',rules),updated_at=now() WHERE id=_pharmacy;
END $$;
REVOKE ALL ON FUNCTION public.save_business_hours(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_business_hours(uuid,jsonb) TO authenticated;

-- Effective branch rules resolve from the parent. Preserve legacy raw overrides for audit/rollback.
DO $patch$
DECLARE definition text; updated text;
BEGIN
 SELECT pg_get_functiondef('public.shift_rules(uuid)'::regprocedure) INTO definition;
 updated:=replace(definition,' WHERE user_belongs_to_pharmacy',
 ' || CASE WHEN coalesce((SELECT (settings->''shifts''->>''centralized_hours'')::boolean FROM pharmacies WHERE id=_pharmacy),false) THEN jsonb_build_object(''branches'',''{}''::jsonb) ELSE ''{}''::jsonb END
 WHERE user_belongs_to_pharmacy');
 IF updated=definition THEN RAISE EXCEPTION 'Effective branch rules anchor changed'; END IF;
 EXECUTE updated;
END $patch$;
