-- Preserve the existing current-subscription write boundary for owner corrections.
DO $migration$
DECLARE definition text;
BEGIN
 definition:=pg_get_functiondef('public.administratively_close_shift(uuid,timestamptz,text)'::regprocedure);
 IF strpos(definition,'Business owner review required')=0 THEN RAISE EXCEPTION 'Unexpected administrative closure version'; END IF;
 definition:=replace(definition,
  'IF coalesce(trim(_reason),'''')='''' THEN',
  'PERFORM require_business_permission(s.pharmacy_id,s.branch_id,''shifts.manage'',true); IF coalesce(trim(_reason),'''')='''' THEN');
 EXECUTE definition;
 definition:=pg_get_functiondef('public.shift_heartbeat(uuid)'::regprocedure);
 definition:=replace(definition,'UPDATE employee_shifts SET last_activity_at=now()',
  'IF NOT pharmacy_is_current(_pharmacy) THEN RETURN; END IF; UPDATE employee_shifts SET last_activity_at=now()');
 EXECUTE definition;
END $migration$;
