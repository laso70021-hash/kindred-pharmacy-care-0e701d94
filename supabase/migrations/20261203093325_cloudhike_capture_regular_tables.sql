CREATE OR REPLACE FUNCTION afyadawa_private.capture_cloudhike_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  INSERT INTO afyadawa_private.cloudhike_change_queue(transaction_id,table_name,old_row,new_row)
  VALUES(txid_current(),(SELECT relname FROM pg_class WHERE oid=coalesce(pg_partition_root(TG_RELID),TG_RELID)),
    CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN to_jsonb(OLD)::text END,
    CASE WHEN TG_OP IN ('INSERT','UPDATE') THEN to_jsonb(NEW)::text END);
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.capture_cloudhike_change() FROM PUBLIC,anon,authenticated;
