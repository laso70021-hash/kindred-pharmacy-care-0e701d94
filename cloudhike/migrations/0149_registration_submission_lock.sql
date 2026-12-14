-- Serialize registration writes by owner. The existing create_registration
-- function rejects a second non-rejected application, but without this lock
-- two concurrent requests could both observe no registration and insert one.
CREATE OR REPLACE FUNCTION public.create_registration(_user_id uuid,_payload jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
DECLARE
  prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
  answer uuid;
  kind text:=coalesce(_payload->>'business_type','pharmacy');
  category text:=coalesce(_payload->>'business_category','Medicine');
BEGIN
  PERFORM set_config('afyadawa.rpc_definer','on',true);
  IF auth.uid() IS DISTINCT FROM _user_id AND NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Register your own account' USING ERRCODE='42501';
  END IF;
  IF kind NOT IN('pharmacy','supplier','other') OR category NOT IN('Cosmetics','Medicine','Other') THEN
    RAISE EXCEPTION 'Choose a valid business type and category';
  END IF;

  -- Hold the lock until the surrounding transaction commits or rolls back.
  -- Every signup and authenticated submission for this owner uses this RPC.
  PERFORM pg_advisory_xact_lock(hashtextextended('afyadawa:create_registration:'||_user_id::text,0));

  answer:=afyadawa_auth_impl.source_55fd9eba02611574290d(
    _user_id,
    jsonb_set(_payload,'{business_type}',to_jsonb(CASE WHEN kind='supplier' THEN 'supplier'::text ELSE 'pharmacy'::text END))
  );
  UPDATE pharmacies SET settings=coalesce(settings,'{}')||jsonb_build_object('account_type',kind,'business_category',category) WHERE id=answer;
  PERFORM set_config('afyadawa.rpc_definer',prior,true);
  RETURN answer;
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('afyadawa.rpc_definer',prior,true);
  RAISE;
END $$;
