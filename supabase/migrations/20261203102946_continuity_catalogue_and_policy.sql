CREATE FUNCTION public.continuity_source_catalogue(_user uuid,_pharmacy uuid,_branch uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE claims text:=current_setting('request.jwt.claims',true); result jsonb;
BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',_user,'role','authenticated')::text,true);
 PERFORM public.require_business_permission(_pharmacy,_branch,'sales.create',true);
 PERFORM public.require_business_permission(_pharmacy,_branch,'sales.payments',true);
 IF NOT public.can_access_branch(_pharmacy,_branch) THEN RAISE EXCEPTION 'Branch access denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'price',p.selling_price,
 'quantity',public.transfer_available_qty(p.id,_branch,NULL)) ORDER BY p.name),'[]') INTO result
 FROM public.products p WHERE p.pharmacy_id=_pharmacy AND p.is_active IS NOT FALSE;
 PERFORM set_config('request.jwt.claims',coalesce(claims,''),true);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.continuity_source_catalogue(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.continuity_source_catalogue(uuid,uuid,uuid) TO service_role;

-- Never issue certificates across a disallowed overnight boundary, or reserve
-- non-finite prices. Use the business's configured branch timezone.
DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('public.continuity_prepare()'::regprocedure) INTO definition;
 definition:=replace(definition,'policy jsonb;', 'policy jsonb; zone text;');
 definition:=replace(definition,'AND p.is_active IS NOT FALSE AND br.is_active', $text$AND p.selling_price>=0 AND p.selling_price<'Infinity'::numeric AND p.is_active IS NOT FALSE AND br.is_active$text$);
 definition:=replace(definition,'ph.subscription_ends_at FROM public.branches', 'ph.subscription_ends_at,ph.settings AS business_settings FROM public.branches');
 definition:=replace(definition,'IF until_time<=now() THEN CONTINUE; END IF;', $patch$
   zone:=coalesce(r.business_settings->'operations'->'branch_timezones'->>r.id::text,r.business_settings->'shifts'->>'timezone','Africa/Dar_es_Salaam');
   IF NOT coalesce((policy->>'allow_overnight')::boolean,true) THEN
    until_time:=least(until_time,(((clock_timestamp() AT TIME ZONE zone)::date+1)::timestamp AT TIME ZONE zone));
   END IF;
   IF until_time<=now() THEN CONTINUE; END IF;
 $patch$);
 EXECUTE definition;
END $$;
NOTIFY pgrst,'reload schema';

CREATE FUNCTION public.continuity_close_context(_actor uuid,_shift uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE s public.employee_shifts; claims text:=current_setting('request.jwt.claims',true); BEGIN
 PERFORM afyadawa_private.require_continuity_service();
 SELECT * INTO s FROM public.employee_shifts WHERE (_shift IS NOT NULL AND id=_shift) OR
  (_shift IS NULL AND user_id=_actor AND ended_at IS NULL) ORDER BY started_at DESC LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',_actor,'role','authenticated')::text,true);
 IF s.user_id<>_actor THEN PERFORM public.require_business_permission(s.pharmacy_id,s.branch_id,'shifts.manage',true); END IF;
 IF NOT public.can_access_branch(s.pharmacy_id,s.branch_id) THEN RAISE EXCEPTION 'Branch access denied' USING ERRCODE='42501'; END IF;
 IF s.branch_id IS NOT NULL THEN INSERT INTO afyadawa_private.continuity_pauses VALUES(s.user_id,s.branch_id) ON CONFLICT DO NOTHING; END IF;
 PERFORM set_config('request.jwt.claims',coalesce(claims,''),true);
 RETURN jsonb_build_object('userId',s.user_id,'branchId',s.branch_id);
END $$;
REVOKE ALL ON FUNCTION public.continuity_close_context(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.continuity_close_context(uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION afyadawa_private.guard_continuity_shift() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$ BEGIN
 IF ((NEW.ended_at IS NOT NULL AND OLD.ended_at IS NULL) OR (NEW.status='on_break' AND OLD.status<>'on_break')) AND EXISTS(
 SELECT 1 FROM afyadawa_private.continuity_certificates WHERE shift_id=OLD.id AND NOT closed) THEN
  RAISE EXCEPTION 'Reconcile outage sales before closing or pausing this shift. Use the shift screen while connected.' USING ERRCODE='PST03';
 END IF; RETURN NEW;
END $$;
