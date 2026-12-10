-- Addresses are server-owned, unique per business, and stable across name edits.
ALTER TABLE public.pharmacies ADD COLUMN business_subdomain text;
CREATE UNIQUE INDEX pharmacies_business_subdomain_key ON public.pharmacies(business_subdomain);

CREATE FUNCTION public.business_subdomain_base(_name text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path=public,pg_temp AS $$
 SELECT CASE WHEN s='' OR s=ANY(ARRAY['www','admin','api','app','auth','mail','email','smtp','ftp','support','help','status','cdn','assets','static','docs','billing','account','signup','login','register','dashboard','root','localhost'])
 THEN 'business' ELSE s END
 FROM (SELECT trim(both '-' from left(regexp_replace(lower(coalesce(_name,'')) COLLATE "C",'[^a-z0-9]+','-','g'),48)) s) n
$$;

CREATE FUNCTION public.assign_business_subdomain() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE base text; candidate text; suffix integer:=1; prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 IF TG_OP='UPDATE' AND OLD.business_subdomain IS NOT NULL THEN
  IF NEW.business_subdomain IS DISTINCT FROM OLD.business_subdomain THEN RAISE EXCEPTION 'Business addresses are managed by the server';END IF;
  RETURN NEW;
 END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 -- Do not accept a browser-supplied address, including a conflicting reserved name.
 PERFORM pg_advisory_xact_lock(hashtextextended('afyadawa-business-subdomains',0));
 base:=public.business_subdomain_base(NEW.name);candidate:=base;
 WHILE EXISTS(SELECT 1 FROM public.pharmacies WHERE business_subdomain=candidate AND id<>NEW.id) LOOP
  suffix:=suffix+1;candidate:=base||'-'||suffix::text;
 END LOOP;
 NEW.business_subdomain:=candidate;PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN NEW;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
CREATE TRIGGER pharmacy_business_subdomain BEFORE INSERT OR UPDATE OF business_subdomain ON public.pharmacies
FOR EACH ROW EXECUTE FUNCTION public.assign_business_subdomain();

-- Assign existing businesses in a deterministic order without changing approval.
DO $$ DECLARE r record;BEGIN
 FOR r IN SELECT id FROM public.pharmacies WHERE business_subdomain IS NULL ORDER BY created_at,id LOOP
  UPDATE public.pharmacies SET business_subdomain=NULL WHERE id=r.id;
 END LOOP;
END $$;
ALTER TABLE public.pharmacies ALTER COLUMN business_subdomain SET NOT NULL;
ALTER TABLE public.pharmacies ADD CONSTRAINT pharmacy_business_subdomain_format CHECK(business_subdomain ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$');

-- Host-only sessions move between first-party origins with a short-lived,
-- single-use code. Never share authentication cookies across subdomains.
CREATE TABLE afyadawa_primary.business_login_transfers (
 token_hash text PRIMARY KEY, session_hash text NOT NULL REFERENCES afyadawa_primary.sessions(token_hash) ON DELETE CASCADE,
 pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL, consumed_at timestamptz
);
REVOKE ALL ON afyadawa_primary.business_login_transfers FROM PUBLIC;

