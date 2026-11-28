CREATE OR REPLACE FUNCTION public.queue_shift_report() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE revision int;
BEGIN
 IF NEW.ended_at IS NOT NULL AND (OLD.ended_at IS DISTINCT FROM NEW.ended_at OR OLD.review_status IS DISTINCT FROM NEW.review_status OR OLD.review_note IS DISTINCT FROM NEW.review_note) THEN
  SELECT coalesce(max(d.revision),0)+1 INTO revision FROM shift_report_deliveries d WHERE shift_id=NEW.id;
  INSERT INTO shift_report_deliveries(shift_id,pharmacy_id,revision,payload) VALUES(NEW.id,NEW.pharmacy_id,revision,
   jsonb_build_object('shift',to_jsonb(NEW),'summary',shift_summary(NEW.id),
    'administrative',OLD.ended_at IS NULL AND NEW.reviewed_by IS NOT NULL,
    'correction',OLD.ended_at IS NOT NULL));
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.queue_shift_report() FROM PUBLIC,anon,authenticated;
