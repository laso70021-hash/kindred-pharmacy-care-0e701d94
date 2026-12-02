-- Keep database registration and the delivery worker on the same strict provider policy.
CREATE OR REPLACE FUNCTION public.valid_shift_push_endpoint(_endpoint text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public,pg_temp AS $$
 SELECT coalesce(length(_endpoint)<=2048
  AND _endpoint ~* '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com|([a-z0-9]([a-z0-9-]*[a-z0-9])?[.])+notify[.]windows[.]com)(:443)?/.+$'
  AND _endpoint ~ '^[!-~]+$'
  AND _endpoint !~ '[[:space:][:cntrl:]#]' AND position(chr(92) in _endpoint)=0,false)
$$;
REVOKE ALL ON FUNCTION public.valid_shift_push_endpoint(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.valid_shift_push_endpoint(text) TO authenticated,service_role;
ALTER TABLE public.shift_push_subscriptions DROP CONSTRAINT shift_push_subscriptions_endpoint_check;
ALTER TABLE public.shift_push_subscriptions ADD CONSTRAINT shift_push_subscriptions_endpoint_check CHECK (public.valid_shift_push_endpoint(endpoint));
DO $$
DECLARE definition text;
BEGIN
 SELECT replace(pg_get_functiondef('public.save_shift_push_subscription(text,text,text)'::regprocedure),E'\r\n',E'\n') INTO definition;
 IF position('public.valid_shift_push_endpoint(_endpoint)' in definition)=0 THEN
  IF position(' INSERT INTO public.shift_push_subscriptions' in definition)=0 THEN RAISE EXCEPTION 'Unexpected push subscription function'; END IF;
  definition:=replace(definition,' INSERT INTO public.shift_push_subscriptions',
   E' IF NOT public.valid_shift_push_endpoint(_endpoint) THEN RAISE EXCEPTION USING ERRCODE = ''22023'', MESSAGE = ''This browser returned an unsupported push service. Open Afyadawa in Chrome, Edge, Firefox or Safari to enable push reminders. Email reminders remain available.''; END IF;\n INSERT INTO public.shift_push_subscriptions');
  EXECUTE definition;
 END IF;
END $$;
