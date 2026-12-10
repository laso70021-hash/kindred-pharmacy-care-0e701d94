-- Branch stock is not an organization catalogue. Preserve every existing row:
-- legacy PH-/numeric pairs in different branches are not duplicate physical stock.
CREATE FUNCTION afyadawa_private.import_product_identity(_pharmacy uuid,_row jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE matches uuid[]; scoped uuid[]; target_branch uuid; code text:=lower(trim(coalesce(_row->>'sku',''))); normalized text;
BEGIN
 IF nullif(trim(_row->>'branch_code'),'') IS NOT NULL THEN
  SELECT id INTO target_branch FROM branches WHERE pharmacy_id=_pharmacy AND lower(trim(branches.code))=lower(trim(_row->>'branch_code')) AND is_active;
  IF target_branch IS NULL OR NOT can_access_branch(_pharmacy,target_branch) THEN RAISE EXCEPTION 'Choose an authorized receiving branch' USING ERRCODE='42501';END IF;
 END IF;
 IF code<>'' THEN
  SELECT array_agg(DISTINCT afyadawa_private.canonical_product(p.id)) INTO matches FROM products p
  WHERE p.pharmacy_id=_pharmacy AND lower(trim(p.sku))=code;
  IF matches IS NULL THEN SELECT array_agg(DISTINCT product_id) INTO matches FROM afyadawa_private.product_identifiers WHERE pharmacy_id=_pharmacy AND identifier=code;END IF;
  IF cardinality(matches)=1 THEN
   IF NOT EXISTS(SELECT 1 FROM products p WHERE p.id=matches[1] AND p.pharmacy_id=_pharmacy AND afyadawa_private.product_compatible(to_jsonb(p),_row)) THEN RAISE EXCEPTION 'SKU already belongs to a different medicine, strength or unit. Review the import';END IF;
   IF target_branch IS NOT NULL AND NOT EXISTS(SELECT 1 FROM inventory_batches WHERE product_id=matches[1] AND branch_id=target_branch AND pharmacy_id=_pharmacy)
    AND EXISTS(SELECT 1 FROM products p JOIN inventory_batches b ON b.product_id=p.id WHERE p.pharmacy_id=_pharmacy AND p.merged_into IS NULL AND b.branch_id=target_branch AND afyadawa_private.product_compatible(to_jsonb(p),_row))
   THEN RAISE EXCEPTION 'This branch already has this medicine under another SKU. Use the existing branch SKU';END IF;
   RETURN matches[1];
  ELSIF cardinality(matches)>1 THEN RAISE EXCEPTION 'Ambiguous SKU. Review existing product identities';END IF;
 END IF;
 -- Only the established numeric PH- prefix is an alias. Never strip arbitrary SKU prefixes.
 normalized:=regexp_replace(code,'^ph-([0-9]+)$','\1');
 IF code<>'' THEN
  SELECT array_agg(p.id ORDER BY p.id) INTO matches FROM products p WHERE p.pharmacy_id=_pharmacy AND p.merged_into IS NULL
   AND regexp_replace(lower(trim(p.sku)),'^ph-([0-9]+)$','\1')=normalized
   AND afyadawa_private.product_compatible(to_jsonb(p),_row);
 END IF;
 IF matches IS NULL THEN
  SELECT array_agg(p.id ORDER BY p.id) INTO matches FROM products p WHERE p.pharmacy_id=_pharmacy AND p.merged_into IS NULL AND afyadawa_private.product_compatible(to_jsonb(p),_row);
 END IF;
 IF target_branch IS NOT NULL THEN
  SELECT array_agg(p.id ORDER BY p.id) INTO scoped FROM products p WHERE p.id=ANY(matches) AND EXISTS(SELECT 1 FROM inventory_batches b WHERE b.product_id=p.id AND b.pharmacy_id=_pharmacy AND b.branch_id=target_branch);
  IF cardinality(scoped)=1 THEN RETURN scoped[1];ELSIF cardinality(scoped)>1 THEN RAISE EXCEPTION 'Multiple product identities in this branch. Review the import before adding stock';END IF;
 END IF;
 IF cardinality(matches)>1 THEN RAISE EXCEPTION 'Multiple catalogue identities. Use the exact existing branch SKU';END IF;
 RETURN matches[1];
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.import_product_identity(uuid,jsonb) FROM PUBLIC;

DO $$ DECLARE definition text;needle text;BEGIN
 definition:=pg_get_functiondef('public.workspace_products(uuid,uuid[],boolean,integer,integer)'::regprocedure);
 needle:=' OR NOT EXISTS(SELECT 1 FROM inventory_batches existing_batch WHERE existing_batch.product_id=p.id AND existing_batch.pharmacy_id=_pharmacy)';
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Review branch inventory implementation';END IF;
 EXECUTE replace(definition,needle,'');
 definition:=pg_get_functiondef('afyadawa_auth_impl.source_b7f4b280b6c8bb6a91db(uuid,text,jsonb,uuid)'::regprocedure);
 needle:='v_id:=afyadawa_private.match_product(_pharmacy,_row);';
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Review import identity implementation';END IF;
 definition:=replace(definition,needle,'v_id:=afyadawa_private.import_product_identity(_pharmacy,_row);');
 needle:='IF v_quantity>0 THEN'||chr(10)||'   INSERT INTO inventory_batches';
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Review opening-stock insertion boundary';END IF;
 definition:=replace(definition,needle,$guard$IF v_quantity>0 THEN
   IF EXISTS(SELECT 1 FROM inventory_batches b JOIN products p ON p.id=b.product_id
    WHERE b.pharmacy_id=_pharmacy AND b.branch_id=v_branch AND lower(trim(b.batch_number))=lower(trim(_row->>'batch_number'))
    AND (afyadawa_private.canonical_product(p.id)=v_id OR (afyadawa_private.product_compatible(to_jsonb(p),_row)
     AND regexp_replace(lower(trim(p.sku)),'^ph-([0-9]+)$','\1')=regexp_replace(lower(trim(_row->>'sku')),'^ph-([0-9]+)$','\1'))))
   THEN RAISE EXCEPTION 'Opening-stock batch already exists in this branch. Review or correct the recorded batch; do not import it again';END IF;
   INSERT INTO inventory_batches$guard$);
 EXECUTE definition;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'schema'='public' AND f->>'name'='workspace_products' THEN f||jsonb_build_object('definition',pg_get_functiondef('public.workspace_products(uuid,uuid[],boolean,integer,integer)'::regprocedure)) ELSE f END) FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
