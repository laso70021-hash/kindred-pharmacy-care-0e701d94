-- Keep signed discrepancies server-owned and freeze both old/new payment associations.
ALTER TABLE public.shift_reconciliations ADD COLUMN variances jsonb NOT NULL DEFAULT '{}';
CREATE OR REPLACE FUNCTION afyadawa_private.reconciliation_variances() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d shift_declarations;
BEGIN
 SELECT * INTO d FROM shift_declarations WHERE shift_id=NEW.shift_id;
 NEW.variances:=jsonb_build_object('cash',d.cash-(NEW.recorded->>'expected_cash')::numeric,'mobile',d.mobile-(NEW.recorded->>'mobile')::numeric,'card',d.card-(NEW.recorded->>'card')::numeric,'bank',d.bank-(NEW.recorded->>'bank')::numeric,
 'total',d.cash+d.mobile+d.card+d.bank-(NEW.recorded->>'expected_cash')::numeric-(NEW.recorded->>'mobile')::numeric-(NEW.recorded->>'card')::numeric-(NEW.recorded->>'bank')::numeric);
 IF EXISTS(SELECT 1 FROM sale_payments p JOIN sales s ON s.id=p.sale_id WHERE s.shift_id=NEW.shift_id AND lower(coalesce(nullif(trim(p.payment_method),''),'unknown')) NOT IN ('cash','mobile','mobile_money','mpesa','m-pesa','tigopesa','airtel','card','bank','bank_transfer')) THEN NEW.exceptions:=NEW.exceptions||jsonb_build_array('Unknown payment classification requires management investigation'); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER calculate_reconciliation_variances BEFORE INSERT ON public.shift_reconciliations FOR EACH ROW EXECUTE FUNCTION afyadawa_private.reconciliation_variances();

CREATE OR REPLACE FUNCTION afyadawa_private.guard_closed_shift_source() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE ids uuid[]; sid uuid;
BEGIN
 IF TG_TABLE_NAME='sales' THEN ids:=ARRAY[OLD.shift_id];
 ELSIF TG_TABLE_NAME='shift_cash_movements' THEN ids:=CASE WHEN TG_OP='INSERT' THEN ARRAY[NEW.shift_id] WHEN TG_OP='DELETE' THEN ARRAY[OLD.shift_id] ELSE ARRAY[OLD.shift_id,NEW.shift_id] END;
 ELSE
 IF TG_OP IN ('UPDATE','DELETE') THEN SELECT ARRAY[shift_id] INTO ids FROM sales WHERE id=OLD.sale_id; END IF;
 IF TG_OP IN ('INSERT','UPDATE') THEN ids:=coalesce(ids,'{}')||ARRAY[(SELECT shift_id FROM sales WHERE id=NEW.sale_id)]; END IF;
 END IF;
 FOR sid IN SELECT DISTINCT id FROM unnest(ids) id WHERE id IS NOT NULL ORDER BY id LOOP
 PERFORM 1 FROM employee_shifts WHERE id=sid FOR UPDATE;
 IF EXISTS(SELECT 1 FROM shift_declarations WHERE shift_id=sid) THEN RAISE EXCEPTION 'Closed shift financial sources are locked; management adjustment is required'; END IF;
 END LOOP;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.get_shift_reconciliation(_shift uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts; d shift_declarations; r shift_reconciliations;
BEGIN SELECT * INTO s FROM employee_shifts WHERE id=_shift;
 IF NOT coalesce(can_reconcile_shift(s.pharmacy_id,s.branch_id),false) THEN RAISE EXCEPTION 'Management reconciliation access required'; END IF;
 SELECT * INTO d FROM shift_declarations WHERE shift_id=_shift; IF d.id IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO r FROM shift_reconciliations WHERE shift_id=_shift;
 RETURN jsonb_build_object('shift_id',_shift,'submitted_at',d.submitted_at,'notes',d.notes,'rows',jsonb_build_array(
 jsonb_build_object('method','Cash','recorded',(r.recorded->>'expected_cash')::numeric,'declared',d.cash,'variance',(r.variances->>'cash')::numeric),
 jsonb_build_object('method','Mobile money','recorded',(r.recorded->>'mobile')::numeric,'declared',d.mobile,'variance',(r.variances->>'mobile')::numeric),
 jsonb_build_object('method','Card','recorded',(r.recorded->>'card')::numeric,'declared',d.card,'variance',(r.variances->>'card')::numeric),
 jsonb_build_object('method','Bank transfer','recorded',(r.recorded->>'bank')::numeric,'declared',d.bank,'variance',(r.variances->>'bank')::numeric)),
 'variance',(r.variances->>'total')::numeric,'status',r.status,'revision',r.revision,'review_note',r.review_note,'exceptions',r.exceptions,
 'audit',(SELECT coalesce(jsonb_agg(jsonb_build_object('action',action,'at',at,'actor',actor_id,'details',details) ORDER BY at),'[]') FROM shift_reconciliation_audit WHERE shift_id=_shift));
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA afyadawa_private FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';
