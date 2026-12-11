-- Normalize the incoming identity once per lookup, rather than once per
-- candidate row. The compatibility predicate is still evaluated for matches.
DO $$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('afyadawa_private.match_product(uuid,jsonb,uuid)'::regprocedure) INTO definition;
 IF position('DECLARE matches uuid[];' IN definition)=0
    OR position('p.canonical_identity=afyadawa_private.product_core(_row)' IN definition)=0 THEN
   RAISE EXCEPTION 'Canonical product lookup contract changed';
 END IF;
 definition:=replace(definition,'DECLARE matches uuid[];',
   'DECLARE matches uuid[]; lookup_core jsonb:=afyadawa_private.product_core(_row);');
 definition:=replace(definition,'p.canonical_identity=afyadawa_private.product_core(_row)','p.canonical_identity=lookup_core');
 EXECUTE definition;
END $$;
