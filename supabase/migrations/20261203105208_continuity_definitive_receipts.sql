CREATE TABLE afyadawa_private.continuity_source_rejections(
 id uuid PRIMARY KEY,user_id uuid NOT NULL,request_hash text NOT NULL,result jsonb NOT NULL
);
ALTER TABLE afyadawa_private.continuity_source_rejections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_private.continuity_source_rejections FROM PUBLIC,anon,authenticated;

DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('public.sync_offline_operation_v2(uuid,uuid,uuid,text,jsonb,timestamptz)'::regprocedure) INTO definition;
 definition:=replace(definition,'PERFORM pg_advisory_xact_lock(hashtextextended(_id::text,0));', $patch$
 PERFORM pg_advisory_xact_lock(hashtextextended(_id::text,0));
 IF EXISTS(SELECT 1 FROM afyadawa_private.continuity_source_rejections WHERE id=_id) THEN
  IF NOT EXISTS(SELECT 1 FROM afyadawa_private.continuity_source_rejections WHERE id=_id AND user_id=auth.uid() AND request_hash=fingerprint) THEN RAISE EXCEPTION 'Offline operation identity mismatch' USING ERRCODE='42501'; END IF;
  RETURN (SELECT result FROM afyadawa_private.continuity_source_rejections WHERE id=_id);
 END IF;
 $patch$);
 EXECUTE definition;
END $$;

CREATE OR REPLACE FUNCTION public.continuity_source_sale(_user uuid,_id uuid,_pharmacy uuid,_branch uuid,_payload jsonb,_captured_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE claims text:=current_setting('request.jwt.claims',true); old_gateway text:=coalesce(current_setting('afyadawa.continuity_gateway',true),'');
 receipt jsonb; fingerprint text; previous public.offline_operations; rejected afyadawa_private.continuity_source_rejections;
BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(_pharmacy,_branch,'sale',_payload,_captured_at)::text,'UTF8')),'hex');
 PERFORM pg_advisory_xact_lock(hashtextextended(_id::text,0));
 -- Resolve an already accepted request before account/permission changes. The
 -- internal worker must still recover its receipt after the cashier is revoked.
 SELECT * INTO previous FROM public.offline_operations WHERE id=_id;
 IF FOUND THEN
  IF previous.user_id<>_user OR previous.request_hash<>fingerprint THEN RAISE EXCEPTION 'Sale identity mismatch' USING ERRCODE='42501'; END IF;
  receipt:=previous.result;
 ELSE
  SELECT * INTO rejected FROM afyadawa_private.continuity_source_rejections WHERE id=_id;
  IF FOUND THEN
   IF rejected.user_id<>_user OR rejected.request_hash<>fingerprint THEN RAISE EXCEPTION 'Sale identity mismatch' USING ERRCODE='42501'; END IF;
   RETURN rejected.result;
  END IF;
  BEGIN
   IF EXISTS(SELECT 1 FROM public.account_onboarding WHERE user_id=_user AND password_required) OR
    NOT EXISTS(SELECT 1 FROM auth.users WHERE id=_user AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL
    AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<now())) THEN
    RAISE EXCEPTION 'Account unavailable' USING ERRCODE='42501';
   END IF;
   PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',_user,'role','authenticated')::text,true);
   PERFORM set_config('afyadawa.continuity_gateway','yes',true);
   receipt:=public.sync_offline_operation_v2(_id,_pharmacy,_branch,'sale',_payload,_captured_at);
  EXCEPTION WHEN insufficient_privilege OR raise_exception OR SQLSTATE 'PST01' OR SQLSTATE 'PST02'
   OR check_violation OR invalid_text_representation OR numeric_value_out_of_range THEN
   -- Every business write in the subtransaction is rolled back before this
   -- terminal receipt is stored, preventing later retries from charging it.
   receipt:=jsonb_build_object('status','rejected','code',SQLSTATE,'message',SQLERRM,'synced_at',clock_timestamp());
   INSERT INTO afyadawa_private.continuity_source_rejections VALUES(_id,_user,fingerprint,receipt);
  END;
  PERFORM set_config('request.jwt.claims',coalesce(claims,''),true);
  PERFORM set_config('afyadawa.continuity_gateway',old_gateway,true);
 END IF;
 IF receipt->>'status' IS DISTINCT FROM 'rejected' THEN
  SELECT receipt||jsonb_build_object('backend','supabase','invoice',s.invoice_number,'total',s.total::text)
  INTO receipt FROM public.sales s WHERE s.id=(receipt->>'id')::uuid;
 END IF;
 RETURN receipt;
END $$;
REVOKE ALL ON FUNCTION public.continuity_source_sale(uuid,uuid,uuid,uuid,jsonb,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.continuity_source_sale(uuid,uuid,uuid,uuid,jsonb,timestamptz) TO service_role;
NOTIFY pgrst,'reload schema';
