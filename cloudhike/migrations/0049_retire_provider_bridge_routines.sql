-- CloudHike development, applied through the native migration ledger.
-- These service-only source-export/return-path/configuration routines were
-- copied by the original native-workspace generator. No current application,
-- worker or migration-import script calls them. Native sessions, the current
-- scheduler, direct CloudHike replica reads and sync_offline_operation remain.
-- Do not use CASCADE: an unexpected registered dependency must stop migration.
DROP FUNCTION public.cloudhike_mirror_changes();
DROP FUNCTION public.cloudhike_mirror_snapshot();
DROP FUNCTION public.configure_shift_start_delivery(jsonb);
DROP FUNCTION public.continuity_source_sale(uuid,uuid,uuid,uuid,jsonb,timestamptz);
DROP FUNCTION afyadawa_auth_impl.source_b5714c8a192c269b84b7();
DROP FUNCTION afyadawa_auth_impl.source_0aad9c47150cb360590d();
DROP FUNCTION afyadawa_auth_impl.source_30bab6aa7f86e966fa0a(jsonb);
DROP FUNCTION afyadawa_auth_impl.source_cbc2daecf34b95b890bd(uuid,uuid,uuid,uuid,jsonb,timestamptz);

-- Keep the native adapter's grant/dispatch catalogue aligned with the actual
-- schema. Other functions, table permissions and ledger history are unchanged.
UPDATE afyadawa_primary.source_metadata
SET document=jsonb_set(document,'{functions}',
  (SELECT coalesce(jsonb_agg(f),'[]'::jsonb)
   FROM jsonb_array_elements(document->'functions') f
   WHERE NOT (f->>'name'=ANY(ARRAY[
     'cloudhike_mirror_changes','cloudhike_mirror_snapshot',
     'configure_shift_start_delivery','continuity_source_sale'
   ]))))
WHERE singleton;
