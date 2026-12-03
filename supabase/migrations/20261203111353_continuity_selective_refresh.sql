CREATE OR REPLACE FUNCTION public.continuity_prepare_delta(_known uuid[]) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public SET statement_timeout='25s' AS $$
DECLARE snapshot jsonb; changed uuid[]; pct integer; release_lines jsonb;
BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 DELETE FROM afyadawa_private.continuity_reservations WHERE quantity=0;
 snapshot:=public.continuity_prepare();
 IF NOT coalesce((snapshot->>'enabled')::boolean,false) THEN RETURN snapshot; END IF;
 SELECT reserve_percent INTO pct FROM afyadawa_private.continuity_control WHERE singleton;
 SELECT coalesce(array_agg(DISTINCT batch_id),'{}') INTO changed FROM (
  SELECT r.batch_id FROM afyadawa_private.continuity_reservations r
  JOIN public.inventory_batches b ON b.id=r.batch_id JOIN public.products p ON p.id=r.product_id
  JOIN public.branches br ON br.id=r.branch_id
  WHERE r.quantity>0 AND (r.unit_price IS DISTINCT FROM p.selling_price OR r.unit_cost IS DISTINCT FROM b.cost_per_unit
   OR r.product_name IS DISTINCT FROM p.name OR r.expiry_date<(clock_timestamp() AT TIME ZONE 'Africa/Dar_es_Salaam')::date
   OR p.is_active IS FALSE OR br.is_active IS FALSE OR NOT public.pharmacy_is_current(r.pharmacy_id)
   OR NOT EXISTS(SELECT 1 FROM afyadawa_private.continuity_certificates c WHERE c.branch_id=r.branch_id AND NOT c.closed AND c.valid_until>now()))
  UNION
  SELECT b.id FROM afyadawa_private.continuity_reservations r JOIN public.inventory_batches b ON b.id=r.batch_id
  WHERE r.quantity>0 GROUP BY b.id,b.quantity HAVING sum(r.quantity)>CASE WHEN b.quantity>1 THEN greatest(1,floor(b.quantity*pct/100.0)::int) ELSE 0 END
 ) changes;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'quantity',quantity) ORDER BY id),'[]') INTO release_lines
 FROM afyadawa_private.continuity_reservations WHERE batch_id=ANY(changed) AND quantity>0;
 snapshot:=jsonb_set(snapshot,'{reservations}',coalesce((SELECT jsonb_agg(entry) FROM jsonb_array_elements(snapshot->'reservations') entry
  WHERE NOT((entry->>'id')::uuid=ANY(coalesce(_known,'{}')))),'[]'));
 RETURN snapshot||jsonb_build_object('rotate',cardinality(changed)>0,'release',release_lines);
END $$;
NOTIFY pgrst,'reload schema';
