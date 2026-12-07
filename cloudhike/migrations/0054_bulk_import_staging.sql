-- Additive staging only: importing never mutates operational stock until commit.
CREATE TABLE public.bulk_import_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id),branch_id uuid NOT NULL REFERENCES public.branches(id),created_by uuid NOT NULL REFERENCES public.profiles(id),
 file_name text NOT NULL CHECK(length(file_name) BETWEEN 1 AND 240),file_type text NOT NULL DEFAULT '',file_size integer NOT NULL DEFAULT 0 CHECK(file_size BETWEEN 0 AND 20971520),fingerprint text,
 source_kind text NOT NULL CHECK(source_kind IN ('upload','paste','google','blank')),source_json jsonb NOT NULL DEFAULT '{}',parsed_json jsonb NOT NULL DEFAULT '[]',
 status text NOT NULL DEFAULT 'uploading' CHECK(status IN ('uploading','queued','processing','review','partial','committed','undone','failed','cancelled')),
 step integer NOT NULL DEFAULT 0 CHECK(step BETWEEN 0 AND 4),progress text NOT NULL DEFAULT 'Waiting for document',selected_sheet text NOT NULL DEFAULT '',sheet_names text[] NOT NULL DEFAULT '{}',summary_json jsonb NOT NULL DEFAULT '{}',warnings_json jsonb NOT NULL DEFAULT '[]',
 scan_status text NOT NULL DEFAULT 'pending',error_message text,revision integer NOT NULL DEFAULT 1,lease_token uuid,lease_until timestamptz,worker_cursor integer NOT NULL DEFAULT 0,
 covlo_thread_id uuid REFERENCES public.covlo_threads(id) ON DELETE SET NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),committed_at timestamptz,undone_at timestamptz
);
CREATE INDEX bulk_import_jobs_history ON public.bulk_import_jobs(pharmacy_id,branch_id,created_at DESC);
CREATE TABLE public.bulk_import_rows (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),job_id uuid NOT NULL REFERENCES public.bulk_import_jobs(id) ON DELETE CASCADE,sheet_name text NOT NULL,row_index integer NOT NULL CHECK(row_index BETWEEN 0 AND 4999),values_json jsonb NOT NULL DEFAULT '{}',meta_json jsonb NOT NULL DEFAULT '{}',errors_json jsonb NOT NULL DEFAULT '{}',
 revision integer NOT NULL DEFAULT 1,mode text NOT NULL DEFAULT 'new' CHECK(mode IN ('new','update_stock','skip','unresolved')),existing_product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,match_label text,
 status text NOT NULL DEFAULT 'review' CHECK(status IN ('review','committed','skipped','undone')),created_product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,created_batch_id uuid REFERENCES public.inventory_batches(id) ON DELETE SET NULL,
 pending_quantity integer NOT NULL DEFAULT 0 CHECK(pending_quantity>=0),enrichment_pending boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(job_id,sheet_name,row_index)
);
CREATE TABLE public.bulk_import_upload_parts (
 job_id uuid NOT NULL REFERENCES public.bulk_import_jobs(id) ON DELETE CASCADE,part_index integer NOT NULL CHECK(part_index BETWEEN 0 AND 19),path text NOT NULL,sha256 text NOT NULL CHECK(sha256~'^[a-f0-9]{64}$'),size integer NOT NULL CHECK(size BETWEEN 1 AND 1048576),PRIMARY KEY(job_id,part_index)
);
CREATE TABLE public.bulk_import_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,job_id uuid NOT NULL REFERENCES public.bulk_import_jobs(id) ON DELETE CASCADE,actor_id uuid REFERENCES public.profiles(id),action text NOT NULL,details jsonb NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bulk_import_events_stream ON public.bulk_import_events(job_id,id);
CREATE TABLE public.bulk_import_commits (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),job_id uuid NOT NULL REFERENCES public.bulk_import_jobs(id),row_id uuid NOT NULL UNIQUE REFERENCES public.bulk_import_rows(id),actor_id uuid NOT NULL REFERENCES public.profiles(id),product_id uuid NOT NULL REFERENCES public.products(id),batch_id uuid REFERENCES public.inventory_batches(id),new_product boolean NOT NULL,quantity integer NOT NULL CHECK(quantity>=0),movement_ids uuid[] NOT NULL DEFAULT '{}',product_snapshot jsonb NOT NULL,batch_snapshot jsonb,created_at timestamptz NOT NULL DEFAULT now(),undone_at timestamptz
);
CREATE TABLE public.bulk_import_receipts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),job_id uuid NOT NULL REFERENCES public.bulk_import_jobs(id),row_id uuid NOT NULL UNIQUE REFERENCES public.bulk_import_rows(id),pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id),branch_id uuid NOT NULL REFERENCES public.branches(id),product_id uuid NOT NULL REFERENCES public.products(id),quantity integer NOT NULL CHECK(quantity>0),cost_price numeric NOT NULL CHECK(cost_price>=0),batch_number text,expiry_date date,status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','received','cancelled')),batch_id uuid REFERENCES public.inventory_batches(id),created_at timestamptz NOT NULL DEFAULT now(),received_at timestamptz
);
CREATE TABLE public.bulk_import_google_connections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id),user_id uuid NOT NULL REFERENCES public.profiles(id),token_envelope jsonb NOT NULL,scopes text[] NOT NULL,revision integer NOT NULL DEFAULT 1,updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(pharmacy_id,user_id)
);
CREATE TABLE public.bulk_import_google_states (
 state_hash text PRIMARY KEY,user_id uuid NOT NULL REFERENCES public.profiles(id),pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id),branch_id uuid NOT NULL REFERENCES public.branches(id),expires_at timestamptz NOT NULL,consumed_at timestamptz,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION public.can_bulk_import(_pharmacy uuid,_branch uuid,_write boolean DEFAULT true)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); allowed boolean;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 allowed:=auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active)
 AND can_access_branch(_pharmacy,_branch) AND has_business_permission(_pharmacy,_branch,'products.import',_write)
 AND has_business_permission(_pharmacy,_branch,'products.view',false)
 AND has_business_permission(_pharmacy,_branch,'prices.buying',false) AND has_business_permission(_pharmacy,_branch,'prices.selling',false)
 AND (NOT _write OR can_write_pharmacy(_pharmacy,ARRAY['manager','inventory_manager','pharmacist']::user_role[]));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN coalesce(allowed,false);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.can_bulk_import(uuid,uuid,boolean) FROM PUBLIC;
