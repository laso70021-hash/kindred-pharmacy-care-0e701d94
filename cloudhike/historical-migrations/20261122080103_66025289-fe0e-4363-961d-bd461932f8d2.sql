DO $$ DECLARE src text; BEGIN
  SELECT pg_get_functiondef('public.receive_stock_transfer(uuid,jsonb,text)'::regprocedure) INTO src;
  src := replace(src, $q$IF NOT public.can_write_pharmacy(_t.pharmacy_id, ARRAY['manager','inventory_manager','pharmacist']::user_role[]) OR NOT public.can_access_branch(_t.pharmacy_id, _t.to_branch_id) THEN$q$,
    $q$IF NOT public.can_write_pharmacy(_t.pharmacy_id, ARRAY['manager','inventory_manager','pharmacist','cashier','accountant']::user_role[]) OR NOT public.can_access_branch(_t.pharmacy_id, _t.to_branch_id) THEN$q$);
  EXECUTE src;
END $$;