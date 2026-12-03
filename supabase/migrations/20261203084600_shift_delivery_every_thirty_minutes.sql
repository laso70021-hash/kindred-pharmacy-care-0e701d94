-- Reschedule the existing delivery job only; preserve reminder generation and contents.
DO $$
DECLARE delivery_job_id bigint;
BEGIN
  SELECT jobid INTO delivery_job_id FROM cron.job
  WHERE jobname = 'afyadawa-shift-start-delivery';
  IF delivery_job_id IS NULL THEN
    RAISE EXCEPTION 'Expected existing Afyadawa shift delivery job is missing';
  END IF;
  PERFORM cron.alter_job(delivery_job_id, schedule := '*/30 * * * *', active := true);
END;
$$;
