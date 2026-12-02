-- Reading a saved report is read-only. Backfill/retry writes follow existing plan permissions.
DO $$
DECLARE definition text; marker text:=E' IF r.shift_id IS NULL OR (_retry AND r.status=''failed'') THEN';
BEGIN
 SELECT pg_get_functiondef('public.end_shift_sales_report(uuid,boolean)'::regprocedure) INTO definition;
 IF position('require_business_permission' IN definition)=0 THEN
  IF position(marker IN definition)=0 THEN RAISE EXCEPTION 'Unexpected shift sales report implementation'; END IF;
  definition:=replace(definition,marker,marker||E'\n  PERFORM public.require_business_permission(s.pharmacy_id,s.branch_id,''reports.finance'',true);');
  EXECUTE definition;
 END IF;
END $$;
