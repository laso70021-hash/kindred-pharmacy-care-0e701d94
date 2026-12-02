-- Two scheduled reminder stages; email and browser push are delivered through a leased outbox.
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE TABLE public.shift_push_subscriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 endpoint text NOT NULL UNIQUE, p256dh text NOT NULL, auth_secret text NOT NULL,
 active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (length(endpoint)<=2048 AND endpoint ~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com|[a-zA-Z0-9.-]+[.]notify[.]windows[.]com)/'),
 CHECK (p256dh ~ '^[A-Za-z0-9_-]{87}$' AND auth_secret ~ '^[A-Za-z0-9_-]{22}$')
);
ALTER TABLE public.shift_push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shift_push_subscriptions FROM anon,authenticated;
GRANT ALL ON public.shift_push_subscriptions TO service_role;
CREATE INDEX shift_push_subscriptions_user_idx ON public.shift_push_subscriptions(user_id) WHERE active;
CREATE TABLE public.shift_start_deliveries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reminder_id uuid NOT NULL REFERENCES public.shift_schedule_reminders(id) ON DELETE CASCADE,
 channel text NOT NULL CHECK(channel IN ('email','push')), destination text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sending','sent','failed','cancelled','skipped')),
 attempts integer NOT NULL DEFAULT 0, lease_token uuid, lease_until timestamptz, next_attempt_at timestamptz NOT NULL DEFAULT now(),
 last_error text, sent_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(reminder_id,channel,destination)
);
ALTER TABLE public.shift_start_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shift_start_deliveries FROM anon,authenticated;
GRANT ALL ON public.shift_start_deliveries TO service_role;
CREATE INDEX shift_start_deliveries_due_idx ON public.shift_start_deliveries(next_attempt_at) WHERE status IN ('pending','sending');

