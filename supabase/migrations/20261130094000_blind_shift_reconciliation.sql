-- Explicit user authorization on 30 Nov 2026 overrides Lovable-only database rule for blind closing.
CREATE SCHEMA IF NOT EXISTS afyadawa_private;
REVOKE ALL ON SCHEMA afyadawa_private FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION afyadawa_private.permission_base(_pharmacy uuid, _branch uuid, _permission text, _write boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT auth.uid() IS NOT NULL
 AND _permission=ANY(public.business_permission_codes())
 AND NOT ((_permission LIKE 'sales.%' OR _permission LIKE 'prescriptions.%') AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier'))
 AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy)
 AND (_branch IS NULL OR EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy))
 AND (NOT _write OR public.is_platform_admin() OR public.pharmacy_is_current(_pharmacy))
 AND (public.is_platform_admin() OR public.is_pharmacy_owner(_pharmacy) OR EXISTS(
  SELECT 1 FROM pharmacy_memberships m JOIN pharmacy_access_roles r ON r.id=m.access_role_id AND r.pharmacy_id=m.pharmacy_id
  WHERE m.pharmacy_id=_pharmacy AND m.user_id=auth.uid() AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
  AND CASE WHEN _branch IS NULL THEN m.organization_access AND coalesce(cardinality(m.branch_ids),0)=0 AND m.branch_id IS NULL
    WHEN coalesce(cardinality(m.branch_ids),0)>0 THEN _branch=ANY(m.branch_ids)
    WHEN m.branch_id IS NOT NULL THEN _branch=m.branch_id ELSE true END
  AND CASE WHEN _branch IS NOT NULL AND m.branch_permissions ? _branch::text
    THEN (m.branch_permissions->(_branch::text)) ? _permission
    ELSE _permission=ANY(r.permissions) END
 ));
$function$;

