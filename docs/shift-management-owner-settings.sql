-- Existing settings.manage permits other business settings; shift rules remain owner-controlled.
CREATE OR REPLACE FUNCTION public.protect_owner_shift_rules() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.settings->'shifts' IS DISTINCT FROM OLD.settings->'shifts' AND auth.uid() IS NOT NULL AND NOT is_pharmacy_owner(OLD.id) THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Only the business owner can change shift rules and operating hours';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.protect_owner_shift_rules() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER protect_owner_shift_rules BEFORE UPDATE OF settings ON public.pharmacies FOR EACH ROW EXECUTE FUNCTION public.protect_owner_shift_rules();
