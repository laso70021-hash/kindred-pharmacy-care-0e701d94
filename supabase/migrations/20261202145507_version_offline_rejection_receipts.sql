-- Preserve the deployed client's exception contract while the new UI is tested locally.
DO $$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.sync_offline_operation(uuid,uuid,uuid,text,jsonb,timestamptz)'::regprocedure) INTO definition;
 IF position('confirmed_rejection' IN definition)=0 OR position('Reject receipt business access denied' IN definition)=0 THEN RAISE EXCEPTION 'Expected scoped rejection receipt implementation'; END IF;
 definition:=replace(definition,'FUNCTION public.sync_offline_operation(','FUNCTION public.sync_offline_operation_v2(');
 EXECUTE definition;
END $$;
REVOKE ALL ON FUNCTION public.sync_offline_operation_v2(uuid,uuid,uuid,text,jsonb,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sync_offline_operation_v2(uuid,uuid,uuid,text,jsonb,timestamptz) TO authenticated;

CREATE OR REPLACE FUNCTION public.sync_offline_operation(_id uuid,_pharmacy uuid,_branch uuid,_kind text,_payload jsonb,_captured_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE receipt jsonb;
BEGIN
 receipt:=public.sync_offline_operation_v2(_id,_pharmacy,_branch,_kind,_payload,_captured_at);
 IF receipt->>'status'='rejected' THEN
  RAISE EXCEPTION USING ERRCODE=coalesce(receipt->>'code','P0001'),MESSAGE=coalesce(receipt->>'message','Transaction rejected');
 END IF;
 RETURN receipt;
END $$;
REVOKE ALL ON FUNCTION public.sync_offline_operation(uuid,uuid,uuid,text,jsonb,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sync_offline_operation(uuid,uuid,uuid,text,jsonb,timestamptz) TO authenticated;
NOTIFY pgrst,'reload schema';
