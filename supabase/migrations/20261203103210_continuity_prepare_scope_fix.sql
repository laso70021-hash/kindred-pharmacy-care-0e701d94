DO $$ DECLARE definition text; allocation text; start_pos integer; end_pos integer; BEGIN
 SELECT pg_get_functiondef('public.continuity_prepare()'::regprocedure) INTO definition;
 definition:=replace(definition,'''branch'',b.name,''branch_code'',b.code','''branch'',report_branch.name,''branch_code'',report_branch.code');
 definition:=replace(definition,'JOIN public.branches b ON b.id=x.branch_id','JOIN public.branches report_branch ON report_branch.id=x.branch_id');
 start_pos:=position(' -- Row locks' IN definition);
 end_pos:=position(' FOR u IN SELECT id FROM auth.users' IN definition);
 IF start_pos=0 OR end_pos<=start_pos THEN RAISE EXCEPTION 'Unexpected continuity preparation structure'; END IF;
 allocation:=substring(definition FROM start_pos FOR end_pos-start_pos);
 definition:=overlay(definition PLACING '' FROM start_pos FOR end_pos-start_pos);
 allocation:=replace(allocation,'AND public.pharmacy_is_current(ph.id) ORDER BY',
  'AND public.pharmacy_is_current(ph.id) AND EXISTS(SELECT 1 FROM afyadawa_private.continuity_certificates c WHERE c.branch_id=ib.branch_id AND NOT c.closed AND c.valid_until>now()) ORDER BY');
 definition:=replace(definition,' PERFORM set_config(''request.jwt.claims'',coalesce(claims,''''),true);',allocation||chr(10)||' PERFORM set_config(''request.jwt.claims'',coalesce(claims,''''),true);');
 definition:=replace(definition,'IF NOT coalesce((policy->>''allow_overnight'')::boolean,true) THEN',
  'IF NOT coalesce((policy->>''allow_overnight'')::boolean,true) THEN IF s.id IS NOT NULL AND (s.started_at AT TIME ZONE zone)::date<>(clock_timestamp() AT TIME ZONE zone)::date THEN CONTINUE; END IF;');
 EXECUTE definition;
END $$;

-- A cost correction does not spend reserved units. Reconciliation uses the
-- verified cost frozen in the reservation, rather than a later batch edit.
DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('afyadawa_private.guard_continuity_stock()'::regprocedure) INTO definition;
 definition:=replace(definition,'NEW.expiry_date,NEW.cost_per_unit','NEW.expiry_date');
 definition:=replace(definition,'OLD.expiry_date,OLD.cost_per_unit','OLD.expiry_date');
 EXECUTE definition;
 SELECT pg_get_functiondef('public.continuity_settle(uuid,uuid,uuid,uuid,jsonb,timestamptz,uuid,jsonb)'::regprocedure) INTO definition;
 definition:=replace(definition,
 'VALUES(_id,reserved.product_id,reserved.batch_id,(allocation->>''quantity'')::int,reserved.unit_price,amount,_captured_at);',
 'VALUES(_id,reserved.product_id,reserved.batch_id,(allocation->>''quantity'')::int,reserved.unit_price,amount,_captured_at);'||chr(10)||
 ' UPDATE public.sale_items SET report_unit_cost=reserved.unit_cost,report_product_name=reserved.product_name WHERE sale_id=_id AND product_id=reserved.product_id AND batch_id=reserved.batch_id;');
 EXECUTE definition;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.guard_continuity_stock(),afyadawa_private.guard_continuity_shift() FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';
