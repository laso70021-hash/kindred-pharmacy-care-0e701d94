CREATE OR REPLACE FUNCTION public.validate_business_profile_details() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE profile jsonb:=NEW.settings->'business_profile'; key text; value text; latitude text; longitude text;
BEGIN
 IF auth.uid() IS NOT NULL THEN PERFORM require_business_permission(NEW.id,NULL,'settings.manage',true); END IF;
 IF profile IS NULL THEN RETURN NEW; END IF;
 IF jsonb_typeof(profile)<>'object' THEN RAISE EXCEPTION 'Business profile details must be an object'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(profile) v WHERE jsonb_typeof(v.value) IS DISTINCT FROM 'string') THEN RAISE EXCEPTION 'Business profile fields must be text'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(profile) k(name) WHERE k.name<>ALL(ARRAY['website','whatsapp','instagram','facebook','landmarks','latitude','longitude'])) THEN RAISE EXCEPTION 'Unsupported business profile field'; END IF;
 FOREACH key IN ARRAY ARRAY['website','instagram','facebook'] LOOP
  value:=nullif(btrim(profile->>key),'');
  IF value IS NOT NULL THEN
   IF length(value)>2048 OR value ~ '[[:space:][:cntrl:]\\]' OR value !~* '^https?://[a-z0-9][a-z0-9.-]*(:[0-9]{1,5})?([/?#].*)?$' THEN RAISE EXCEPTION 'Use a full http or https link for % without spaces or credentials',key; END IF;
   IF key<>'website' AND value !~* ('^https?://([a-z0-9-]+\.)*'||key||'\.com([/?#]|$)') THEN RAISE EXCEPTION 'Use the correct social profile website for %',key; END IF;
  END IF;
 END LOOP;
 value:=nullif(btrim(profile->>'whatsapp'),'');
 IF value IS NOT NULL AND value !~ '^\+[1-9][0-9]{7,14}$' THEN RAISE EXCEPTION 'WhatsApp must include country code, for example +255712345678'; END IF;
 IF length(coalesce(profile->>'landmarks',''))>1000 THEN RAISE EXCEPTION 'Landmarks must be no more than 1000 characters'; END IF;
 latitude:=nullif(btrim(profile->>'latitude'),'');longitude:=nullif(btrim(profile->>'longitude'),'');
 IF (latitude IS NULL)<>(longitude IS NULL) THEN RAISE EXCEPTION 'Enter both latitude and longitude or leave both blank'; END IF;
 IF latitude IS NOT NULL THEN
  IF length(latitude)>32 OR length(longitude)>32 OR latitude !~ '^-?[0-9]+(\.[0-9]+)?$' OR longitude !~ '^-?[0-9]+(\.[0-9]+)?$' THEN RAISE EXCEPTION 'Invalid coordinates'; END IF;
  IF latitude::numeric NOT BETWEEN -90 AND 90 OR longitude::numeric NOT BETWEEN -180 AND 180 THEN RAISE EXCEPTION 'Coordinates are out of range'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_business_profile_details() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_business_profile_details BEFORE UPDATE OF settings ON public.pharmacies
FOR EACH ROW WHEN ((OLD.settings->'business_profile') IS DISTINCT FROM (NEW.settings->'business_profile')) EXECUTE FUNCTION public.validate_business_profile_details();

DO $patch$
DECLARE definition text; updated text;
BEGIN
 SELECT pg_get_functiondef('public.save_business_entry(uuid,text,jsonb,uuid)'::regprocedure) INTO definition;
 updated:=replace(definition,'v_cost numeric;','v_cost numeric; v_profile jsonb; v_key text;');
 updated:=replace(updated,'ELSIF _module=''settings'' THEN',
 'ELSIF _module=''settings'' THEN
  IF _id IS NOT NULL AND _id<>_pharmacy THEN RAISE EXCEPTION ''Profile belongs to another business''; END IF;
  SELECT coalesce(settings->''business_profile'',''{}''::jsonb) INTO v_profile FROM pharmacies WHERE id=_pharmacy;
  FOREACH v_key IN ARRAY ARRAY[''website'',''whatsapp'',''instagram'',''facebook'',''landmarks'',''latitude'',''longitude''] LOOP
   IF _row ? v_key THEN v_profile:=jsonb_set(v_profile,ARRAY[v_key],to_jsonb(coalesce(btrim(_row->>v_key),''''))); END IF;
  END LOOP;');
 updated:=replace(updated,'UPDATE pharmacies SET name=_row->>''name''',
 'UPDATE pharmacies SET settings=jsonb_set(coalesce(settings,''{}''::jsonb),''{business_profile}'',v_profile),name=_row->>''name''');
 IF updated=definition THEN RAISE EXCEPTION 'Profile save anchor changed'; END IF;
 EXECUTE updated;
 -- Contact/branding changes must not manufacture empty shift settings in an unconfigured business.
 SELECT pg_get_functiondef('public.preserve_business_time_history()'::regprocedure) INTO definition;
 updated:=replace(definition,'NEW.settings:=jsonb_set(NEW.settings,''{shifts}'',rules); IF rules',
 'IF OLD.settings ? ''shifts'' OR NEW.settings ? ''shifts'' THEN NEW.settings:=jsonb_set(NEW.settings,''{shifts}'',rules); END IF; IF rules');
 IF updated=definition THEN RAISE EXCEPTION 'Business time merge anchor changed'; END IF;
 EXECUTE updated;
END $patch$;
