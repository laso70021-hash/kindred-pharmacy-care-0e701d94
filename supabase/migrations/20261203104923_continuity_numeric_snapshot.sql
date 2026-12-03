DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('public.continuity_prepare()'::regprocedure) INTO definition;
 definition:=replace(definition,'jsonb_agg(to_jsonb(x)) FROM afyadawa_private.continuity_reservations',
  'jsonb_agg(to_jsonb(x)||jsonb_build_object(''unit_price'',x.unit_price::text,''unit_cost'',x.unit_cost::text)) FROM afyadawa_private.continuity_reservations');
 EXECUTE definition;
 SELECT pg_get_functiondef('public.continuity_source_sale(uuid,uuid,uuid,uuid,jsonb,timestamptz)'::regprocedure) INTO definition;
 definition:=replace(definition,' RETURN result;', $patch$
 IF result->>'status' IS DISTINCT FROM 'rejected' THEN
  SELECT result||jsonb_build_object('backend','supabase','invoice',s.invoice_number,'total',s.total::text)
  INTO result FROM public.sales s WHERE s.id=(result->>'id')::uuid;
 END IF;
 RETURN result;
 $patch$);
 definition:=replace(definition,'IF NOT EXISTS(SELECT 1 FROM auth.users WHERE',
  'IF EXISTS(SELECT 1 FROM public.account_onboarding WHERE user_id=_user AND password_required) OR NOT EXISTS(SELECT 1 FROM auth.users WHERE');
 EXECUTE definition;
END $$;
NOTIFY pgrst,'reload schema';
