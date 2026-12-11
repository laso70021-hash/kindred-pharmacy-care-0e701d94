-- Accumulate row objects without copying the entire JSON document for every row.
-- Keep the same validation, permission checks, output contract and atomic save path.
DO $$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO definition;
 IF position('out_rows jsonb:=''[]''' IN definition)=0
    OR position('out_rows:=out_rows||jsonb_build_array(jsonb_build_object(' IN definition)=0
    OR position('jsonb_array_elements(out_rows)x' IN definition)=0 THEN
   RAISE EXCEPTION 'Enterprise preview accumulator contract changed';
 END IF;
 definition:=replace(definition,'out_rows jsonb:=''[]''','out_rows jsonb[]:=''{}''');
 definition:=replace(definition,'out_rows:=out_rows||jsonb_build_array(jsonb_build_object(','out_rows:=array_append(out_rows,jsonb_build_object(');
 definition:=replace(definition,'''rows'',out_rows,','''rows'',to_jsonb(out_rows),');
 definition:=replace(definition,'jsonb_array_elements(out_rows)x','unnest(out_rows)x');
 EXECUTE definition;
END $$;
