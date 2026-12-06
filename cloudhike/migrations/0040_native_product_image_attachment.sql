-- Product-photo updates use a transactional RPC, like other product mutations.
CREATE FUNCTION public.attach_product_image(_pharmacy uuid,_product uuid,_path text,_if_missing boolean DEFAULT false)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE p products; prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 IF auth.uid() IS NULL OR NOT has_any_business_permission(_pharmacy,'products.edit',true) THEN RAISE EXCEPTION 'Product editing permission required' USING errcode='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO p FROM products WHERE id=_product AND pharmacy_id=_pharmacy FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Product not found'; END IF;
 IF _path IS NULL OR split_part(_path,'/',1)<>_pharmacy::text OR NOT EXISTS(SELECT 1 FROM afyadawa_primary.file_links WHERE bucket='product-images' AND path=_path AND owner_id=auth.uid()) THEN RAISE EXCEPTION 'Upload your own product photo for this business first' USING errcode='42501'; END IF;
 IF _if_missing AND nullif(p.image_url,'') IS NOT NULL THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN false; END IF;
 UPDATE products SET image_url=_path WHERE id=_product AND pharmacy_id=_pharmacy;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN true;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.attach_product_image(uuid,uuid,text,boolean) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated','service_role'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='attach_product_image')) WHERE singleton;