CREATE OR REPLACE FUNCTION afyadawa_private.recorded_shift_summary(_shift uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s public.employee_shifts; r jsonb; uid uuid := auth.uid();
BEGIN
 SELECT * INTO s FROM public.employee_shifts WHERE id=_shift;
 IF s.id IS NULL THEN RAISE EXCEPTION 'Shift not found'; END IF;
  WITH sl AS (SELECT * FROM public.sales WHERE shift_id = s.id),
  pm AS (SELECT lower(p.payment_method) m, sum(p.amount) a FROM public.sale_payments p JOIN sl ON sl.id = p.sale_id GROUP BY 1),
  cm AS (SELECT kind, sum(amount) a FROM public.shift_cash_movements WHERE shift_id = s.id GROUP BY 1)
  SELECT jsonb_build_object(
    'sales_count', (SELECT count(*) FROM sl),
    'gross', COALESCE((SELECT sum(subtotal) FROM sl), 0),
    'discounts', COALESCE((SELECT sum(COALESCE(discount,0)) FROM sl), 0),
    'net', COALESCE((SELECT sum(total) FROM sl), 0),
    'cash', COALESCE((SELECT sum(a) FROM pm WHERE m = 'cash'), 0),
    'mobile', COALESCE((SELECT sum(a) FROM pm WHERE m IN ('mobile','mobile_money','mpesa','m-pesa','tigopesa','airtel')), 0),
    'card', COALESCE((SELECT sum(a) FROM pm WHERE m = 'card'), 0),
    'bank', COALESCE((SELECT sum(a) FROM pm WHERE m IN ('bank','bank_transfer')), 0),
    'other', COALESCE((SELECT sum(a) FROM pm WHERE m NOT IN ('cash','mobile','mobile_money','mpesa','m-pesa','tigopesa','airtel','card','bank','bank_transfer')), 0),
    'refunds', COALESCE((SELECT a FROM cm WHERE kind = 'refund'), 0),
    'paid_outs', COALESCE((SELECT a FROM cm WHERE kind = 'paid_out'), 0),
    'drops', COALESCE((SELECT a FROM cm WHERE kind = 'drop'), 0),
    'opening_cash', s.opening_cash
  ) INTO r;
  r := r || jsonb_build_object('expected_cash',
     (r->>'opening_cash')::numeric + (r->>'cash')::numeric - (r->>'refunds')::numeric - (r->>'paid_outs')::numeric - (r->>'drops')::numeric);
  RETURN r;
END $function$;

CREATE OR REPLACE FUNCTION afyadawa_private.attendance_snapshot_base(_pharmacy uuid, _branch uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid:=auth.uid(); r jsonb; mine jsonb; rules jsonb;
BEGIN
 IF uid IS NULL OR NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION 'Business access denied'; END IF;
 IF _branch IS NOT NULL AND (NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy) OR NOT can_access_branch(_pharmacy,_branch)) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
 rules:=shift_rules(_pharmacy);
 SELECT jsonb_build_object('id',s.id,'pharmacy_id',s.pharmacy_id,'branch_id',s.branch_id,'user_id',s.user_id,'status',s.status,'started_at',s.started_at,'ended_at',s.ended_at,'scheduled_minutes',s.scheduled_minutes,'extended_minutes',s.extended_minutes,'break_seconds',s.break_seconds,'break_started_at',s.break_started_at,'handover_to',s.handover_to,'handover_from_shift',s.handover_from_shift,'accepted_at',s.accepted_at,'note',null) INTO mine FROM employee_shifts s WHERE s.user_id=uid AND s.pharmacy_id=_pharmacy AND s.ended_at IS NULL
 ;
 WITH visible AS (
  SELECT s.* FROM employee_shifts s WHERE s.pharmacy_id=_pharmacy AND (_branch IS NULL OR s.branch_id=_branch)
  AND (has_business_permission(_pharmacy,s.branch_id,'shifts.view') OR (s.user_id=uid AND s.branch_id IS NULL))
  AND (s.user_id=uid OR s.handover_to=uid OR is_pharmacy_owner(_pharmacy) OR is_platform_admin() OR has_business_permission(_pharmacy,s.branch_id,'shifts.manage'))
  ORDER BY (s.ended_at IS NULL) DESC,s.started_at DESC LIMIT 500
 ) SELECT coalesce(jsonb_agg(to_jsonb(s)||jsonb_build_object(
   'employee_name',pr.full_name,'avatar_url',pr.avatar_url,'employee_role',coalesce(m.job_title,m.role::text,CASE WHEN p.owner_id=s.user_id THEN 'Business owner' END),
   'branch_name',b.name,'handover_name',hp.full_name,
   'first_transaction',a.first_at,'last_transaction',a.last_at,'sales_count',coalesce(a.n,0),'net_sales',coalesce(a.net,0),
   'daily_sales',coalesce(a.daily,'[]'::jsonb),
   'last_activity_at',greatest(s.last_activity_at,a.last_at,e.last_at),
   'requires_review',nullif(trim(pr.full_name),'') IS NULL OR coalesce(s.review_status,'none') IN ('pending','flagged','explanation_requested') OR
     (coalesce(s.review_status,'none')<>'approved' AND (coalesce(s.ended_at,now())-s.started_at>make_interval(hours=>(rules->>'forgotten_hours')::int)
       OR extract(epoch from(coalesce(s.ended_at,now())-s.started_at))-s.break_seconds-
        CASE WHEN s.break_started_at IS NULL THEN 0 ELSE extract(epoch from(coalesce(s.ended_at,now())-s.break_started_at)) END >=
        (s.scheduled_minutes+s.extended_minutes+(rules->>'manager_review_minutes')::int)*60)),
   'events',(SELECT coalesce(jsonb_agg(jsonb_build_object('action',x.action,'at',x.created_at,'note',x.note,'details',x.details) ORDER BY x.created_at),'[]'::jsonb) FROM shift_events x WHERE x.shift_id=s.id)
  ) ORDER BY (s.ended_at IS NULL) DESC,s.started_at DESC),'[]'::jsonb) INTO r
 FROM visible s JOIN pharmacies p ON p.id=s.pharmacy_id LEFT JOIN profiles pr ON pr.id=s.user_id
 LEFT JOIN profiles hp ON hp.id=s.handover_to LEFT JOIN branches b ON b.id=s.branch_id
 LEFT JOIN pharmacy_memberships m ON m.pharmacy_id=s.pharmacy_id AND m.user_id=s.user_id
 LEFT JOIN LATERAL (SELECT min(z.first_at) first_at,max(z.last_at) last_at,sum(z.n) n,sum(z.net) net,
  jsonb_agg(jsonb_build_object('day',z.sale_day,'transactions',z.n,'net',z.net) ORDER BY z.sale_day) daily FROM
   (SELECT (created_at AT TIME ZONE (rules->>'timezone'))::date AS sale_day,min(created_at) first_at,max(created_at) last_at,count(*) n,sum(total) net
    FROM sales WHERE shift_id=s.id AND pharmacy_id=_pharmacy GROUP BY 1) z) a ON true
 LEFT JOIN LATERAL (SELECT max(created_at) last_at FROM shift_events WHERE shift_id=s.id AND action NOT IN ('reminder','activity')) e ON true;
 RETURN jsonb_build_object('server_time',clock_timestamp(),'mine',mine,'shifts',r,'rules',rules,
 'scope_warning',CASE WHEN mine->>'branch_id' IS NOT NULL AND NOT can_access_branch(_pharmacy,(mine->>'branch_id')::uuid) THEN 'Your active shift belongs to a branch outside your current assignment. Ask the owner to review it.' END,'owner',is_pharmacy_owner(_pharmacy),'can_manage',is_pharmacy_owner(_pharmacy) OR has_business_permission(_pharmacy,_branch,'shifts.manage'),
 'branches',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'is_active',b.is_active)),'[]'::jsonb) FROM branches b WHERE pharmacy_id=_pharmacy AND (_branch IS NULL OR b.id=_branch) AND can_access_branch(_pharmacy,b.id)),
 'email_history',(SELECT '[]'::jsonb));
END $function$;



