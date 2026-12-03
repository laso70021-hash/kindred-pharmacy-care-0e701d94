-- Built-in supplier roles receive the same operational capabilities as their
-- pharmacy equivalents. Custom profiles and explicit branch overrides stay intact.
CREATE FUNCTION afyadawa_private.supplier_shared_permissions(code text,p text[]) RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT ARRAY(SELECT DISTINCT x FROM unnest(p||CASE
 WHEN code IN('manager','organization_admin') THEN ARRAY['shifts.start','shifts.end','shifts.own','shifts.branch','shifts.finance','shifts.reports','shifts.export','shifts.close_admin','reports.analytics','reports.ranking','reports.profit']
 WHEN code IN('cashier','pharmacist','dispenser') THEN ARRAY['shifts.start','shifts.end','shifts.own']
 WHEN code IN('accountant','auditor') THEN ARRAY['shifts.finance','reports.analytics','reports.ranking','reports.profit'] ELSE '{}'::text[] END) x ORDER BY x)
$$;
REVOKE ALL ON FUNCTION afyadawa_private.supplier_shared_permissions(text,text[]) FROM PUBLIC;
UPDATE public.pharmacy_access_roles r SET permissions=afyadawa_private.supplier_shared_permissions(r.code,r.permissions),updated_at=clock_timestamp()
WHERE r.is_default AND EXISTS(SELECT 1 FROM public.pharmacies p WHERE p.id=r.pharmacy_id AND p.business_type='supplier');
CREATE OR REPLACE FUNCTION afyadawa_private.document_profile_defaults() RETURNS trigger LANGUAGE plpgsql
SET search_path=pg_catalog,public AS $$ BEGIN
 NEW.permissions:=afyadawa_private.expand_document_permissions(NEW.permissions);
 IF NEW.is_default AND NEW.code='inventory_manager' THEN NEW.permissions:=NEW.permissions||ARRAY['ai.use']; END IF;
 IF NEW.is_default AND EXISTS(SELECT 1 FROM public.pharmacies WHERE id=NEW.pharmacy_id AND business_type='supplier') THEN
 NEW.permissions:=afyadawa_private.supplier_shared_permissions(NEW.code,NEW.permissions); END IF;
 RETURN NEW;
END $$;
NOTIFY pgrst,'reload schema';
