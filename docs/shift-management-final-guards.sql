-- Retrying the exact same verified administrative closure does not duplicate its audit/email.
DO $migration$
DECLARE definition text;
BEGIN
 definition:=pg_get_functiondef('public.administratively_close_shift(uuid,timestamptz,text)'::regprocedure);
 IF strpos(definition,'This shift is already closed. Use the existing review workflow.')=0 THEN RAISE EXCEPTION 'Unexpected administrative closure version'; END IF;
 definition:=replace(definition,
  'IF s.ended_at IS NOT NULL THEN RAISE EXCEPTION ''This shift is already closed. Use the existing review workflow.''; END IF;',
  'IF s.ended_at IS NOT NULL THEN IF s.ended_at=_end AND s.reviewed_by=auth.uid() AND s.review_note=_reason THEN RETURN; END IF; RAISE EXCEPTION ''This shift is already closed. Use the existing review workflow.''; END IF;');
 EXECUTE definition;
END $migration$;
