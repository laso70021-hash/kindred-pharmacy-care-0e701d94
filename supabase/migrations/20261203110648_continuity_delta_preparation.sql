-- Keep idle refreshes small. Reservations are reallocated only when their
-- verified metadata, allowed branch or desired stock allocation has changed.
CREATE FUNCTION public.continuity_close_certificates() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$ BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 UPDATE afyadawa_private.continuity_certificates SET closed=true WHERE NOT closed;
 DELETE FROM afyadawa_private.continuity_certificates c WHERE closed AND NOT EXISTS(SELECT 1 FROM afyadawa_private.continuity_origins o WHERE o.certificate_id=c.id);
END $$;
CREATE INDEX continuity_origin_certificate ON afyadawa_private.continuity_origins(certificate_id);

CREATE FUNCTION public.continuity_prepare_delta(_known uuid[]) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public SET statement_timeout='25s' AS $$
DECLARE snapshot jsonb; rotate boolean; pct integer;
BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 DELETE FROM afyadawa_private.continuity_reservations WHERE quantity=0;
 snapshot:=public.continuity_prepare();
 IF NOT coalesce((snapshot->>'enabled')::boolean,false) THEN RETURN snapshot; END IF;
 SELECT reserve_percent INTO pct FROM afyadawa_private.continuity_control WHERE singleton;
 SELECT EXISTS(SELECT 1 FROM afyadawa_private.continuity_reservations r
 JOIN public.inventory_batches b ON b.id=r.batch_id JOIN public.products p ON p.id=r.product_id
 JOIN public.branches br ON br.id=r.branch_id
 WHERE r.quantity>0 AND (r.unit_price IS DISTINCT FROM p.selling_price OR r.unit_cost IS DISTINCT FROM b.cost_per_unit
  OR r.product_name IS DISTINCT FROM p.name OR r.expiry_date<(clock_timestamp() AT TIME ZONE 'Africa/Dar_es_Salaam')::date
  OR p.is_active IS FALSE OR br.is_active IS FALSE OR NOT public.pharmacy_is_current(r.pharmacy_id)
  OR NOT EXISTS(SELECT 1 FROM afyadawa_private.continuity_certificates c WHERE c.branch_id=r.branch_id AND NOT c.closed AND c.valid_until>now())))
 OR EXISTS(SELECT 1 FROM afyadawa_private.continuity_reservations r JOIN public.inventory_batches b ON b.id=r.batch_id
 WHERE r.quantity>0 GROUP BY b.id,b.quantity HAVING sum(r.quantity)>CASE WHEN b.quantity>1 THEN greatest(1,floor(b.quantity*pct/100.0)::int) ELSE 0 END)
 INTO rotate;
 IF NOT rotate THEN snapshot:=jsonb_set(snapshot,'{reservations}',coalesce((SELECT jsonb_agg(row) FROM jsonb_array_elements(snapshot->'reservations') row WHERE NOT((row->>'id')::uuid=ANY(coalesce(_known,'{}')))),'[]')); END IF;
 RETURN snapshot||jsonb_build_object('rotate',rotate);
END $$;

-- Unused allocation receipts retain only their hash; financial sale history
-- stays in sales, sale_items, stock movements, operation receipts and origins.
ALTER TABLE afyadawa_private.continuity_releases ADD COLUMN request_hash text;
UPDATE afyadawa_private.continuity_releases SET request_hash=encode(sha256(convert_to(payload::text,'UTF8')),'hex');
ALTER TABLE afyadawa_private.continuity_releases ALTER COLUMN request_hash SET NOT NULL;
ALTER TABLE afyadawa_private.continuity_releases DROP COLUMN payload;
CREATE OR REPLACE FUNCTION public.continuity_release(_id uuid,_lines jsonb,_certificates uuid[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE line jsonb; previous text; fingerprint text:=encode(sha256(convert_to(jsonb_build_array(_lines,_certificates)::text,'UTF8')),'hex'); BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 PERFORM pg_advisory_xact_lock(hashtextextended(_id::text,0));
 SELECT r.request_hash INTO previous FROM afyadawa_private.continuity_releases r WHERE id=_id;
 IF FOUND THEN IF previous IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'Release identity mismatch'; END IF; RETURN; END IF;
 FOR line IN SELECT * FROM jsonb_array_elements(_lines) ORDER BY value->>'id' LOOP
  IF coalesce((line->>'quantity')::int,0)<0 THEN RAISE EXCEPTION 'Invalid release'; END IF;
  UPDATE afyadawa_private.continuity_reservations SET quantity=quantity-(line->>'quantity')::int
   WHERE id=(line->>'id')::uuid AND quantity>=(line->>'quantity')::int;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reserved stock release mismatch'; END IF;
 END LOOP;
 UPDATE afyadawa_private.continuity_certificates SET closed=true WHERE id=ANY(_certificates);
 INSERT INTO afyadawa_private.continuity_releases VALUES(_id,fingerprint);
 DELETE FROM afyadawa_private.continuity_reservations WHERE quantity=0;
 DELETE FROM afyadawa_private.continuity_certificates c WHERE closed AND NOT EXISTS(SELECT 1 FROM afyadawa_private.continuity_origins o WHERE o.certificate_id=c.id);
END $$;
REVOKE ALL ON FUNCTION public.continuity_close_certificates(),public.continuity_prepare_delta(uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.continuity_close_certificates(),public.continuity_prepare_delta(uuid[]) TO service_role;
NOTIFY pgrst,'reload schema';
