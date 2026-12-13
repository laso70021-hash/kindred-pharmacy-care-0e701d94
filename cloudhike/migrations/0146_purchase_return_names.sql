-- Resolve only the actors of returns already scoped by the purchasing snapshot.
DO $migration$
DECLARE
  definition text := pg_get_functiondef('public.supplier_purchasing_snapshot(uuid,uuid)'::regprocedure);
  target text := 'SELECT rt.*,p.name product_name';
BEGIN
  IF position(target IN definition) = 0 OR position('requested_by_name' IN definition) > 0 THEN
    RAISE EXCEPTION 'Review purchase return projection before applying actor names';
  END IF;
  EXECUTE replace(definition, target, $projection$SELECT rt.*,
    (SELECT nullif(trim(actor.full_name),'') FROM public.profiles actor WHERE actor.id=rt.requested_by) requested_by_name,
    (SELECT nullif(trim(actor.full_name),'') FROM public.profiles actor WHERE actor.id=rt.reviewed_by) reviewed_by_name,
    p.name product_name$projection$);
END $migration$;
