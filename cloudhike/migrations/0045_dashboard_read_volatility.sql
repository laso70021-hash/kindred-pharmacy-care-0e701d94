-- Reporting uses a read-only snapshot and must not create retry-ledger entries.
ALTER FUNCTION public.dashboard_pos_records(uuid,uuid[],timestamptz,timestamptz,boolean) STABLE;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'='dashboard_pos_records' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.dashboard_pos_records(uuid,uuid[],timestamptz,timestamptz,boolean)'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
