-- Catalogue type is explicit; old rows retain their inventory behavior.
ALTER TABLE public.products ADD COLUMN product_type text NOT NULL DEFAULT 'Stockable'
  CHECK (product_type IN ('Stockable','Service'));

CREATE FUNCTION afyadawa_private.guard_product_type() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.product_type='Service' AND (TG_OP='INSERT' OR OLD.product_type IS DISTINCT FROM NEW.product_type)
    AND EXISTS(SELECT 1 FROM public.inventory_batches WHERE product_id=NEW.id) THEN
   RAISE EXCEPTION 'Products with batch or stock history must stay Stockable';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.guard_product_type() FROM PUBLIC;
CREATE TRIGGER products_type_guard BEFORE INSERT OR UPDATE OF product_type ON public.products
FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_product_type();

CREATE FUNCTION afyadawa_private.guard_service_stock() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE kind text;
BEGIN
 -- Serialize catalogue conversion with concurrent receipts and transfers.
 SELECT product_type INTO kind FROM public.products WHERE id=NEW.product_id FOR SHARE;
 IF kind='Service' THEN RAISE EXCEPTION 'Service items do not hold physical stock'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.guard_service_stock() FROM PUBLIC;
CREATE TRIGGER inventory_service_guard BEFORE INSERT OR UPDATE OF product_id ON public.inventory_batches
FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_service_stock();

-- Extend the canonical transactional entry path, retaining permission, tenant,
-- branch, identity, image and stock checks added by previous migrations.
DO $$ DECLARE d text; needle text; replacement text;
BEGIN
 d:=pg_get_functiondef('afyadawa_auth_impl.source_b7f4b280b6c8bb6a91db(uuid,text,jsonb,uuid)'::regprocedure);
 needle:='category_id,supplier_id,is_active,image_url)';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Review product insertion contract'; END IF;
 d:=replace(d,needle,'category_id,supplier_id,is_active,image_url,product_type)');
 needle:='v_image) RETURNING id INTO v_id;';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Review product values contract'; END IF;
 d:=replace(d,needle,'v_image,coalesce(nullif(_row->>''product_type'',''''),''Stockable'')) RETURNING id INTO v_id;');
 needle:='image_url=coalesce(v_image,image_url),updated_at=now()';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Review product update contract'; END IF;
 d:=replace(d,needle,'image_url=coalesce(v_image,image_url),product_type=coalesce(nullif(_row->>''product_type'',''''),products.product_type),updated_at=now()');
 needle:='v_id:=afyadawa_private.import_product_identity(_pharmacy,_row);';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Review product identity boundary'; END IF;
 d:=replace(d,needle,needle||$guard$
   IF v_id IS NOT NULL AND _row ? 'product_type'
     AND EXISTS(SELECT 1 FROM products WHERE id=v_id AND product_type IS DISTINCT FROM _row->>'product_type') THEN
     RAISE EXCEPTION 'Existing product has a different Type. Edit that product explicitly or use a different name';
   END IF;$guard$);
 needle:='IF v_category IS NULL OR (SELECT count(*) FROM categories WHERE pharmacy_id=_pharmacy AND lower(name)=lower(_row->>''category_name''))<>1';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Review category lookup contract'; END IF;
 replacement:=$category$
   -- Only the three standard supplier categories are created implicitly.
   -- Arbitrary and ambiguous categories still require the existing workflow.
   IF v_category IS NULL AND _row ? 'product_type' AND upper(trim(_row->>'category_name')) IN ('COSMETICS','MEDICINES','NON PHARMACEUTICALS') THEN
     INSERT INTO categories(pharmacy_id,name,slug,is_active)
     VALUES(_pharmacy,trim(_row->>'category_name'),'supplier-'||md5(_pharmacy::text||lower(trim(_row->>'category_name'))),true)
     RETURNING id INTO v_category;
   END IF;
   $category$||needle;
 d:=replace(d,needle,replacement);
 EXECUTE d;

 d:=pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure);
 needle:=$old$IF coalesce(nullif(r->>'Type',''),'Stockable')<>'Stockable' THEN RAISE EXCEPTION 'Type must be Stockable for inventory products';END IF;$old$;
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Review custom product Type validation'; END IF;
 d:=replace(d,needle,$new$IF coalesce(nullif(r->>'Type',''),'Stockable') NOT IN ('Stockable','Service') THEN RAISE EXCEPTION 'Type must be Stockable or Service';END IF;$new$);
 needle:=$old$'category',trim(r->>'Category')$old$;
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Review custom product preview contract'; END IF;
 d:=replace(d,needle,$new$'product_type',coalesce(nullif(r->>'Type',''),'Stockable'),'category',trim(r->>'Category')$new$);
 needle:=$old$coalesce((lookup_categories->>lower(trim(r->>'Category')))::integer,0)<>1$old$;
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Review custom category validation'; END IF;
 d:=replace(d,needle,needle||$new$ AND NOT(coalesce((lookup_categories->>lower(trim(r->>'Category')))::integer,0)=0 AND upper(trim(r->>'Category')) IN ('COSMETICS','MEDICINES','NON PHARMACEUTICALS'))$new$);
 needle:=$old$jsonb_build_object('name',p.name,'sku',p.sku)$old$;
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Review custom product cache'; END IF;
 d:=replace(d,needle,$new$jsonb_build_object('name',p.name,'sku',p.sku,'product_type',p.product_type)$new$);
 needle:='identity_key:=CASE WHEN _kind=';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Review custom row validation boundary'; END IF;
 d:=replace(d,needle,$new$
   IF _kind='stock' AND coalesce(lookup_products->pid::text->>'product_type','Stockable')='Service' THEN
     RAISE EXCEPTION 'Service items do not hold physical stock';
   END IF;
   IF _kind='products' AND r->>'Type'='Service' AND lookup_membership ? pid::text THEN
     RAISE EXCEPTION 'Products with batch or stock history must stay Stockable';
   END IF;
   $new$||needle);
 EXECUTE d;
 d:=pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure);
 needle:=$old$'min_stock_level',r->>'min_stock','unit_of_measurement'$old$;
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Review custom product save contract'; END IF;
 EXECUTE replace(d,needle,$new$'product_type',coalesce(r->>'product_type','Stockable'),'min_stock_level',r->>'min_stock','unit_of_measurement'$new$);
END $$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'='enterprise_commit_import' THEN
 jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
 FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
