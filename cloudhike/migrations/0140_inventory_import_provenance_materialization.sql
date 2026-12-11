-- Expand each source receipt once. Joining batches directly to JSON arrays let
-- the planner expand the same large spreadsheet once per candidate product.
-- Preserve every original receipt/batch/quantity/cost check.
DO $$ DECLARE d text;old_sql text;new_sql text;
BEGIN
 SELECT pg_get_functiondef('public.delete_inventory_products(uuid,uuid,uuid[],boolean,text,uuid)'::regprocedure) INTO d;
 old_sql:=$old$CREATE TEMP TABLE inventory_delete_origins ON COMMIT DROP AS
 SELECT DISTINCT b.id batch_id,p.id product_id,i.id import_id FROM afyadawa_private.enterprise_imports i
 JOIN afyadawa_private.enterprise_requests q ON q.business_id=i.business_id AND q.result->>'id'=i.id::text
 CROSS JOIN LATERAL jsonb_array_elements(q.payload->'rows') r
 JOIN products p ON p.pharmacy_id=i.business_id AND p.source_catalogue_code=trim(r->>'Code')
 JOIN pg_temp.inventory_delete_selection s ON s.id=p.id AND s.reason IS NULL
 JOIN inventory_batches b ON b.pharmacy_id=i.business_id AND b.product_id=p.id AND b.branch_id=i.branch_id
  AND b.created_at=i.created_at AND b.batch_number=coalesce(nullif(r->>'Batch No',''),q.payload->'defaults'->>'batch_number')
  AND b.expiry_date=coalesce(nullif(r->>'Expiry Date',''),q.payload->'defaults'->>'expiry_date')::date
  AND b.quantity=(r->>'Quantity')::numeric AND b.cost_per_unit=(r->>'Buy Price')::numeric
 WHERE i.business_id=_business AND i.kind='stock' AND i.removed_rows<i.rows AND coalesce(_remove_unused_stock,false);$old$;
 new_sql:=$new$DROP TABLE IF EXISTS pg_temp.inventory_delete_source_rows;
 CREATE TEMP TABLE inventory_delete_source_rows ON COMMIT DROP AS
 SELECT i.id import_id,i.business_id,i.branch_id,i.created_at,trim(r->>'Code') code,
  coalesce(nullif(r->>'Batch No',''),q.payload->'defaults'->>'batch_number') batch_number,
  coalesce(nullif(r->>'Expiry Date',''),q.payload->'defaults'->>'expiry_date')::date expiry_date,
  (r->>'Quantity')::numeric quantity,(r->>'Buy Price')::numeric cost_per_unit
 FROM afyadawa_private.enterprise_imports i
 JOIN afyadawa_private.enterprise_requests q ON q.business_id=i.business_id AND q.result->>'id'=i.id::text
 CROSS JOIN LATERAL jsonb_array_elements(q.payload->'rows') r
 WHERE i.business_id=_business AND i.kind='stock' AND i.removed_rows<i.rows AND coalesce(_remove_unused_stock,false);
 CREATE INDEX ON pg_temp.inventory_delete_source_rows(business_id,code,branch_id);
 ANALYZE pg_temp.inventory_delete_source_rows;
 CREATE TEMP TABLE inventory_delete_origins ON COMMIT DROP AS
 SELECT DISTINCT b.id batch_id,p.id product_id,r.import_id
 FROM pg_temp.inventory_delete_source_rows r
 JOIN products p ON p.pharmacy_id=r.business_id AND p.source_catalogue_code=r.code
 JOIN pg_temp.inventory_delete_selection s ON s.id=p.id AND s.reason IS NULL
 JOIN inventory_batches b ON b.pharmacy_id=r.business_id AND b.product_id=p.id AND b.branch_id=r.branch_id
  AND b.created_at=r.created_at AND b.batch_number=r.batch_number AND b.expiry_date=r.expiry_date
  AND b.quantity=r.quantity AND b.cost_per_unit=r.cost_per_unit;$new$;
 IF position(old_sql IN d)=0 THEN RAISE EXCEPTION 'Inventory import provenance contract changed';END IF;
 EXECUTE replace(d,old_sql,new_sql);
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'='delete_inventory_products' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
 FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
