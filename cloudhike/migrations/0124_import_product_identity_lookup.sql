-- The receiving/import identity resolver must use the same cheap core filter
-- as the insert guard, before evaluating detailed medicine compatibility.
DO $$
DECLARE definition text;
 needle text:='AND afyadawa_private.product_compatible(to_jsonb(p),_row)';
BEGIN
 SELECT pg_get_functiondef('afyadawa_private.import_product_identity(uuid,jsonb)'::regprocedure) INTO definition;
 IF position('DECLARE matches uuid[];' IN definition)=0 OR position(needle IN definition)=0 THEN
   RAISE EXCEPTION 'Import product identity contract changed';
 END IF;
 definition:=replace(definition,'DECLARE matches uuid[];',
   'DECLARE matches uuid[]; lookup_core jsonb:=afyadawa_private.product_core(_row);');
 definition:=replace(definition,needle,'AND p.canonical_identity=lookup_core '||needle);
 EXECUTE definition;
END $$;
