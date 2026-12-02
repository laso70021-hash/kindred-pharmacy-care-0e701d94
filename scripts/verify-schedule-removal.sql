BEGIN;
CREATE TEMP TABLE roster_qa_scope AS SELECT p.id pharmacy,p.owner_id actor,(SELECT id FROM branches WHERE pharmacy_id=p.id AND is_active ORDER BY is_main DESC,id LIMIT 1) branch FROM pharmacies p WHERE p.id='7c7e1cc5-efdb-4b02-93fb-5bacdd2a10ab';
GRANT SELECT ON roster_qa_scope TO authenticated;
SELECT set_config('request.jwt.claim.sub',(SELECT actor::text FROM roster_qa_scope),true);
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',(SELECT actor FROM roster_qa_scope),'role','authenticated')::text,true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE s record; saved record; o record; before_count integer; test_date date:=current_date+45;
BEGIN
 SELECT q.*,(SELECT user_id FROM pharmacy_memberships m WHERE m.pharmacy_id=q.pharmacy AND m.is_active AND CASE WHEN coalesce(cardinality(m.branch_ids),0)>0 THEN q.branch=ANY(m.branch_ids) ELSE m.branch_id IS NULL OR m.branch_id=q.branch END AND m.role='pharmacist' LIMIT 1) employee INTO s FROM roster_qa_scope q;
 IF s.employee IS NULL THEN RAISE EXCEPTION 'QA needs an assigned pharmacist'; END IF;
 SELECT count(*) INTO before_count FROM employee_shifts WHERE pharmacy_id=s.pharmacy;
 SELECT * INTO saved FROM save_shift_schedule(jsonb_build_object('pharmacy_id',s.pharmacy,'branch_id',s.branch,'user_id',s.employee,'timezone','Africa/Dar_es_Salaam','recurrence','once','start_date',test_date,'end_date',test_date,'shift_label',NULL,'occurrence_status','working','start_time','08:00','end_time','16:00','weekly_days','[]'::jsonb,'rotation','[]'::jsonb,'rotation_anchor_date',NULL,'notes','SYNTHETIC ROLLBACK QA'),NULL,'qa-remove-'||gen_random_uuid()::text);
 SELECT * INTO o FROM list_shift_schedule(s.pharmacy,test_date,test_date,s.branch,s.employee) WHERE schedule_id=saved.schedule_id;
 IF o.occurrence_id IS NULL THEN RAISE EXCEPTION 'QA failed: test occurrence missing'; END IF;
 PERFORM set_config('request.jwt.claim.sub',s.employee::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',s.employee,'role','authenticated')::text,true);
 IF NOT EXISTS(SELECT 1 FROM shift_schedule_reminders WHERE occurrence_id=o.occurrence_id AND status='pending') THEN RAISE EXCEPTION 'QA failed: test working reminder was not created'; END IF;
 PERFORM set_config('request.jwt.claim.sub',s.actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',s.actor,'role','authenticated')::text,true);
 BEGIN
  PERFORM delete_shift_schedule_entry(saved.schedule_id,o.occurrence_id,o.occurrence_revision+100,'Synthetic stale edit');
  RAISE EXCEPTION 'QA failed: stale deletion accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 PERFORM delete_shift_schedule_entry(saved.schedule_id,o.occurrence_id,o.occurrence_revision,'Synthetic rollback QA');
 IF EXISTS(SELECT 1 FROM list_shift_schedule(s.pharmacy,test_date,test_date,s.branch,s.employee) WHERE occurrence_id=o.occurrence_id) THEN RAISE EXCEPTION 'QA failed: deleted date still listed'; END IF;
 PERFORM set_config('request.jwt.claim.sub',s.employee::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',s.employee,'role','authenticated')::text,true);
 IF EXISTS(SELECT 1 FROM shift_schedule_reminders WHERE occurrence_id=o.occurrence_id AND status='pending') THEN RAISE EXCEPTION 'QA failed: stale working reminder survived deletion'; END IF;
 PERFORM set_config('request.jwt.claim.sub',s.actor::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',s.actor,'role','authenticated')::text,true);
 IF NOT EXISTS(SELECT 1 FROM shift_schedule_occurrences WHERE id=o.occurrence_id AND status='cancelled' AND deleted_at IS NOT NULL) THEN RAISE EXCEPTION 'QA failed: deletion lost the retained occurrence history'; END IF;
 PERFORM delete_shift_schedule_entry(saved.schedule_id,o.occurrence_id,o.occurrence_revision,'Synthetic replay QA');
 SELECT revision INTO saved.revision FROM shift_schedules WHERE id=saved.schedule_id;
 PERFORM delete_shift_schedule_entry(saved.schedule_id,NULL,saved.revision,'Synthetic series removal');
 IF NOT EXISTS(SELECT 1 FROM shift_schedules WHERE id=saved.schedule_id AND status='cancelled' AND deleted_at IS NOT NULL) THEN RAISE EXCEPTION 'QA failed: series was not removed'; END IF;
 IF (SELECT count(*) FROM employee_shifts WHERE pharmacy_id=s.pharmacy)<>before_count THEN RAISE EXCEPTION 'QA failed: roster deletion changed attendance'; END IF;
 IF NOT EXISTS(SELECT 1 FROM audit_logs WHERE pharmacy_id=s.pharmacy AND entity_id=saved.schedule_id::text AND action='shift_schedule_deleted') THEN RAISE EXCEPTION 'QA failed: deletion audit missing'; END IF;
 PERFORM set_config('request.jwt.claim.sub',s.employee::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',s.employee,'role','authenticated')::text,true);
 IF has_business_permission(s.pharmacy,s.branch,'shifts.manage',true) THEN RAISE EXCEPTION 'QA needs staff without shifts.manage'; END IF;
 BEGIN
  PERFORM delete_shift_schedule_entry(saved.schedule_id,NULL,saved.revision,'Staff must be denied');
  RAISE EXCEPTION 'QA failed: unauthorized staff deletion accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE 'QA failed:%' THEN RAISE; END IF; END;

END $$;
ROLLBACK;
SELECT 'Passed: unauthorized staff denial, stale edit denial, date/series removal, stale reminder cancellation, idempotent replay, retained cancelled history, deletion audit and unchanged attendance; all writes rolled back' AS result;
