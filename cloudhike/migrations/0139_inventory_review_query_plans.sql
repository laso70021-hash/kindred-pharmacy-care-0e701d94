-- Temporary tables have no autovacuum statistics. Give the planner the reviewed
-- selection/origin sizes before the guarded joins, especially after bulk imports.
-- All eligibility checks and transactional mutations remain byte-for-byte intact.
DO $$ DECLARE d text;needle text;
BEGIN
 SELECT pg_get_functiondef('public.delete_inventory_products(uuid,uuid,uuid[],boolean,text,uuid)'::regprocedure) INTO d;
 needle:='DROP TABLE IF EXISTS pg_temp.inventory_delete_origins;';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Inventory review origin boundary changed';END IF;
 d:=replace(d,needle,'ANALYZE pg_temp.inventory_delete_selection; '||needle);
 needle:='CREATE INDEX ON pg_temp.inventory_delete_origins(batch_id);';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Inventory review origin index changed';END IF;
 d:=replace(d,needle,needle||' ANALYZE pg_temp.inventory_delete_origins;');
 EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'='delete_inventory_products' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
 FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
