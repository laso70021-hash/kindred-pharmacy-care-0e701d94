-- A compact Add Product form must never replace an existing product's hidden
-- prices with its new-catalogue defaults. Retries use the same generated SKU.
DO $$ DECLARE d text; needle text;
BEGIN
 d:=pg_get_functiondef('afyadawa_auth_impl.source_b7f4b280b6c8bb6a91db(uuid,text,jsonb,uuid)'::regprocedure);
 needle:='v_id:=afyadawa_private.import_product_identity(_pharmacy,_row);';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Review catalogue identity boundary'; END IF;
 d:=replace(d,needle,needle||$guard$
   IF v_id IS NOT NULL AND _row->>'catalogue_only'='true' THEN
     IF EXISTS(SELECT 1 FROM products WHERE id=v_id AND pharmacy_id=_pharmacy
       AND lower(trim(sku))=lower(trim(_row->>'sku'))
       AND product_type=coalesce(nullif(_row->>'product_type',''),product_type)) THEN
       RETURN v_id;
     END IF;
     RAISE EXCEPTION 'This product already exists. Edit its existing catalogue record';
   END IF;$guard$);
 EXECUTE d;
END $$;
