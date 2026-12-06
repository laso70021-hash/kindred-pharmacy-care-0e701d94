ALTER FUNCTION public.save_shift_schedule(jsonb, integer, text) RENAME TO save_shift_schedule_internal;
REVOKE ALL ON FUNCTION public.save_shift_schedule_internal(jsonb, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_shift_schedule_internal(jsonb, integer, text) TO service_role;

CREATE TABLE public.shift_schedule_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  input jsonb NOT NULL,
  expected_revision integer,
  idempotency_key text NOT NULL,
  result_schedule_id uuid REFERENCES public.shift_schedules(id) ON DELETE CASCADE,
  result_revision integer,
  result_occurrence_count integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.shift_schedule_requests TO authenticated;
GRANT ALL ON public.shift_schedule_requests TO service_role;
ALTER TABLE public.shift_schedule_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users submit own schedule requests" ON public.shift_schedule_requests
  FOR INSERT TO authenticated WITH CHECK (actor_id = auth.uid());
CREATE POLICY "Users read own schedule requests" ON public.shift_schedule_requests
  FOR SELECT TO authenticated USING (actor_id = auth.uid());
CREATE INDEX shift_schedule_requests_actor_idx ON public.shift_schedule_requests(actor_id, created_at);
CREATE INDEX shift_schedule_requests_result_idx ON public.shift_schedule_requests(result_schedule_id);

CREATE OR REPLACE FUNCTION public.process_shift_schedule_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE saved record;
BEGIN
  IF NEW.actor_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Schedule request actor must be the signed-in user'; END IF;
  SELECT * INTO saved FROM public.save_shift_schedule_internal(NEW.input, NEW.expected_revision, NEW.idempotency_key);
  NEW.result_schedule_id := saved.schedule_id;
  NEW.result_revision := saved.revision;
  NEW.result_occurrence_count := saved.occurrence_count;
  RETURN NEW;
END;
$$;
CREATE TRIGGER process_shift_schedule_request
  BEFORE INSERT ON public.shift_schedule_requests
  FOR EACH ROW EXECUTE FUNCTION public.process_shift_schedule_request();
REVOKE ALL ON FUNCTION public.process_shift_schedule_request() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_shift_schedule(_input jsonb, _expected_revision integer DEFAULT NULL, _idempotency_key text DEFAULT NULL)
RETURNS TABLE(schedule_id uuid, revision integer, occurrence_count integer, server_time timestamptz)
LANGUAGE sql
VOLATILE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  WITH saved AS (
    INSERT INTO public.shift_schedule_requests(actor_id, input, expected_revision, idempotency_key)
    VALUES (auth.uid(), _input, _expected_revision, _idempotency_key)
    RETURNING result_schedule_id, result_revision, result_occurrence_count
  )
  SELECT result_schedule_id, result_revision, result_occurrence_count, now() FROM saved;
$$;
REVOKE ALL ON FUNCTION public.save_shift_schedule(jsonb, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_shift_schedule(jsonb, integer, text) TO authenticated, service_role;