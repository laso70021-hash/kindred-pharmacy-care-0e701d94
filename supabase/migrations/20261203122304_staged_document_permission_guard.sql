-- Older staged-review RPCs must honor revoked granular permissions too.
CREATE OR REPLACE FUNCTION public.datamap_document_allowed(_review uuid,_write boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM covlo_document_reviews d WHERE d.id=_review AND d.session_id IS NOT NULL AND d.user_id=auth.uid()
 AND (public.document_action_access(d.pharmacy_id,d.branch_id,'view')->>'allowed')::boolean
 AND (NOT _write OR (public.document_action_access(d.pharmacy_id,d.branch_id,'edit')->>'allowed')::boolean)
 AND (NOT _write OR d.working->>'target'<>'inventory' OR (public.document_action_access(d.pharmacy_id,d.branch_id,'import')->>'allowed')::boolean)
 AND datamap_allowed(d.pharmacy_id,d.branch_id,d.working->>'target',_write)
 AND NOT EXISTS(SELECT 1 FROM datamap_versions v WHERE v.review_id=d.id AND
 (NOT datamap_allowed(d.pharmacy_id,d.branch_id,v.snapshot->>'target',_write)
 OR (_write AND v.snapshot->>'target'='inventory' AND NOT (public.document_action_access(d.pharmacy_id,d.branch_id,'import')->>'allowed')::boolean))));
$$;
REVOKE ALL ON FUNCTION public.datamap_document_allowed(uuid,boolean) FROM anon,PUBLIC;
GRANT EXECUTE ON FUNCTION public.datamap_document_allowed(uuid,boolean) TO authenticated,service_role;
NOTIFY pgrst,'reload schema';