CREATE FUNCTION public.configure_shift_start_delivery(_config jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE secret_id uuid;
BEGIN
 IF jsonb_typeof(_config)<>'object' OR coalesce(_config->>'worker_url','') !~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/shift-reminders-dispatch$'
 OR length(coalesce(_config->>'cron_secret',''))<40 OR length(coalesce(_config->>'vapid_public',''))<>87 OR length(coalesce(_config->>'vapid_private',''))<>43
 OR nullif(_config->>'resend_key','') IS NULL THEN RAISE EXCEPTION 'Invalid reminder channel configuration'; END IF;
 SELECT id INTO secret_id FROM vault.secrets WHERE name='afyadawa_shift_start_channels';
 IF secret_id IS NULL THEN PERFORM vault.create_secret(_config::text,'afyadawa_shift_start_channels','Shift email/push provider configuration');
 ELSE PERFORM vault.update_secret(secret_id,_config::text); END IF;
END $$;
CREATE FUNCTION public.get_shift_start_delivery_config() RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT decrypted_secret::jsonb FROM vault.decrypted_secrets WHERE name='afyadawa_shift_start_channels'
$$;
CREATE FUNCTION public.shift_push_public_key() RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 RETURN public.get_shift_start_delivery_config()->>'vapid_public';
END $$;
CREATE FUNCTION public.save_shift_push_subscription(_endpoint text,_p256dh text,_auth text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Confirmed account required'; END IF;
 IF EXISTS(SELECT 1 FROM public.shift_push_subscriptions WHERE endpoint=_endpoint AND user_id<>auth.uid()) THEN RAISE EXCEPTION 'Subscription belongs to another account; renew browser subscription'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.shift_push_subscriptions WHERE endpoint=_endpoint AND user_id=auth.uid()) AND (SELECT count(*) FROM public.shift_push_subscriptions WHERE user_id=auth.uid() AND active)>=10 THEN RAISE EXCEPTION 'At most ten active push devices are supported'; END IF;
 INSERT INTO public.shift_push_subscriptions(user_id,endpoint,p256dh,auth_secret) VALUES(auth.uid(),_endpoint,_p256dh,_auth)
 ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh,auth_secret=excluded.auth_secret,active=true,updated_at=now() WHERE shift_push_subscriptions.user_id=auth.uid() RETURNING id INTO result;
 RETURN result;
END $$;
CREATE FUNCTION public.remove_shift_push_subscription(_endpoint text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 UPDATE public.shift_push_subscriptions SET active=false,updated_at=now() WHERE endpoint=_endpoint AND user_id=auth.uid();
END $$;

CREATE OR REPLACE FUNCTION public.sync_shift_occurrence_reminder(_occurrence uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE o public.shift_schedule_occurrences; minutes integer; desired_key text;
BEGIN
 SELECT * INTO o FROM public.shift_schedule_occurrences WHERE id=_occurrence;
 IF o.id IS NULL THEN RETURN; END IF;
 UPDATE public.shift_schedule_reminders r SET status='cancelled',cancelled_at=now()
 WHERE r.occurrence_id=o.id AND r.status='pending' AND
 (o.status<>'working' OR o.deleted_at IS NOT NULL OR o.starts_at<=now() OR r.user_id<>o.user_id OR r.reminder_key NOT IN ('upcoming-60-v'||o.revision,'upcoming-30-v'||o.revision));
 UPDATE public.shift_start_deliveries d SET status='cancelled',lease_until=NULL,last_error='Assignment changed or cancelled'
 FROM public.shift_schedule_reminders r WHERE d.reminder_id=r.id AND r.occurrence_id=o.id AND d.status IN ('pending','sending') AND
 (o.status<>'working' OR o.deleted_at IS NOT NULL OR o.starts_at<=now() OR r.user_id<>o.user_id OR r.reminder_key NOT IN ('upcoming-60-v'||o.revision,'upcoming-30-v'||o.revision));
 IF o.status='working' AND o.deleted_at IS NULL AND o.starts_at>now() AND EXISTS(SELECT 1 FROM public.shift_schedules s WHERE s.id=o.schedule_id AND s.status='active') THEN
  FOREACH minutes IN ARRAY ARRAY[60,30] LOOP
   desired_key:='upcoming-'||minutes||'-v'||o.revision;
   INSERT INTO public.shift_schedule_reminders(occurrence_id,pharmacy_id,user_id,reminder_key,remind_at)
   VALUES(o.id,o.pharmacy_id,o.user_id,desired_key,o.starts_at-make_interval(mins=>minutes))
   ON CONFLICT(occurrence_id,user_id,reminder_key) DO NOTHING;
  END LOOP;
 END IF;
END $$;
CREATE FUNCTION public.sync_shift_start_after_occurrence() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN PERFORM public.sync_shift_occurrence_reminder(NEW.id); RETURN NEW; END $$;
CREATE TRIGGER sync_shift_start_channels AFTER INSERT OR UPDATE OF starts_at,user_id,branch_id,status,revision,deleted_at ON public.shift_schedule_occurrences FOR EACH ROW EXECUTE FUNCTION public.sync_shift_start_after_occurrence();

CREATE FUNCTION public.claim_shift_start_deliveries() RETURNS SETOF jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d public.shift_start_deliveries; details record; subscription public.shift_push_subscriptions; token uuid;
BEGIN
 -- Existing attendance reminders remain unchanged. The same routine delivers both roster bell stages.
 UPDATE public.shift_schedule_reminders SET status='cancelled',cancelled_at=now() WHERE status='pending' AND remind_at<=now()-interval '5 minutes';
 PERFORM public.shift_reminders();
 -- Queue channels only in their five-minute stage window. Never catch up stale stages after an outage.
 INSERT INTO public.shift_start_deliveries(reminder_id,channel,destination)
 SELECT r.id,'email','employee' FROM public.shift_schedule_reminders r JOIN public.shift_schedule_occurrences o ON o.id=r.occurrence_id
 WHERE r.reminder_key IN ('upcoming-60-v'||o.revision,'upcoming-30-v'||o.revision) AND r.status<>'cancelled'
 AND r.remind_at<=now() AND r.remind_at>now()-interval '5 minutes' AND o.starts_at>now() AND o.status='working' AND o.deleted_at IS NULL
 ON CONFLICT DO NOTHING;
 INSERT INTO public.shift_start_deliveries(reminder_id,channel,destination)
 SELECT r.id,'push',p.id::text FROM public.shift_schedule_reminders r JOIN public.shift_schedule_occurrences o ON o.id=r.occurrence_id
 JOIN public.shift_push_subscriptions p ON p.user_id=o.user_id AND p.active
 WHERE r.reminder_key IN ('upcoming-60-v'||o.revision,'upcoming-30-v'||o.revision) AND r.status<>'cancelled'
 AND r.remind_at<=now() AND r.remind_at>now()-interval '5 minutes' AND o.starts_at>now() AND o.status='working' AND o.deleted_at IS NULL
 ON CONFLICT DO NOTHING;
 FOR d IN SELECT * FROM public.shift_start_deliveries WHERE (status='pending' OR status='sending' AND lease_until<now()) AND attempts<3 AND next_attempt_at<=now() ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 50 LOOP
  SELECT o.*,r.reminder_key,r.remind_at,r.status reminder_status,p.name business_name,b.name branch_name,u.email,u.email_confirmed_at INTO details
  FROM public.shift_schedule_reminders r JOIN public.shift_schedule_occurrences o ON o.id=r.occurrence_id
  JOIN public.pharmacies p ON p.id=o.pharmacy_id JOIN public.branches b ON b.id=o.branch_id JOIN auth.users u ON u.id=o.user_id WHERE r.id=d.reminder_id;
  IF details.id IS NULL OR details.status<>'working' OR details.deleted_at IS NOT NULL OR details.starts_at<=now() OR details.reminder_status='cancelled'
   OR details.remind_at<=now()-interval '5 minutes' OR details.reminder_key NOT IN ('upcoming-60-v'||details.revision,'upcoming-30-v'||details.revision)
   OR NOT EXISTS(SELECT 1 FROM public.branches b WHERE b.id=details.branch_id AND b.is_active)
   OR NOT EXISTS(SELECT 1 FROM public.shift_schedules s WHERE s.id=details.schedule_id AND s.status='active')
   OR NOT EXISTS(SELECT 1 FROM public.pharmacy_memberships m WHERE m.pharmacy_id=details.pharmacy_id AND m.user_id=details.user_id AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
     AND CASE WHEN coalesce(cardinality(m.branch_ids),0)>0 THEN details.branch_id=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN m.branch_id=details.branch_id ELSE true END)
  THEN UPDATE public.shift_start_deliveries SET status='cancelled',lease_until=NULL,last_error='Reminder is stale or access was revoked' WHERE id=d.id; CONTINUE; END IF;
  IF d.channel='email' AND (details.email_confirmed_at IS NULL OR coalesce(details.email,'') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') THEN
    UPDATE public.shift_start_deliveries SET status='skipped',last_error='Employee confirmed email unavailable' WHERE id=d.id; CONTINUE;
  END IF;
  subscription:=NULL;
  IF d.channel='push' THEN
   SELECT * INTO subscription FROM public.shift_push_subscriptions WHERE id::text=d.destination AND user_id=details.user_id AND active;
   IF subscription.id IS NULL THEN UPDATE public.shift_start_deliveries SET status='skipped',last_error='Device subscription inactive' WHERE id=d.id; CONTINUE; END IF;
  END IF;
  token:=gen_random_uuid();
  UPDATE public.shift_start_deliveries SET status='sending',attempts=attempts+1,lease_token=token,lease_until=now()+interval '90 seconds' WHERE id=d.id;
  RETURN NEXT jsonb_build_object('id',d.id,'token',token,'channel',d.channel,'email',CASE WHEN d.channel='email' THEN details.email END,
   'userId',details.user_id,'pharmacyId',details.pharmacy_id,'business',details.business_name,'branch',details.branch_name,'startsAt',details.starts_at,'timezone',details.timezone,
   'minutes',CASE WHEN details.reminder_key LIKE 'upcoming-60-%' THEN 60 ELSE 30 END,
   'subscription',CASE WHEN d.channel='push' THEN jsonb_build_object('endpoint',subscription.endpoint,'keys',jsonb_build_object('p256dh',subscription.p256dh,'auth',subscription.auth_secret)) END);
 END LOOP;
END $$;
CREATE FUNCTION public.finish_shift_start_delivery(_id uuid,_token uuid,_sent boolean,_error text DEFAULT NULL,_expired boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d public.shift_start_deliveries;
BEGIN
 SELECT * INTO d FROM public.shift_start_deliveries WHERE id=_id AND lease_token=_token AND status='sending' FOR UPDATE;
 IF d.id IS NULL THEN RETURN; END IF;
 UPDATE public.shift_start_deliveries SET status=CASE WHEN _sent THEN 'sent' WHEN _expired OR attempts>=3 THEN 'failed' ELSE 'pending' END,
 sent_at=CASE WHEN _sent THEN now() ELSE NULL END,lease_until=NULL,lease_token=NULL,last_error=CASE WHEN _sent THEN NULL ELSE left(coalesce(_error,'Delivery failed'),300) END,
 next_attempt_at=now()+interval '20 seconds' WHERE id=d.id;
 IF _expired AND d.channel='push' THEN UPDATE public.shift_push_subscriptions SET active=false,updated_at=now() WHERE id::text=d.destination; END IF;
END $$;
CREATE FUNCTION public.dispatch_shift_start_tick() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE config jsonb;
BEGIN
 config:=public.get_shift_start_delivery_config();
 IF config->>'worker_url' IS NULL THEN RETURN; END IF;
 PERFORM net.http_post(url:=config->>'worker_url',headers:=jsonb_build_object('Content-Type','application/json','x-reminder-secret',config->>'cron_secret'),body:='{}'::jsonb,timeout_milliseconds:=45000);
END $$;

REVOKE ALL ON FUNCTION public.configure_shift_start_delivery(jsonb),public.get_shift_start_delivery_config(),public.claim_shift_start_deliveries(),public.finish_shift_start_delivery(uuid,uuid,boolean,text,boolean),public.dispatch_shift_start_tick(),public.sync_shift_start_after_occurrence() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.configure_shift_start_delivery(jsonb),public.get_shift_start_delivery_config(),public.claim_shift_start_deliveries(),public.finish_shift_start_delivery(uuid,uuid,boolean,text,boolean) TO service_role;
REVOKE ALL ON FUNCTION public.shift_push_public_key(),public.save_shift_push_subscription(text,text,text),public.remove_shift_push_subscription(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.shift_push_public_key(),public.save_shift_push_subscription(text,text,text),public.remove_shift_push_subscription(text) TO authenticated;
REVOKE ALL ON FUNCTION public.sync_shift_occurrence_reminder(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sync_shift_occurrence_reminder(uuid) TO service_role;
-- Update only future operational schedules; no historical notifications or test records are created.
DO $$ DECLARE o record; BEGIN FOR o IN SELECT id FROM public.shift_schedule_occurrences WHERE starts_at>now() LOOP PERFORM public.sync_shift_occurrence_reminder(o.id); END LOOP; END $$;
SELECT cron.schedule('afyadawa-shift-start-delivery','* * * * *','SELECT public.dispatch_shift_start_tick()');
REVOKE EXECUTE ON FUNCTION net.http_post(text,jsonb,jsonb,jsonb,integer) FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';
