-- Additive, separate petty cash fund. Existing sales, expenses and till records
-- are untouched. Entries retain every edit and use caller-scoped finance checks.
CREATE TABLE afyadawa_private.business_petty_cash (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id),
 branch_id uuid NOT NULL REFERENCES public.branches(id), kind text NOT NULL CHECK(kind IN ('received','paid_out')),
 amount numeric(16,2) NOT NULL CHECK(amount>0), entry_date date NOT NULL, description text NOT NULL,
 reference text NOT NULL DEFAULT '', revision integer NOT NULL DEFAULT 1,
 recorded_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX business_petty_cash_scope ON afyadawa_private.business_petty_cash(pharmacy_id,branch_id,entry_date,id);
CREATE TABLE afyadawa_private.business_petty_cash_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, pharmacy_id uuid NOT NULL,
 entry_id uuid NOT NULL REFERENCES afyadawa_private.business_petty_cash(id), actor uuid NOT NULL,
 request_id uuid NOT NULL, request jsonb NOT NULL, previous jsonb, updated jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(pharmacy_id,actor,request_id)
);
ALTER TABLE afyadawa_private.business_petty_cash ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.business_petty_cash FORCE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.business_petty_cash_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.business_petty_cash_events FORCE ROW LEVEL SECURITY;
CREATE POLICY native_only ON afyadawa_private.business_petty_cash FOR ALL USING(current_setting('afyadawa.rpc_definer',true)='on') WITH CHECK(current_setting('afyadawa.rpc_definer',true)='on');
CREATE POLICY native_only ON afyadawa_private.business_petty_cash_events FOR ALL USING(current_setting('afyadawa.rpc_definer',true)='on') WITH CHECK(current_setting('afyadawa.rpc_definer',true)='on');
REVOKE ALL ON afyadawa_private.business_petty_cash,afyadawa_private.business_petty_cash_events FROM PUBLIC;

