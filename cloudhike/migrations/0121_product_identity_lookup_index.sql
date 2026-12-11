-- Index the existing canonical identity. Compatibility rules and branch gates remain intact.
CREATE FUNCTION afyadawa_private.product_identity_core(_name text,_strength text,_unit text)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=public,pg_temp AS $$
 SELECT afyadawa_private.product_core(jsonb_build_object('name',_name,'strength',_strength,'unit_of_measurement',_unit))
$$;
REVOKE ALL ON FUNCTION afyadawa_private.product_identity_core(text,text,text) FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.products p WHERE afyadawa_private.product_identity_core(p.name,p.strength,p.unit_of_measurement)
   IS DISTINCT FROM afyadawa_private.product_core(to_jsonb(p))) THEN
   RAISE EXCEPTION 'Canonical identity index does not match existing products';
 END IF;
END $$;
CREATE INDEX products_core_identity_lookup ON public.products
 (pharmacy_id,afyadawa_private.product_identity_core(name,strength,unit_of_measurement)) WHERE merged_into IS NULL;
DO $$
DECLARE definition text;
 needle text:='AND afyadawa_private.product_compatible(to_jsonb(p),_row)';
BEGIN
 SELECT pg_get_functiondef('afyadawa_private.match_product(uuid,jsonb,uuid)'::regprocedure) INTO definition;
 IF position(needle IN definition)=0 THEN RAISE EXCEPTION 'Canonical product matching contract changed';END IF;
 definition:=replace(definition,needle,
   'AND afyadawa_private.product_identity_core(p.name,p.strength,p.unit_of_measurement)=afyadawa_private.product_core(_row) '||needle);
 EXECUTE definition;
END $$;
