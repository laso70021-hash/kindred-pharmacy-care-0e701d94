-- RLS cannot use a non-leakproof expression as an index condition. Store the
-- same server-computed identity so the ordinary JSON equality index is usable.
ALTER TABLE public.products ADD COLUMN canonical_identity jsonb
 GENERATED ALWAYS AS (afyadawa_private.product_identity_core(name,strength,unit_of_measurement)) STORED;
CREATE INDEX products_canonical_identity_idx ON public.products(pharmacy_id,canonical_identity) WHERE merged_into IS NULL;
DROP INDEX public.products_core_identity_lookup;
DO $$
DECLARE definition text;
 needle text:='afyadawa_private.product_identity_core(p.name,p.strength,p.unit_of_measurement)=afyadawa_private.product_core(_row)';
BEGIN
 SELECT pg_get_functiondef('afyadawa_private.match_product(uuid,jsonb,uuid)'::regprocedure) INTO definition;
 IF position(needle IN definition)=0 THEN RAISE EXCEPTION 'Canonical product index predicate changed';END IF;
 definition:=replace(definition,needle,'p.canonical_identity=afyadawa_private.product_core(_row)');
 EXECUTE definition;
END $$;
