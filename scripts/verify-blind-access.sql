BEGIN;
CREATE TEMP TABLE blind_test_context AS
SELECT m.pharmacy_id,m.user_id,m.branch_id,p.owner_id,
 (SELECT id FROM employee_shifts WHERE pharmacy_id=m.pharmacy_id AND user_id=m.user_id ORDER BY started_at DESC LIMIT 1) shift_id
FROM pharmacy_memberships m JOIN pharmacies p ON p.id=m.pharmacy_id
WHERE m.role='cashier' AND m.is_active LIMIT 1;
GRANT SELECT ON blind_test_context TO authenticated;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',user_id,'role','authenticated')::text,true) FROM blind_test_context;
DO $$ DECLARE c record; snap jsonb; denied boolean; BEGIN
 SELECT * INTO c FROM blind_test_context; IF c.user_id IS NULL THEN RAISE EXCEPTION 'Cashier fixture unavailable'; END IF;
 IF can_reconcile_shift(c.pharmacy_id,c.branch_id) THEN RAISE EXCEPTION 'Cashier obtained management access'; END IF;
 IF EXISTS(SELECT 1 FROM employee_shifts WHERE pharmacy_id=c.pharmacy_id) OR EXISTS(SELECT 1 FROM sales WHERE pharmacy_id=c.pharmacy_id) OR EXISTS(SELECT 1 FROM sale_payments) OR EXISTS(SELECT 1 FROM sale_items) OR EXISTS(SELECT 1 FROM shift_cash_movements) OR EXISTS(SELECT 1 FROM shift_declarations) OR EXISTS(SELECT 1 FROM shift_reconciliations) THEN RAISE EXCEPTION 'Cashier raw financial access leaked'; END IF;
 snap:=shift_snapshot(c.pharmacy_id,c.branch_id);
 IF snap->>'can_reconcile'<>'false' OR EXISTS(SELECT 1 FROM jsonb_array_elements(snap->'shifts') s WHERE s ?| ARRAY['expected_cash','cash_difference','net_sales','sales_summary','close_summary','review_note','handover_cash']) THEN RAISE EXCEPTION 'Snapshot leaked finance'; END IF;
 IF c.shift_id IS NOT NULL THEN
 denied:=false; BEGIN PERFORM shift_summary(c.shift_id); EXCEPTION WHEN raise_exception THEN denied:=SQLERRM='Management reconciliation access required'; END;
 IF NOT denied THEN RAISE EXCEPTION 'Summary was not denied'; END IF;
 denied:=false; BEGIN PERFORM get_shift_reconciliation(c.shift_id); EXCEPTION WHEN raise_exception THEN denied:=SQLERRM='Management reconciliation access required'; END;
 IF NOT denied THEN RAISE EXCEPTION 'Reconciliation was not denied'; END IF;
 END IF;
 IF has_business_permission(c.pharmacy_id,c.branch_id,'sales.history',false) OR has_business_permission(c.pharmacy_id,c.branch_id,'reports.finance',false) THEN RAISE EXCEPTION 'Cashier historical finance permission leaked'; END IF;
 IF has_schema_privilege('authenticated','afyadawa_private','usage') THEN RAISE EXCEPTION 'Private helper schema exposed'; END IF;
END $$;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true) FROM blind_test_context;
DO $$ DECLARE c record; BEGIN SELECT * INTO c FROM blind_test_context;
 IF NOT can_reconcile_shift(c.pharmacy_id,c.branch_id) THEN RAISE EXCEPTION 'Owner denied'; END IF;
 IF c.shift_id IS NOT NULL THEN PERFORM shift_summary(c.shift_id); END IF;
END $$;
RESET ROLE;
SELECT 'Cashier raw tables, snapshots, summary RPC, reconciliation RPC, historical permissions and private helpers denied; owner summary allowed' AS result;
ROLLBACK;