CREATE OR REPLACE FUNCTION public.can_access_bulk_import(_job uuid,_write boolean DEFAULT false)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); allowed boolean;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT (j.created_by=auth.uid() OR is_pharmacy_owner(j.pharmacy_id) OR is_platform_admin()) AND can_bulk_import(j.pharmacy_id,j.branch_id,_write) INTO allowed FROM bulk_import_jobs j WHERE j.id=_job;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN coalesce(allowed,false);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.can_access_bulk_import(uuid,boolean) FROM PUBLIC;
ALTER TABLE public.bulk_import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bulk_import_jobs FORCE ROW LEVEL SECURITY;
CREATE POLICY bulk_jobs_scope ON public.bulk_import_jobs FOR ALL USING(current_setting('afyadawa.rpc_definer',true)='on' OR ((created_by=auth.uid() OR is_pharmacy_owner(pharmacy_id) OR is_platform_admin()) AND can_bulk_import(pharmacy_id,branch_id,false))) WITH CHECK(current_setting('afyadawa.rpc_definer',true)='on' OR (created_by=auth.uid() AND can_bulk_import(pharmacy_id,branch_id,true)));
DO $$ DECLARE table_name text;
BEGIN
 FOREACH table_name IN ARRAY ARRAY['bulk_import_rows','bulk_import_upload_parts','bulk_import_events','bulk_import_commits','bulk_import_receipts'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',table_name);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',table_name);
  EXECUTE format('CREATE POLICY bulk_job_scope ON public.%I FOR ALL USING(current_setting(''afyadawa.rpc_definer'',true)=''on'' OR can_access_bulk_import(job_id,false)) WITH CHECK(current_setting(''afyadawa.rpc_definer'',true)=''on'' OR can_access_bulk_import(job_id,true))',table_name);
 END LOOP;
 FOREACH table_name IN ARRAY ARRAY['bulk_import_google_connections','bulk_import_google_states'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',table_name);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',table_name);
  EXECUTE format('CREATE POLICY bulk_google_scope ON public.%I FOR ALL USING(current_setting(''afyadawa.rpc_definer'',true)=''on'' OR user_id=auth.uid()) WITH CHECK(current_setting(''afyadawa.rpc_definer'',true)=''on'' OR user_id=auth.uid())',table_name);
 END LOOP;
END $$;
-- No generic browser grants for staging mutations or private Google tokens.
REVOKE ALL ON public.bulk_import_jobs,public.bulk_import_rows,public.bulk_import_upload_parts,public.bulk_import_events,public.bulk_import_commits,public.bulk_import_receipts,public.bulk_import_google_connections,public.bulk_import_google_states FROM PUBLIC;
