CREATE OR REPLACE FUNCTION public.blind_handover_candidates(_shift uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts;
BEGIN SELECT * INTO s FROM employee_shifts WHERE id=_shift AND user_id=auth.uid() AND ended_at IS NULL;
 IF s.id IS NULL OR NOT user_belongs_to_pharmacy(s.pharmacy_id) OR (s.branch_id IS NOT NULL AND NOT can_access_branch(s.pharmacy_id,s.branch_id)) THEN RAISE EXCEPTION 'Own assigned open shift required'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',c.id,'full_name',c.name)),'[]'::jsonb) FROM (
 SELECT m.user_id id,coalesce(p.full_name,'Team member') name FROM pharmacy_memberships m JOIN profiles p ON p.id=m.user_id WHERE m.pharmacy_id=s.pharmacy_id AND m.user_id<>auth.uid() AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
 AND CASE WHEN cardinality(m.branch_ids)>0 THEN s.branch_id=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN m.branch_id=s.branch_id ELSE true END
 UNION SELECT p.owner_id,coalesce(pr.full_name,'Business owner') FROM pharmacies p JOIN profiles pr ON pr.id=p.owner_id WHERE p.id=s.pharmacy_id AND p.owner_id<>auth.uid()) c);
END $$;
REVOKE ALL ON FUNCTION public.blind_handover_candidates(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.blind_handover_candidates(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
