-- Changing a shared access profile must invalidate its members' dashboards too.
DO $$ DECLARE definition text; BEGIN
 definition:=pg_get_functiondef('afyadawa_auth_impl.source_6e1479b65a418693d570()'::regprocedure);
 IF strpos(definition,'''revision'',access_revision)')=0 THEN RAISE EXCEPTION 'Unexpected dashboard role stamp definition'; END IF;
 EXECUTE replace(definition,'''revision'',access_revision)', '''revision'',access_revision,''profile_revision'',(SELECT r.updated_at FROM public.pharmacy_access_roles r WHERE r.id=access_role_id))');
END $$;
-- Polling is a read. It must not append an operation-key row every few seconds.
ALTER FUNCTION public.my_dashboard_roles() STABLE;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'='my_dashboard_roles' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.my_dashboard_roles()'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