CREATE OR REPLACE FUNCTION public.can_reconcile_shift(_pharmacy uuid, _branch uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy)
 AND (_branch IS NULL OR EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy))
 AND (is_platform_admin() OR is_pharmacy_owner(_pharmacy) OR (
 EXISTS(SELECT 1 FROM pharmacy_memberships m WHERE m.pharmacy_id=_pharmacy AND m.user_id=auth.uid() AND m.role='manager' AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive')
 AND afyadawa_private.permission_base(_pharmacy,_branch,'shifts.manage',false)
 AND afyadawa_private.permission_base(_pharmacy,_branch,'reports.finance',false)));
$$;
REVOKE ALL ON FUNCTION public.can_reconcile_shift(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_reconcile_shift(uuid,uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.has_business_permission(_pharmacy uuid,_branch uuid,_permission text,_write boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT afyadawa_private.permission_base(_pharmacy,_branch,_permission,_write)
 AND (NOT (_permission=ANY(ARRAY['sales.history','reports.finance','reports.view']) AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='pharmacy'))
 OR public.can_reconcile_shift(_pharmacy,_branch));
$$;

CREATE TABLE public.shift_declarations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), shift_id uuid NOT NULL UNIQUE REFERENCES public.employee_shifts(id),
 pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id), branch_id uuid REFERENCES public.branches(id), user_id uuid NOT NULL REFERENCES auth.users(id),
 cash numeric(18,2) NOT NULL CHECK(cash>=0 AND cash::text NOT IN ('NaN','Infinity','-Infinity')),
 mobile numeric(18,2) NOT NULL CHECK(mobile>=0 AND mobile::text NOT IN ('NaN','Infinity','-Infinity')),
 card numeric(18,2) NOT NULL CHECK(card>=0 AND card::text NOT IN ('NaN','Infinity','-Infinity')),
 bank numeric(18,2) NOT NULL CHECK(bank>=0 AND bank::text NOT IN ('NaN','Infinity','-Infinity')),
 notes text NOT NULL DEFAULT '', submitted_at timestamptz NOT NULL DEFAULT clock_timestamp(), request_id uuid NOT NULL UNIQUE, request jsonb NOT NULL
);
ALTER TABLE public.shift_declarations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shift_declarations FROM anon,authenticated;
GRANT SELECT ON public.shift_declarations TO authenticated;
CREATE POLICY declaration_management_read ON public.shift_declarations FOR SELECT TO authenticated USING(can_reconcile_shift(pharmacy_id,branch_id));

CREATE TABLE public.shift_reconciliations (
 shift_id uuid PRIMARY KEY REFERENCES public.shift_declarations(shift_id), pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id), branch_id uuid REFERENCES public.branches(id),
 recorded jsonb NOT NULL, exceptions jsonb NOT NULL DEFAULT '[]', status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','flagged')),
 revision integer NOT NULL DEFAULT 1, reviewed_by uuid REFERENCES auth.users(id), reviewed_at timestamptz, review_note text, closed_at timestamptz NOT NULL
);
ALTER TABLE public.shift_reconciliations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shift_reconciliations FROM anon,authenticated;
GRANT SELECT ON public.shift_reconciliations TO authenticated;
CREATE POLICY reconciliation_management_read ON public.shift_reconciliations FOR SELECT TO authenticated USING(can_reconcile_shift(pharmacy_id,branch_id));
CREATE TABLE public.shift_reconciliation_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), shift_id uuid NOT NULL REFERENCES public.employee_shifts(id), pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id), branch_id uuid REFERENCES public.branches(id),
 actor_id uuid NOT NULL REFERENCES auth.users(id), action text NOT NULL, at timestamptz NOT NULL DEFAULT clock_timestamp(), details jsonb NOT NULL
);
ALTER TABLE public.shift_reconciliation_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shift_reconciliation_audit FROM anon,authenticated;
GRANT SELECT ON public.shift_reconciliation_audit TO authenticated;
CREATE POLICY reconciliation_audit_management_read ON public.shift_reconciliation_audit FOR SELECT TO authenticated USING(can_reconcile_shift(pharmacy_id,branch_id));
CREATE INDEX reconciliation_audit_shift_idx ON public.shift_reconciliation_audit(shift_id,at);
CREATE OR REPLACE FUNCTION afyadawa_private.immutable_reconciliation_record() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN RAISE EXCEPTION 'Submitted declarations and audit records are immutable'; END $$;
CREATE TRIGGER immutable_shift_declaration BEFORE UPDATE OR DELETE ON public.shift_declarations FOR EACH ROW EXECUTE FUNCTION afyadawa_private.immutable_reconciliation_record();
CREATE TRIGGER immutable_reconciliation_audit BEFORE UPDATE OR DELETE ON public.shift_reconciliation_audit FOR EACH ROW EXECUTE FUNCTION afyadawa_private.immutable_reconciliation_record();

-- Restrictive policies combine with ALL existing permissive policies, closing legacy own-row access.
CREATE POLICY blind_shift_finance_read ON public.employee_shifts AS RESTRICTIVE FOR SELECT TO authenticated USING(can_reconcile_shift(pharmacy_id,branch_id));
CREATE POLICY blind_sales_finance_read ON public.sales AS RESTRICTIVE FOR SELECT TO authenticated USING(can_reconcile_shift(pharmacy_id,branch_id));
CREATE POLICY blind_shift_events_read ON public.shift_events AS RESTRICTIVE FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM employee_shifts s WHERE s.id=shift_id AND can_reconcile_shift(s.pharmacy_id,s.branch_id)));
CREATE POLICY blind_cash_movements_read ON public.shift_cash_movements AS RESTRICTIVE FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM employee_shifts s WHERE s.id=shift_id AND can_reconcile_shift(s.pharmacy_id,s.branch_id)));

