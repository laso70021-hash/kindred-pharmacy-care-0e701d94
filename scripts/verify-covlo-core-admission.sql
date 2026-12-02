-- Service admission and authenticated-client denial checks; no provider calls, all writes rolled back.
BEGIN;
CREATE TEMP TABLE core_covlo_qa AS SELECT p.id pharmacy,p.owner_id owner_id,p.plan_id,m.user_id actor,coalesce(m.branch_id,m.branch_ids[1]) branch,(SELECT id FROM branches WHERE pharmacy_id=p.id AND id<>coalesce(m.branch_id,m.branch_ids[1]) AND is_active LIMIT 1) other_branch FROM pharmacies p JOIN pharmacy_memberships m ON m.pharmacy_id=p.id AND m.role='cashier' AND m.is_active WHERE p.id='7c7e1cc5-efdb-4b02-93fb-5bacdd2a10ab' LIMIT 1;
GRANT SELECT ON core_covlo_qa TO authenticated,service_role;
-- These configuration changes are visible only inside this rollback transaction.
UPDATE subscription_plans SET has_ai_insights=false,covlo_monthly_token_limit=NULL WHERE id=(SELECT plan_id FROM core_covlo_qa);
DO $$ DECLARE s record; admission record; BEGIN
 SELECT * INTO s FROM core_covlo_qa;
 IF s.actor IS NULL THEN RAISE EXCEPTION 'QA requires a branch-assigned cashier'; END IF;
 SELECT * INTO admission FROM admit_covlo_request(s.actor,s.pharmacy,s.branch,NULL,'openai/gpt-5.6-terra',1,'covlo');
 IF NOT admission.admitted THEN RAISE EXCEPTION 'QA failed: eligible basic Covlo member was denied'; END IF;
 PERFORM finalize_covlo_audio_request(admission.audit_id,'openai/whisper-large-v3','speech_to_text');
 IF NOT EXISTS(SELECT 1 FROM covlo_usage_audits WHERE id=admission.audit_id AND status='completed' AND metering_basis='reserved_audio_estimate' AND total_tokens=1 AND reserved_tokens=0) THEN RAISE EXCEPTION 'QA failed: estimated speech allowance was not labelled'; END IF;
 BEGIN
  PERFORM * FROM admit_covlo_request(s.actor,s.pharmacy,s.other_branch,NULL,'openai/gpt-5.6-terra',1,'covlo');
  RAISE EXCEPTION 'QA failed: cross-branch basic admission accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE 'QA failed:%' THEN RAISE; END IF; END;
 BEGIN
  PERFORM * FROM admit_covlo_request(s.actor,s.pharmacy,s.branch,NULL,'openai/gpt-5.6-terra',1,'prescription');
  RAISE EXCEPTION 'QA failed: basic chat granted specialized AI permission';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM LIKE 'QA failed:%' THEN RAISE; END IF; END;
 IF has_function_privilege('authenticated','public.admit_covlo_request(uuid,uuid,uuid,uuid,text,integer,text)','EXECUTE') OR has_function_privilege('authenticated','public.finalize_covlo_audio_request(uuid,text,text)','EXECUTE') THEN RAISE EXCEPTION 'QA failed: client may forge usage admission/finalization'; END IF;
END $$;
UPDATE subscription_plans SET covlo_monthly_token_limit=0 WHERE id=(SELECT plan_id FROM core_covlo_qa);
DO $$ DECLARE s record; admission record; BEGIN
 SELECT * INTO s FROM core_covlo_qa;
 SELECT * INTO admission FROM admit_covlo_request(s.actor,s.pharmacy,s.branch,NULL,'openai/gpt-5.6-terra',1,'covlo');
 IF admission.admitted OR admission.reason<>'monthly_quota_exceeded' THEN RAISE EXCEPTION 'QA failed: quota limit was bypassed'; END IF;
END $$;
ROLLBACK;
SELECT 'Passed: basic membership admission without specialized plan/AI permission, branch denial, specialized feature denial, service-only usage APIs, labelled speech estimate and quota enforcement; all writes rolled back' AS result;