CREATE FUNCTION public.business_petty_cash(_pharmacy uuid,_branch uuid,_from date DEFAULT NULL,_to date DEFAULT NULL,_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); result jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';END IF;
 PERFORM require_business_permission(_pharmacy,_branch,'reports.finance',false);
 PERFORM require_business_permission(_pharmacy,_branch,'finance.reconcile',false);
 IF _branch IS NULL OR _offset<0 OR (_from IS NOT NULL AND _to IS NOT NULL AND _from>_to) THEN RAISE EXCEPTION 'Choose a branch and a valid date range';END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy) THEN RAISE EXCEPTION 'Branch unavailable' USING ERRCODE='42501';END IF;
 WITH scoped AS (SELECT * FROM afyadawa_private.business_petty_cash WHERE pharmacy_id=_pharmacy AND branch_id=_branch),
 selected AS (SELECT * FROM scoped WHERE (_from IS NULL OR entry_date>=_from) AND (_to IS NULL OR entry_date<=_to)),
 totals AS (SELECT coalesce((SELECT sum(CASE WHEN kind='received' THEN amount ELSE -amount END) FROM scoped WHERE entry_date<_from),0) opening,
  coalesce(sum(amount) FILTER(WHERE kind='received'),0) received,coalesce(sum(amount) FILTER(WHERE kind='paid_out'),0) paid_out,count(*) total FROM selected)
 SELECT to_jsonb(t)||jsonb_build_object('entries',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.entry_date DESC,r.created_at DESC,r.id) FROM (SELECT s.*,coalesce((SELECT jsonb_agg(jsonb_build_object('at',e.created_at,'previous',e.previous,'updated',e.updated) ORDER BY e.id) FROM afyadawa_private.business_petty_cash_events e WHERE e.entry_id=s.id),'[]') history FROM selected s ORDER BY entry_date DESC,created_at DESC,id LIMIT 50 OFFSET _offset)r),'[]')) INTO result FROM totals t;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.save_business_petty_cash(_pharmacy uuid,_branch uuid,_id uuid,_revision integer,_payload jsonb,_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); before_row afyadawa_private.business_petty_cash; after_row afyadawa_private.business_petty_cash; retry afyadawa_private.business_petty_cash_events; request jsonb; amount_value numeric;date_value date;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';END IF;
 PERFORM require_business_permission(_pharmacy,_branch,'reports.finance',false);
 PERFORM require_business_permission(_pharmacy,_branch,'finance.reconcile',true);
 IF _branch IS NULL OR _request IS NULL OR jsonb_typeof(_payload)<>'object' OR coalesce(_payload->>'kind','') NOT IN ('received','paid_out') OR length(trim(coalesce(_payload->>'description',''))) NOT BETWEEN 1 AND 2000 OR length(coalesce(_payload->>'reference',''))>200 THEN RAISE EXCEPTION 'Cash direction, amount, date and description are required';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(_payload) k WHERE k NOT IN ('kind','amount','entry_date','description','reference')) THEN RAISE EXCEPTION 'Unexpected cash entry field';END IF;
 amount_value:=(_payload->>'amount')::numeric; date_value:=(_payload->>'entry_date')::date;
 IF amount_value IS NULL OR amount_value<=0 OR amount_value>=1e12 OR amount_value<>round(amount_value,2) OR date_value IS NULL OR date_value>'9999-12-31'::date THEN RAISE EXCEPTION 'Enter a valid cash amount and date';END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy) THEN RAISE EXCEPTION 'Branch unavailable' USING ERRCODE='42501';END IF;
 request:=jsonb_build_object('branch',_branch,'id',_id,'revision',_revision,'payload',_payload);
 PERFORM pg_advisory_xact_lock(hashtextextended(_pharmacy::text||auth.uid()::text||_request::text,0));
 SELECT * INTO retry FROM afyadawa_private.business_petty_cash_events WHERE pharmacy_id=_pharmacy AND actor=auth.uid() AND request_id=_request;
 IF retry.id IS NOT NULL THEN
  IF retry.request<>request THEN RAISE EXCEPTION 'Request already used with different details';END IF;
  PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN retry.entry_id;
 END IF;
 IF _id IS NOT NULL THEN
  SELECT * INTO before_row FROM afyadawa_private.business_petty_cash WHERE id=_id AND pharmacy_id=_pharmacy AND branch_id=_branch FOR UPDATE;
  IF before_row.id IS NULL THEN RAISE EXCEPTION 'Cash entry unavailable' USING ERRCODE='42501';END IF;
  IF _revision IS DISTINCT FROM before_row.revision THEN RAISE EXCEPTION 'Cash entry changed. Refresh before editing';END IF;
  UPDATE afyadawa_private.business_petty_cash SET kind=_payload->>'kind',amount=amount_value,entry_date=date_value,description=trim(_payload->>'description'),reference=coalesce(_payload->>'reference',''),revision=revision+1,updated_at=now() WHERE id=_id RETURNING * INTO after_row;
 ELSE
  INSERT INTO afyadawa_private.business_petty_cash(pharmacy_id,branch_id,kind,amount,entry_date,description,reference,recorded_by) VALUES(_pharmacy,_branch,_payload->>'kind',amount_value,date_value,trim(_payload->>'description'),coalesce(_payload->>'reference',''),auth.uid()) RETURNING * INTO after_row;
 END IF;
 INSERT INTO afyadawa_private.business_petty_cash_events(pharmacy_id,entry_id,actor,request_id,request,previous,updated) VALUES(_pharmacy,after_row.id,auth.uid(),_request,request,CASE WHEN before_row.id IS NOT NULL THEN to_jsonb(before_row) END,to_jsonb(after_row));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN after_row.id;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.business_petty_cash(uuid,uuid,date,date,integer),public.save_business_petty_cash(uuid,uuid,uuid,integer,jsonb,uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid IN ('public.business_petty_cash(uuid,uuid,date,date,integer)'::regprocedure,'public.save_business_petty_cash(uuid,uuid,uuid,integer,jsonb,uuid)'::regprocedure))) WHERE singleton;