CREATE OR REPLACE FUNCTION public.shift_summary(_shift uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts;
BEGIN SELECT * INTO s FROM employee_shifts WHERE id=_shift;
 IF NOT coalesce(can_reconcile_shift(s.pharmacy_id,s.branch_id),false) THEN RAISE EXCEPTION 'Management reconciliation access required'; END IF;
 RETURN afyadawa_private.recorded_shift_summary(_shift); END $$;
CREATE OR REPLACE FUNCTION public.shift_close_summary(_shift uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN RETURN shift_summary(_shift); END $$;

CREATE OR REPLACE FUNCTION public.shift_snapshot(_pharmacy uuid,_branch uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb; cleaned jsonb; row jsonb;
BEGIN
 result:=afyadawa_private.attendance_snapshot_base(_pharmacy,_branch);
 SELECT coalesce(jsonb_agg(CASE WHEN can_reconcile_shift(_pharmacy,(s->>'branch_id')::uuid) THEN s ELSE
 jsonb_build_object('id',s->'id','pharmacy_id',s->'pharmacy_id','branch_id',s->'branch_id','user_id',s->'user_id',
 'status',s->'status','started_at',s->'started_at','ended_at',s->'ended_at','scheduled_minutes',s->'scheduled_minutes','extended_minutes',s->'extended_minutes',
 'break_seconds',s->'break_seconds','break_started_at',s->'break_started_at','handover_to',s->'handover_to','handover_from_shift',s->'handover_from_shift','accepted_at',s->'accepted_at',
 'shift_number',s->'shift_number','drawer_label',s->'drawer_label','employee_name',s->'employee_name','employee_role',s->'employee_role','branch_name',s->'branch_name','handover_name',s->'handover_name',
 'last_activity_at',s->'last_activity_at','requires_review',false,'daily_sales','[]'::jsonb,'events','[]'::jsonb) END),'[]'::jsonb)
 INTO cleaned FROM jsonb_array_elements(result->'shifts') s;
 RETURN result||jsonb_build_object('shifts',cleaned,'can_reconcile',can_reconcile_shift(_pharmacy,_branch));
END $$;

CREATE OR REPLACE FUNCTION public.blind_shift_context(_pharmacy uuid,_branch uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb; pending jsonb;
BEGIN
 result:=shift_snapshot(_pharmacy,_branch);
 SELECT jsonb_build_object('id',s.id,'pharmacy_id',s.pharmacy_id,'branch_id',s.branch_id,'handover_to',s.handover_to,'status',s.status,'accepted_at',s.accepted_at,'ended_at',s.ended_at)
 INTO pending FROM employee_shifts s WHERE s.pharmacy_id=_pharmacy AND s.handover_to=auth.uid() AND s.status='transferred' AND s.accepted_at IS NULL AND can_access_branch(_pharmacy,s.branch_id) ORDER BY s.ended_at DESC LIMIT 1;
 RETURN result||jsonb_build_object('pending_handover',pending);
END $$;

CREATE OR REPLACE FUNCTION public.submit_blind_shift_close(_shift uuid,_cash numeric,_mobile numeric,_card numeric,_bank numeric,_notes text,_request uuid,_to uuid DEFAULT NULL,_handover_cash numeric DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts; d shift_declarations; fingerprint jsonb; v numeric; t timestamptz; totals jsonb; exceptions jsonb:='[]';
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 SELECT * INTO s FROM employee_shifts WHERE id=_shift AND user_id=auth.uid() FOR UPDATE;
 IF s.id IS NULL OR NOT user_belongs_to_pharmacy(s.pharmacy_id) OR (s.branch_id IS NOT NULL AND NOT can_access_branch(s.pharmacy_id,s.branch_id)) THEN RAISE EXCEPTION 'Own assigned shift required'; END IF;
 PERFORM require_business_permission(s.pharmacy_id,s.branch_id,'shifts.view',true);
 IF _request IS NULL OR _notes IS NULL OR length(_notes)>5000 THEN RAISE EXCEPTION 'Submission identity and valid notes required'; END IF;
 FOREACH v IN ARRAY ARRAY[_cash,_mobile,_card,_bank] LOOP
 IF v IS NULL OR v::text IN ('NaN','Infinity','-Infinity') OR v<0 OR v>9999999999999999.99 OR v<>round(v,2) THEN RAISE EXCEPTION 'Enter nonnegative amounts with at most two decimal places for every payment method'; END IF;
 END LOOP;
 fingerprint:=jsonb_build_array(_cash,_mobile,_card,_bank,_notes,_to,_handover_cash);
 SELECT * INTO d FROM shift_declarations WHERE shift_id=s.id;
 IF d.id IS NOT NULL THEN
 IF d.request_id IS DISTINCT FROM _request OR d.request IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'This shift already has a locked declaration'; END IF;
 RETURN jsonb_build_object('id',d.id,'shift_id',s.id,'submitted_at',d.submitted_at,'status','closed'); END IF;
 IF s.ended_at IS NOT NULL THEN RAISE EXCEPTION 'This shift is already closed'; END IF;
 IF _to IS NOT NULL THEN
 IF _to=auth.uid() OR NOT EXISTS(SELECT 1 FROM pharmacy_memberships m WHERE m.pharmacy_id=s.pharmacy_id AND m.user_id=_to AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
 AND CASE WHEN cardinality(m.branch_ids)>0 THEN s.branch_id=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN m.branch_id=s.branch_id ELSE true END) AND NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=s.pharmacy_id AND owner_id=_to) THEN RAISE EXCEPTION 'Choose an assigned incoming employee'; END IF;
 IF _handover_cash IS NULL OR _handover_cash::text IN ('NaN','Infinity','-Infinity') OR _handover_cash<0 OR _handover_cash>_cash OR _handover_cash<>round(_handover_cash,2) THEN RAISE EXCEPTION 'Enter the physical cash handed over, no greater than cash counted'; END IF;
 END IF;
 totals:=afyadawa_private.recorded_shift_summary(s.id);
 IF (totals->>'other')::numeric<>0 THEN exceptions:=exceptions||jsonb_build_array('Unclassified payment method requires review'); END IF;
 IF EXISTS(SELECT 1 FROM sales WHERE pharmacy_id=s.pharmacy_id AND cashier_id=s.user_id AND branch_id IS NOT DISTINCT FROM s.branch_id AND created_at>=s.started_at AND shift_id IS DISTINCT FROM s.id) THEN exceptions:=exceptions||jsonb_build_array('Unlinked sales require review'); END IF;
 t:=clock_timestamp();
 INSERT INTO shift_declarations(shift_id,pharmacy_id,branch_id,user_id,cash,mobile,card,bank,notes,submitted_at,request_id,request)
 VALUES(s.id,s.pharmacy_id,s.branch_id,auth.uid(),_cash,_mobile,_card,_bank,_notes,t,_request,fingerprint) RETURNING * INTO d;
 INSERT INTO shift_reconciliations(shift_id,pharmacy_id,branch_id,recorded,exceptions,closed_at) VALUES(s.id,s.pharmacy_id,s.branch_id,totals,exceptions,t);
 UPDATE employee_shifts SET status=CASE WHEN _to IS NULL THEN 'ended' ELSE 'transferred' END,ended_at=t,
 break_seconds=break_seconds+CASE WHEN break_started_at IS NULL THEN 0 ELSE greatest(0,extract(epoch FROM t-break_started_at))::int END,break_started_at=NULL,
 expected_cash=(totals->>'expected_cash')::numeric,counted_cash=_cash,cash_difference=_cash-(totals->>'expected_cash')::numeric,
 close_note=_notes,sales_summary=totals,handover_to=_to,handover_cash=coalesce(_handover_cash,0),handover_notes=jsonb_build_object('note',_notes),review_status='pending',updated_at=t WHERE id=s.id;
 INSERT INTO shift_reconciliation_audit(shift_id,pharmacy_id,branch_id,actor_id,action,details) VALUES(s.id,s.pharmacy_id,s.branch_id,auth.uid(),'declared',jsonb_build_object('declaration_id',d.id));
 INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,note) VALUES(s.id,s.pharmacy_id,auth.uid(),CASE WHEN _to IS NULL THEN 'end' ELSE 'transfer' END,'Blind declaration submitted');
 PERFORM notify_user(p.owner_id,s.pharmacy_id,'info','Shift declaration ready for review','A locked declaration is awaiting management review.','/pharmacy?id='||s.pharmacy_id::text||'#shifts/'||s.id::text) FROM pharmacies p WHERE p.id=s.pharmacy_id;
 IF _to IS NOT NULL THEN PERFORM notify_user(_to,s.pharmacy_id,'info','Pending shift handover','Count the physical cash received to accept your handover.',NULL); END IF;
 RETURN jsonb_build_object('id',d.id,'shift_id',s.id,'submitted_at',d.submitted_at,'status','closed');
END $$;

CREATE OR REPLACE FUNCTION public.get_shift_reconciliation(_shift uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts; d shift_declarations; r shift_reconciliations; rows jsonb;
BEGIN SELECT * INTO s FROM employee_shifts WHERE id=_shift;
 IF NOT coalesce(can_reconcile_shift(s.pharmacy_id,s.branch_id),false) THEN RAISE EXCEPTION 'Management reconciliation access required'; END IF;
 SELECT * INTO d FROM shift_declarations WHERE shift_id=_shift; IF d.id IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO r FROM shift_reconciliations WHERE shift_id=_shift;
 rows:=jsonb_build_array(jsonb_build_object('method','Cash','recorded',(r.recorded->>'expected_cash')::numeric,'declared',d.cash),jsonb_build_object('method','Mobile money','recorded',(r.recorded->>'mobile')::numeric,'declared',d.mobile),jsonb_build_object('method','Card','recorded',(r.recorded->>'card')::numeric,'declared',d.card),jsonb_build_object('method','Bank transfer','recorded',(r.recorded->>'bank')::numeric,'declared',d.bank));
 RETURN jsonb_build_object('shift_id',_shift,'submitted_at',d.submitted_at,'notes',d.notes,'rows',rows,'status',r.status,'revision',r.revision,'review_note',r.review_note,'exceptions',r.exceptions,
 'audit',(SELECT coalesce(jsonb_agg(jsonb_build_object('action',action,'at',at,'actor',actor_id,'details',details) ORDER BY at),'[]') FROM shift_reconciliation_audit WHERE shift_id=_shift));
END $$;
CREATE OR REPLACE FUNCTION public.review_shift_reconciliation(_shift uuid,_revision integer,_decision text,_note text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r shift_reconciliations; s employee_shifts;
BEGIN SELECT * INTO r FROM shift_reconciliations WHERE shift_id=_shift FOR UPDATE;
 IF r.shift_id IS NULL OR NOT can_reconcile_shift(r.pharmacy_id,r.branch_id) THEN RAISE EXCEPTION 'Management reconciliation access required'; END IF;
 PERFORM require_business_permission(r.pharmacy_id,r.branch_id,'shifts.manage',true);
 SELECT * INTO s FROM employee_shifts WHERE id=_shift;
 IF s.user_id=auth.uid() AND NOT is_pharmacy_owner(r.pharmacy_id) THEN RAISE EXCEPTION 'Another authorized manager must review your declaration'; END IF;
 IF r.revision IS DISTINCT FROM _revision THEN RAISE EXCEPTION 'Review changed; reload before submitting'; END IF;
 IF _decision NOT IN ('approved','flagged') OR _note IS NULL OR length(trim(_note))=0 OR length(_note)>5000 THEN RAISE EXCEPTION 'Decision and review note required'; END IF;
 IF _decision='approved' AND jsonb_array_length(r.exceptions)>0 THEN RAISE EXCEPTION 'Resolve source-record exceptions before approval; flag this reconciliation for investigation'; END IF;
 UPDATE shift_reconciliations SET status=_decision,revision=revision+1,reviewed_by=auth.uid(),reviewed_at=clock_timestamp(),review_note=_note WHERE shift_id=_shift;
 INSERT INTO shift_reconciliation_audit(shift_id,pharmacy_id,branch_id,actor_id,action,details) VALUES(_shift,r.pharmacy_id,r.branch_id,auth.uid(),_decision,jsonb_build_object('note',_note,'previous_revision',_revision));
END $$;

-- Lock each source's shift during writes so a close cannot race an in-flight payment or sale.
CREATE OR REPLACE FUNCTION public.link_sale_to_shift() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts;
BEGIN
 SELECT * INTO s FROM employee_shifts WHERE user_id=NEW.cashier_id AND pharmacy_id=NEW.pharmacy_id AND ended_at IS NULL AND branch_id IS NOT DISTINCT FROM NEW.branch_id FOR UPDATE;
 IF s.id IS NULL AND NOT can_reconcile_shift(NEW.pharmacy_id,NEW.branch_id) THEN RAISE EXCEPTION 'Start your assigned shift before selling'; END IF;
 IF NEW.shift_id IS NULL THEN NEW.shift_id:=s.id; END IF;
 IF NEW.shift_id IS NOT NULL AND NEW.shift_id IS DISTINCT FROM s.id THEN RAISE EXCEPTION 'Active assigned shift required'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION afyadawa_private.guard_closed_shift_source() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE sid uuid; s employee_shifts;
BEGIN
 IF TG_TABLE_NAME='sales' THEN sid:=OLD.shift_id;
 ELSIF TG_TABLE_NAME='shift_cash_movements' THEN sid:=CASE WHEN TG_OP='DELETE' THEN OLD.shift_id ELSE NEW.shift_id END;
 ELSE SELECT shift_id INTO sid FROM sales WHERE id=CASE WHEN TG_OP='DELETE' THEN OLD.sale_id ELSE NEW.sale_id END; END IF;
 IF sid IS NOT NULL THEN SELECT * INTO s FROM employee_shifts WHERE id=sid FOR UPDATE;
 IF EXISTS(SELECT 1 FROM shift_declarations WHERE shift_id=sid) THEN RAISE EXCEPTION 'Closed shift financial sources are locked; management adjustment is required'; END IF; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER lock_closed_sale_source BEFORE UPDATE OR DELETE ON public.sales FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_closed_shift_source();
CREATE TRIGGER lock_closed_payment_source BEFORE INSERT OR UPDATE OR DELETE ON public.sale_payments FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_closed_shift_source();
CREATE TRIGGER lock_closed_cash_source BEFORE INSERT OR UPDATE OR DELETE ON public.shift_cash_movements FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_closed_shift_source();

-- No legacy close path may bypass the four-method locked declaration.
CREATE OR REPLACE FUNCTION public.close_shift(_counted numeric,_note text,_to_user uuid,_handover_cash numeric,_handover jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$ BEGIN RAISE EXCEPTION 'Use blind shift closing to declare all payment methods'; END $$;
CREATE OR REPLACE FUNCTION public.close_shift(_pharmacy uuid,_action text,_counted numeric,_to_user uuid DEFAULT NULL,_note text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$ BEGIN RAISE EXCEPTION 'Use blind shift closing to declare all payment methods'; END $$;
CREATE OR REPLACE FUNCTION public.close_shift_checked(_shift uuid,_counted numeric,_note text,_to_user uuid DEFAULT NULL,_handover_cash numeric DEFAULT 0,_handover jsonb DEFAULT '{}') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$ BEGIN RAISE EXCEPTION 'Use blind shift closing to declare all payment methods'; END $$;

-- New API functions explicitly exclude anonymous access.
REVOKE ALL ON FUNCTION public.blind_shift_context(uuid,uuid),public.submit_blind_shift_close(uuid,numeric,numeric,numeric,numeric,text,uuid,uuid,numeric),public.get_shift_reconciliation(uuid),public.review_shift_reconciliation(uuid,integer,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.blind_shift_context(uuid,uuid),public.submit_blind_shift_close(uuid,numeric,numeric,numeric,numeric,text,uuid,uuid,numeric),public.get_shift_reconciliation(uuid),public.review_shift_reconciliation(uuid,integer,text,text) TO authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA afyadawa_private FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';

CREATE OR REPLACE FUNCTION public.queue_shift_report()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE revision int;
BEGIN
 IF NEW.ended_at IS NOT NULL AND (OLD.ended_at IS DISTINCT FROM NEW.ended_at OR OLD.review_status IS DISTINCT FROM NEW.review_status OR OLD.review_note IS DISTINCT FROM NEW.review_note) THEN
  SELECT coalesce(max(d.revision),0)+1 INTO revision FROM shift_report_deliveries d WHERE shift_id=NEW.id;
  INSERT INTO shift_report_deliveries(shift_id,pharmacy_id,revision,payload) VALUES(NEW.id,NEW.pharmacy_id,revision,
   jsonb_build_object('shift',to_jsonb(NEW),'summary',afyadawa_private.recorded_shift_summary(NEW.id),
    'administrative',OLD.ended_at IS NULL AND NEW.reviewed_by IS NOT NULL,
    'correction',OLD.ended_at IS NOT NULL));
 END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.shift_time_metrics(_shift uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s employee_shifts; rules jsonb; worked numeric; elapsed numeric; approved numeric; overtime numeric; needs_review boolean;
BEGIN
 SELECT * INTO s FROM employee_shifts WHERE id=_shift;
 IF s.id IS NULL THEN RAISE EXCEPTION 'Shift not found'; END IF;
 IF auth.uid() IS NULL OR NOT user_belongs_to_pharmacy(s.pharmacy_id) OR NOT (s.user_id=auth.uid() OR can_reconcile_shift(s.pharmacy_id,s.branch_id)) THEN RAISE EXCEPTION 'Shift access denied'; END IF;
 rules:=shift_rules(s.pharmacy_id);
 elapsed:=greatest(0,extract(epoch from(coalesce(s.ended_at,now())-s.started_at)));
 worked:=greatest(0,floor(elapsed-s.break_seconds-CASE WHEN s.break_started_at IS NULL THEN 0 ELSE extract(epoch from(coalesce(s.ended_at,now())-s.break_started_at)) END));
 approved:=least(greatest(0,worked-s.scheduled_minutes*60),s.extended_minutes*60);
 overtime:=greatest(0,worked-(s.scheduled_minutes+s.extended_minutes)*60);
 needs_review:=NOT EXISTS(SELECT 1 FROM profiles WHERE id=s.user_id AND nullif(trim(full_name),'') IS NOT NULL)
 OR coalesce(s.review_status,'none') IN ('pending','flagged','explanation_requested') OR (coalesce(s.review_status,'none')<>'approved' AND (elapsed>(rules->>'forgotten_hours')::int*3600 OR overtime>=(rules->>'manager_review_minutes')::int*60));
 RETURN jsonb_build_object('server_time',now(),'elapsed_seconds',elapsed,'worked_seconds',worked,'approved_overtime_seconds',approved,'unapproved_overtime_seconds',overtime,
 'requires_review',needs_review,'confirmed_seconds',CASE WHEN s.ended_at IS NOT NULL AND NOT needs_review THEN worked ELSE 0 END,
 'provisional_seconds',CASE WHEN s.ended_at IS NULL AND NOT needs_review THEN worked ELSE 0 END,'review_seconds',CASE WHEN needs_review THEN worked ELSE 0 END);
END $function$;

CREATE OR REPLACE FUNCTION public.shift_action(_pharmacy uuid, _action text, _branch uuid DEFAULT NULL::uuid, _minutes integer DEFAULT NULL::integer, _to_user uuid DEFAULT NULL::uuid, _note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid := auth.uid(); s public.employee_shifts; t timestamptz := now(); new_id uuid; mgr boolean;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,coalesce(_branch,(SELECT branch_id FROM employee_shifts WHERE user_id=auth.uid() AND pharmacy_id=_pharmacy AND ended_at IS NULL LIMIT 1),(SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND can_access_branch(_pharmacy,id) ORDER BY is_main DESC,created_at LIMIT 1)),'shifts.view',true);

  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.user_belongs_to_pharmacy(_pharmacy) THEN RAISE EXCEPTION 'Not a member of this business'; END IF;
  IF NOT public.pharmacy_is_current(_pharmacy) THEN RAISE EXCEPTION 'Account is read-only until payment is confirmed'; END IF;
  mgr := public.is_pharmacy_owner(_pharmacy) OR public.has_pharmacy_role(_pharmacy, ARRAY['manager']::public.user_role[]);

  IF _action='start' THEN RAISE EXCEPTION 'Automatic start is disabled. Reload and use the manual Start Shift button.'; END IF;
  SELECT * INTO s FROM public.employee_shifts WHERE user_id = uid AND pharmacy_id = _pharmacy AND ended_at IS NULL FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'No open shift'; END IF;

  IF _action = 'break' THEN
    IF s.status = 'on_break' THEN RAISE EXCEPTION 'Already on break'; END IF;
    UPDATE public.employee_shifts SET status = 'on_break', break_started_at = t, updated_at = t WHERE id = s.id;
  ELSIF _action = 'resume' THEN
    IF s.status <> 'on_break' THEN RAISE EXCEPTION 'Not on break'; END IF;
    UPDATE public.employee_shifts SET status = 'active', break_seconds = break_seconds + EXTRACT(EPOCH FROM t - break_started_at)::int, break_started_at = NULL, updated_at = t WHERE id = s.id;
  ELSIF _action = 'extend' THEN
    IF COALESCE(_minutes, 0) <= 0 OR _minutes > 720 THEN RAISE EXCEPTION 'Extension must be 1–720 minutes'; END IF;
    PERFORM require_business_permission(_pharmacy,s.branch_id,'shifts.manage',true);
    UPDATE public.employee_shifts SET extended_minutes = extended_minutes + _minutes, updated_at = t WHERE id = s.id;
  ELSIF _action IN ('end', 'transfer') THEN
 RAISE EXCEPTION 'Use blind shift closing to declare all payment methods';
    IF _action = 'transfer' THEN
      IF _to_user IS NULL OR _to_user = uid THEN RAISE EXCEPTION 'Choose the incoming employee'; END IF;
      IF NOT EXISTS (SELECT 1 FROM public.pharmacy_memberships m WHERE m.pharmacy_id = _pharmacy AND m.user_id = _to_user AND COALESCE(m.is_active, true))
         AND NOT EXISTS (SELECT 1 FROM public.pharmacies p WHERE p.id = _pharmacy AND p.owner_id = _to_user) THEN
        RAISE EXCEPTION 'Incoming employee is not on this team'; END IF;
    END IF;
    UPDATE public.employee_shifts SET
      status = CASE WHEN _action = 'transfer' THEN 'transferred' ELSE 'ended' END,
      ended_at = t,
      break_seconds = break_seconds + CASE WHEN break_started_at IS NOT NULL THEN EXTRACT(EPOCH FROM t - break_started_at)::int ELSE 0 END,
      break_started_at = NULL, handover_to = CASE WHEN _action = 'transfer' THEN _to_user END, note = COALESCE(_note, note), updated_at = t
    WHERE id = s.id;
    IF _action = 'transfer' THEN
      PERFORM public.notify_user(_to_user, _pharmacy, 'info', 'Shift handed over to you', 'Start your shift to accept the handover.', NULL);
    END IF;
  ELSE RAISE EXCEPTION 'Unknown shift action'; END IF;

  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, minutes, target_user, note) VALUES (s.id, _pharmacy, uid, _action, _minutes, _to_user, _note);
  RETURN s.id;
END $function$;

CREATE OR REPLACE FUNCTION public.accept_handover(_shift uuid, _received numeric, _note text, _minutes integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid := auth.uid(); s public.employee_shifts; t timestamptz := now(); new_id uuid;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM employee_shifts WHERE id=_shift),(SELECT branch_id FROM employee_shifts WHERE id=_shift),'shifts.view',true);

  SELECT * INTO s FROM public.employee_shifts WHERE id = _shift FOR UPDATE;
  IF s.id IS NULL OR s.handover_to IS DISTINCT FROM uid THEN RAISE EXCEPTION 'This handover is not addressed to you'; END IF;
  IF s.accepted_at IS NOT NULL THEN SELECT id INTO new_id FROM employee_shifts WHERE handover_from_shift=s.id AND user_id=uid; RETURN new_id; END IF;
  IF s.branch_id IS NULL OR NOT EXISTS(SELECT 1 FROM branches WHERE id=s.branch_id AND pharmacy_id=s.pharmacy_id AND is_active) OR NOT can_access_branch(s.pharmacy_id,s.branch_id) THEN RAISE EXCEPTION 'Handover requires an assigned active branch'; END IF;
  IF _minutes IS NULL OR _minutes NOT BETWEEN 60 AND 960 THEN RAISE EXCEPTION 'Planned shift must be 1 to 16 hours'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text,0));
  IF NOT public.user_belongs_to_pharmacy(s.pharmacy_id) THEN RAISE EXCEPTION 'Not a member of this business'; END IF;
  IF _received IS NULL OR _received::text IN ('NaN','Infinity','-Infinity') OR _received < 0 OR _received<>round(_received,2) THEN RAISE EXCEPTION 'Enter the cash you received'; END IF;

  BEGIN
    INSERT INTO public.employee_shifts(pharmacy_id, branch_id, user_id, started_at, scheduled_minutes, handover_from_shift, opening_cash, drawer_label)
    VALUES (s.pharmacy_id, s.branch_id, uid, t, GREATEST(COALESCE(_minutes, 480), 30), s.id, _received, s.drawer_label)
    RETURNING id INTO new_id;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'End your open shift before accepting a handover'; END;
  UPDATE public.employee_shifts SET shift_number = 'SH-' || to_char(t, 'YYMMDD') || '-' || upper(substr(new_id::text, 1, 6)) WHERE id = new_id;
  UPDATE public.employee_shifts SET accepted_at = t, received_cash = _received, received_note = NULLIF(trim(_note), ''),
    review_status = CASE WHEN _received <> COALESCE(handover_cash,0) THEN 'pending' ELSE review_status END, updated_at = t WHERE id = s.id;
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, note) VALUES (s.id, s.pharmacy_id, uid, 'handover_accepted', 'Received ' || _received || ' of ' || COALESCE(s.handover_cash,0));
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, minutes, note) VALUES (new_id, s.pharmacy_id, uid, 'start', (SELECT scheduled_minutes FROM employee_shifts WHERE id=new_id), 'From handover, opening cash ' || _received);
  PERFORM public.notify_user(s.user_id, s.pharmacy_id, 'info', 'Handover accepted', 'Your shift handover was accepted.', NULL);
  RETURN new_id;
END $function$;


REVOKE ALL ON ALL FUNCTIONS IN SCHEMA afyadawa_private FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.my_shift_declaration(_shift uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts; d shift_declarations;
BEGIN SELECT * INTO s FROM employee_shifts WHERE id=_shift AND user_id=auth.uid();
 IF s.id IS NULL OR NOT user_belongs_to_pharmacy(s.pharmacy_id) OR (s.branch_id IS NOT NULL AND NOT can_access_branch(s.pharmacy_id,s.branch_id)) THEN RAISE EXCEPTION 'Own assigned shift required'; END IF;
 SELECT * INTO d FROM shift_declarations WHERE shift_id=s.id;
 IF d.id IS NULL THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('cash',d.cash,'mobile',d.mobile,'card',d.card,'bank',d.bank,'notes',d.notes,'submitted_at',d.submitted_at);
END $$;
REVOKE ALL ON FUNCTION public.my_shift_declaration(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_shift_declaration(uuid) TO authenticated;
