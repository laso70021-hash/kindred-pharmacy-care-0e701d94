-- Suppliers can retain owner-reviewed prescription documents; this grants no dispensing rights.
CREATE FUNCTION public.require_covlo_document_permission(_pharmacy uuid,_branch uuid,_kind text)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF _kind='inventory' THEN PERFORM require_business_permission(_pharmacy,_branch,'products.import',true);
 ELSIF _kind='prescription' AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier') THEN
  IF NOT (is_platform_admin() OR is_pharmacy_owner(_pharmacy)) OR NOT can_access_branch(_pharmacy,_branch) THEN RAISE EXCEPTION 'Supplier prescription capture is restricted to the business owner' USING ERRCODE='42501'; END IF;
  PERFORM require_business_permission(_pharmacy,_branch,'documents.create',true);
 ELSIF _kind='prescription' THEN PERFORM require_business_permission(_pharmacy,_branch,'prescriptions.create',true);
 ELSE RAISE EXCEPTION 'Unsupported document purpose'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.require_covlo_document_permission(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.require_covlo_document_permission(uuid,uuid,text) TO authenticated;

DO $$ DECLARE item record; definition text; needle text; replacement text; BEGIN
 FOR item IN SELECT * FROM (VALUES
 ('public.create_covlo_document_review(uuid,uuid,text,text,text,integer,integer,uuid)','_pharmacy','_branch','_kind'),
 ('public.save_covlo_document_chunk(uuid,integer,text,jsonb,integer)','r.pharmacy_id','r.branch_id','r.kind'),
 ('public.commit_covlo_document_review(uuid,integer,jsonb,jsonb,integer,boolean,boolean,boolean)','d.pharmacy_id','d.branch_id','d.kind')) v(signature,pid,bid,kind) LOOP
  definition:=pg_get_functiondef(item.signature::regprocedure);
  needle:='PERFORM require_business_permission('||item.pid||','||item.bid||',CASE '||item.kind||' WHEN ''inventory'' THEN ''products.import'' '||CASE WHEN item.kind='_kind' THEN 'WHEN ''prescription'' THEN ''prescriptions.create'' ELSE '''' ' ELSE 'ELSE ''prescriptions.create'' ' END||'END,true);';
  replacement:='PERFORM require_covlo_document_permission('||item.pid||','||item.bid||','||item.kind||');';
  IF position(needle IN definition)=0 THEN RAISE EXCEPTION 'Review document authorization contract: %',item.signature; END IF;
  EXECUTE replace(definition,needle,replacement);
 END LOOP;
END $$;

CREATE FUNCTION public.list_supplier_prescription_ledger(_pharmacy uuid,_branch uuid DEFAULT NULL,_from integer DEFAULT 0,_to integer DEFAULT 99)
RETURNS SETOF public.prescriptions LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier') OR NOT (is_platform_admin() OR is_pharmacy_owner(_pharmacy)) OR NOT can_access_branch(_pharmacy,_branch) THEN RAISE EXCEPTION 'Prescription ledger access denied' USING ERRCODE='42501'; END IF;
 PERFORM require_business_permission(_pharmacy,_branch,'documents.view',false);
 IF _from IS NULL OR _to IS NULL OR _from<0 OR _to<_from OR _to-_from>999 THEN RAISE EXCEPTION 'Invalid ledger range'; END IF;
 RETURN QUERY SELECT * FROM prescriptions WHERE pharmacy_id=_pharmacy AND (_branch IS NULL OR branch_id=_branch) ORDER BY created_at DESC,id LIMIT (_to-_from+1) OFFSET _from;
END $$;
REVOKE ALL ON FUNCTION public.list_supplier_prescription_ledger(uuid,uuid,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.list_supplier_prescription_ledger(uuid,uuid,integer,integer) TO authenticated;
NOTIFY pgrst,'reload schema';
