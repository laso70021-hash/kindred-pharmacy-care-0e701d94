-- Rejection receipts are audit records: do not create them outside the caller's scope.
DO $$
DECLARE definition text;
BEGIN
 SELECT replace(pg_get_functiondef('public.sync_offline_operation(uuid,uuid,uuid,text,jsonb,timestamptz)'::regprocedure),E'\r\n',E'\n') INTO definition;
 IF position('Reject receipt business access denied' IN definition)=0 THEN
  IF position(' BEGIN -- confirmed_rejection subtransaction' IN definition)=0 THEN RAISE EXCEPTION 'Unexpected offline rejection implementation'; END IF;
  definition:=replace(definition,' BEGIN -- confirmed_rejection subtransaction',
    E' IF _pharmacy IS NOT NULL AND NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION ''Reject receipt business access denied''; END IF;\n IF _branch IS NOT NULL AND NOT coalesce(can_access_branch(_pharmacy,_branch),false) THEN RAISE EXCEPTION ''Reject receipt branch access denied''; END IF;\n BEGIN -- confirmed_rejection subtransaction');
  EXECUTE definition;
 END IF;
END $$;
