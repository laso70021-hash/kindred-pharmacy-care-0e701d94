-- Stock templates need the same tenant catalogue cache as product templates.
-- Candidate IDs are only a search bound; all exact-name, identity ambiguity,
-- existing-batch and chosen-branch checks are retained.
DO $$
DECLARE definition text;
 cache_start text:='IF _kind=''products'' THEN
   SELECT coalesce(jsonb_object_agg(k,identities),''{}''::jsonb) INTO lookup_names';
 name_search text:='FROM products p WHERE pharmacy_id=_business AND lower(trim(p.name))=lower(v_name) AND(NOT EXISTS';
BEGIN
 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO definition;
 IF position(cache_start IN definition)=0 OR position(name_search IN definition)=0 THEN
   RAISE EXCEPTION 'Enterprise stock identity lookup contract changed';
 END IF;
 definition:=replace(definition,cache_start,'IF _kind IN (''products'',''stock'') THEN
   SELECT coalesce(jsonb_object_agg(k,identities),''{}''::jsonb) INTO lookup_names');
 definition:=replace(definition,name_search,
   'FROM products p WHERE pharmacy_id=_business AND p.id=ANY(ARRAY(SELECT value::uuid FROM jsonb_array_elements_text(lookup_names->lower(v_name)))) AND lower(trim(p.name))=lower(v_name) AND(NOT EXISTS');
 EXECUTE definition;
END $$;
