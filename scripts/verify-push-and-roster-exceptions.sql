-- Rollback-only integration checks; no test subscription, roster or user survives.
BEGIN;
CREATE TEMP TABLE roster_fixture AS SELECT gen_random_uuid() actor,gen_random_uuid() pharmacy,gen_random_uuid() branch,gen_random_uuid() recurring,gen_random_uuid() exception,current_date+2 base;
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data)
 SELECT actor,actor::text||'@roster-test.invalid',now(),'{}','{}' FROM roster_fixture;
INSERT INTO pharmacies(id,name,owner_id,status,trial_ends_at,plan_id)
 SELECT pharmacy,'ROLLBACK ONLY roster regression',actor,'trial',now()+interval '1 day',(SELECT id FROM subscription_plans ORDER BY max_employees DESC NULLS FIRST LIMIT 1) FROM roster_fixture;
INSERT INTO branches(id,pharmacy_id,name,code,is_main) SELECT branch,pharmacy,'Rollback fixture','ROSTER-TEST',true FROM roster_fixture;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',(SELECT actor FROM roster_fixture),'role','authenticated')::text,true);
DO $$
DECLARE f record; result uuid; rejected boolean:=false;
BEGIN
 SELECT * INTO f FROM roster_fixture;
 IF NOT public.valid_shift_push_endpoint('https://fcm.googleapis.com:443/wp/fixture') OR NOT public.valid_shift_push_endpoint('HTTPS://FCM.GOOGLEAPIS.COM/wp/fixture') OR NOT public.valid_shift_push_endpoint('https://wns2-example.notify.windows.com:443/w/?fixture') THEN RAISE EXCEPTION 'Valid provider rejected'; END IF;
 IF public.valid_shift_push_endpoint('https://fcm.googleapis.com.attacker.test/fixture') OR public.valid_shift_push_endpoint('https://127.0.0.1/fixture') OR public.valid_shift_push_endpoint('https://fcm.googleapis.com/fixture'||chr(10)) OR public.valid_shift_push_endpoint('https://fcm.googleapis.com:444/fixture') THEN RAISE EXCEPTION 'Unsafe provider accepted'; END IF;
 result:=public.save_shift_push_subscription('https://fcm.googleapis.com:443/wp/rollback-'||f.actor,repeat('A',87),repeat('B',22));
 IF NOT EXISTS(SELECT 1 FROM shift_push_subscriptions WHERE id=result AND user_id=f.actor) THEN RAISE EXCEPTION 'Subscription was not saved for actor'; END IF;
 BEGIN
  PERFORM public.save_shift_push_subscription('https://example.test/unsupported',repeat('A',87),repeat('B',22));
 EXCEPTION WHEN invalid_parameter_value THEN rejected:=true;
 END;
 IF NOT rejected THEN RAISE EXCEPTION 'Unsupported service was not rejected clearly'; END IF;
 INSERT INTO shift_schedules(id,pharmacy_id,branch_id,user_id,timezone,recurrence,start_date,end_date,occurrence_status,created_by)
 VALUES(f.exception,f.pharmacy,f.branch,f.actor,'Africa/Dar_es_Salaam','once',f.base,f.base,'leave',f.actor);
 PERFORM materialize_shift_schedule(f.exception);
 INSERT INTO shift_schedules(id,pharmacy_id,branch_id,user_id,timezone,recurrence,start_date,end_date,weekly_days,created_by)
 VALUES(f.recurring,f.pharmacy,f.branch,f.actor,'Africa/Dar_es_Salaam','weekly',f.base-1,f.base+1,
 (SELECT jsonb_agg(jsonb_build_object('weekday',d,'status','working','start','08:00','end','16:00')) FROM generate_series(0,6) d),f.actor);
 IF materialize_shift_schedule(f.recurring)<>2 THEN RAISE EXCEPTION 'Recurring roster did not skip leave'; END IF;
 IF materialize_shift_schedule(f.recurring)<>2 THEN RAISE EXCEPTION 'Resaving recurring roster failed'; END IF;
 IF EXISTS(SELECT 1 FROM shift_schedule_occurrences WHERE schedule_id=f.recurring AND occurrence_date=f.base AND status='working') THEN RAISE EXCEPTION 'Leave was overwritten'; END IF;
 INSERT INTO shift_schedules(pharmacy_id,branch_id,user_id,timezone,recurrence,start_date,end_date,occurrence_status,created_by)
 VALUES(f.pharmacy,f.branch,f.actor,'Africa/Dar_es_Salaam','once',f.base-1,f.base-1,'off',f.actor) RETURNING id INTO result;
 PERFORM materialize_shift_schedule(result);
 IF materialize_shift_schedule(f.recurring)<>1 THEN RAISE EXCEPTION 'OFF exception did not survive recurring update'; END IF;
 IF NOT EXISTS(SELECT 1 FROM shift_schedule_occurrences WHERE schedule_id=f.recurring AND occurrence_date=f.base-1 AND status='cancelled') THEN RAISE EXCEPTION 'Old work was reactivated'; END IF;
 rejected:=false;
 BEGIN
  INSERT INTO shift_schedules(pharmacy_id,branch_id,user_id,timezone,recurrence,start_date,end_date,start_time,end_time,created_by)
  VALUES(f.pharmacy,f.branch,f.actor,'Africa/Dar_es_Salaam','once',f.base,f.base,'08:00','16:00',f.actor) RETURNING id INTO result;
  PERFORM materialize_shift_schedule(result);
 EXCEPTION WHEN exclusion_violation THEN rejected:=true;
 END;
 IF NOT rejected THEN RAISE EXCEPTION 'Single-date work must not override leave'; END IF;
 IF has_function_privilege('anon','public.save_shift_push_subscription(text,text,text)','EXECUTE') OR has_table_privilege('authenticated','public.shift_push_subscriptions','INSERT') THEN RAISE EXCEPTION 'Push access controls changed'; END IF;
END $$;
ROLLBACK;
SELECT 'push registration, provider safety, recurring exceptions, retries and one-off conflict checks passed; all fixtures rolled back' AS result;
