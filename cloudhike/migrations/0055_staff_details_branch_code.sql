-- The loop value and the branches column must resolve independently in PL/pgSQL.
DO $migration$
DECLARE
  routine regprocedure := 'afyadawa_auth_impl.source_fb6b10d0f3f2262e32d3(uuid,uuid,jsonb)'::regprocedure;
  definition text := pg_get_functiondef(routine);
BEGIN
  IF strpos(definition, 'b uuid; code text;') = 0 OR strpos(definition, 'FOR code IN') = 0
     OR strpos(definition, 'lower(branches.code)=lower(code)') = 0 THEN
    RAISE EXCEPTION 'Unexpected update_staff_details implementation';
  END IF;
  definition := replace(definition, 'b uuid; code text;', 'b uuid; v_branch_code text;');
  definition := replace(definition, 'FOR code IN', 'FOR v_branch_code IN');
  EXECUTE replace(definition, 'lower(branches.code)=lower(code)', 'lower(branches.code)=lower(v_branch_code)');
END
$migration$;
