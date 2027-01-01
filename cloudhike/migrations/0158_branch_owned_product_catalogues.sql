-- Give each pharmacy branch independent product records while retaining the
-- existing stock, sale, receiving and audit rows against that branch's copy.
ALTER TABLE public.products ADD COLUMN branch_id uuid;
ALTER TABLE public.branches ADD CONSTRAINT branches_business_branch_key UNIQUE(pharmacy_id,id);
ALTER TABLE public.products ADD CONSTRAINT products_branch_business_fkey
  FOREIGN KEY(pharmacy_id,branch_id) REFERENCES public.branches(pharmacy_id,id);

DO $$ DECLARE d text; old text; new text; BEGIN
 SELECT pg_get_functiondef('afyadawa_private.guard_continuity_stock()'::regprocedure) INTO d;
 old:='DECLARE reserved integer; BEGIN';
 new:='DECLARE reserved integer; BEGIN IF current_setting(''afyadawa.branch_catalogue_migration'',true)=''on'' AND current_setting(''afyadawa.rpc_definer'',true)=''on'' AND auth.uid() IS NULL THEN IF TG_OP=''DELETE'' THEN RETURN OLD; ELSE RETURN NEW; END IF; END IF;';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Continuity stock guard changed'; END IF;
 d:=replace(d,old,new); EXECUTE d;
END $$;

DO $$ DECLARE d text; old text; new text; BEGIN
 SELECT pg_get_functiondef('public.validate_business_entry()'::regprocedure) INTO d;
 old:='WHERE pharmacy_id=NEW.pharmacy_id AND lower(sku)=lower(NEW.sku) AND id<>NEW.id';
 new:='WHERE pharmacy_id=NEW.pharmacy_id AND branch_id IS NOT DISTINCT FROM NEW.branch_id AND lower(sku)=lower(NEW.sku) AND id<>NEW.id';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Product SKU validation contract changed'; END IF;
 d:=replace(d,old,new); EXECUTE d;
END $$;

DROP INDEX IF EXISTS public.products_source_catalogue_code_unique;
CREATE INDEX products_branch_sku_lookup ON public.products(pharmacy_id,branch_id,lower(trim(sku)))
  WHERE branch_id IS NOT NULL AND sku IS NOT NULL;
CREATE INDEX products_canonical_branch_lookup ON public.products(pharmacy_id,branch_id,canonical_identity)
  WHERE merged_into IS NULL;
ALTER TABLE public.products ADD CONSTRAINT products_business_branch_id_key UNIQUE(pharmacy_id,branch_id,id);
CREATE UNIQUE INDEX products_source_catalogue_code_branch_unique
  ON public.products(pharmacy_id,branch_id,source_catalogue_code)
  WHERE branch_id IS NOT NULL AND source_catalogue_code IS NOT NULL;
CREATE UNIQUE INDEX products_source_catalogue_code_business_unique
  ON public.products(pharmacy_id,source_catalogue_code)
  WHERE branch_id IS NULL AND source_catalogue_code IS NOT NULL;

CREATE TABLE afyadawa_private.product_branch_copies(
  business_id uuid NOT NULL REFERENCES public.pharmacies(id),
  source_product_id uuid NOT NULL REFERENCES public.products(id),
  branch_id uuid NOT NULL REFERENCES public.branches(id),
  product_id uuid NOT NULL UNIQUE REFERENCES public.products(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(source_product_id,branch_id),
  FOREIGN KEY(business_id,branch_id) REFERENCES public.branches(pharmacy_id,id)
);
ALTER TABLE afyadawa_private.product_branch_copies ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.product_branch_copies FORCE ROW LEVEL SECURITY;
CREATE POLICY native_only ON afyadawa_private.product_branch_copies FOR ALL
  USING(current_setting('afyadawa.rpc_definer',true)='on')
  WITH CHECK(current_setting('afyadawa.rpc_definer',true)='on');
REVOKE ALL ON afyadawa_private.product_branch_copies FROM PUBLIC;

CREATE TEMP TABLE product_branch_usage(product_id uuid NOT NULL,branch_id uuid NOT NULL,PRIMARY KEY(product_id,branch_id)) ON COMMIT DROP;
INSERT INTO pg_temp.product_branch_usage
SELECT DISTINCT p.id,b.branch_id FROM public.products p JOIN public.inventory_batches b ON b.product_id=p.id AND b.pharmacy_id=p.pharmacy_id
JOIN public.pharmacies ph ON ph.id=p.pharmacy_id AND ph.business_type='pharmacy'
WHERE b.branch_id IS NOT NULL
UNION
SELECT DISTINCT i.product_id,s.branch_id FROM public.sale_items i JOIN public.sales s ON s.id=i.sale_id
JOIN public.products p ON p.id=i.product_id AND p.pharmacy_id=s.pharmacy_id
JOIN public.pharmacies ph ON ph.id=p.pharmacy_id AND ph.business_type='pharmacy'
WHERE s.branch_id IS NOT NULL
UNION
SELECT DISTINCT i.product_id,i.branch_id FROM public.procurement_request_items i
JOIN public.pharmacies ph ON ph.id=i.pharmacy_id AND ph.business_type='pharmacy'
UNION
SELECT DISTINCT i.product_id,i.branch_id FROM public.bulk_import_receipts i
JOIN public.pharmacies ph ON ph.id=i.pharmacy_id AND ph.business_type='pharmacy'
UNION
SELECT DISTINCT i.product_id,t.from_branch_id FROM public.stock_transfer_items i JOIN public.stock_transfers t ON t.id=i.transfer_id
JOIN public.products p ON p.id=i.product_id AND p.pharmacy_id=t.pharmacy_id
JOIN public.pharmacies ph ON ph.id=p.pharmacy_id AND ph.business_type='pharmacy'
WHERE t.from_branch_id IS NOT NULL
UNION
SELECT DISTINCT l.product_id,o.branch_id FROM afyadawa_private.purchasing_lines l JOIN afyadawa_private.purchasing_orders o ON o.id=l.order_id
JOIN public.pharmacies ph ON ph.id=o.pharmacy_id AND ph.business_type='pharmacy'
WHERE o.branch_id IS NOT NULL
UNION
SELECT DISTINCT i.product_id,r.branch_id FROM afyadawa_private.purchasing_receipt_items i JOIN afyadawa_private.purchasing_receipts r ON r.id=i.receipt_id
JOIN public.pharmacies ph ON ph.id=r.pharmacy_id AND ph.business_type='pharmacy'
WHERE r.branch_id IS NOT NULL
UNION
SELECT DISTINCT r.product_id,CASE WHEN r.seller_id=p.pharmacy_id THEN r.seller_branch ELSE r.buyer_branch END
FROM afyadawa_private.sales_returns r JOIN public.products p ON p.id=r.product_id
JOIN public.pharmacies ph ON ph.id=p.pharmacy_id AND ph.business_type='pharmacy'
WHERE (r.seller_id=p.pharmacy_id AND r.seller_branch IS NOT NULL) OR (r.buyer_id=p.pharmacy_id AND r.buyer_branch IS NOT NULL);

CREATE TEMP TABLE product_branch_copy_map(
  source_product_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  product_id uuid NOT NULL,
  PRIMARY KEY(source_product_id,branch_id)
) ON COMMIT DROP;

-- Preserve every product identity. One branch keeps the original id and each
-- additional branch receives a copy before branch-specific records are linked.
ALTER TABLE public.products DISABLE TRIGGER products_identity_guard;
DO $$
DECLARE p public.products%ROWTYPE; target uuid; first_branch uuid; copy_id uuid; branches uuid[];
BEGIN
 FOR p IN SELECT pr.* FROM public.products pr JOIN public.pharmacies ph ON ph.id=pr.pharmacy_id
          WHERE ph.business_type='pharmacy' AND pr.merged_into IS NULL ORDER BY pr.id LOOP
  SELECT array_agg(x.id ORDER BY x.is_main DESC,x.id) INTO branches
    FROM (SELECT DISTINCT b.id,b.is_main FROM public.branches b
      WHERE b.pharmacy_id=p.pharmacy_id AND b.id IN(SELECT u.branch_id FROM pg_temp.product_branch_usage u WHERE u.product_id=p.id)
      UNION
      SELECT b.id,b.is_main FROM public.branches b WHERE b.pharmacy_id=p.pharmacy_id AND b.is_main
        AND NOT EXISTS(SELECT 1 FROM pg_temp.product_branch_usage u WHERE u.product_id=p.id)) x;
  IF coalesce(cardinality(branches),0)=0 THEN
   SELECT array_agg(b.id ORDER BY b.is_main DESC,b.id) INTO branches
   FROM (SELECT id,is_main FROM public.branches WHERE pharmacy_id=p.pharmacy_id ORDER BY is_main DESC,id LIMIT 1) b;
  END IF;
  IF coalesce(cardinality(branches),0)=0 THEN CONTINUE; END IF;
  first_branch:=branches[1];
  UPDATE public.products SET branch_id=first_branch WHERE id=p.id;
  INSERT INTO pg_temp.product_branch_copy_map VALUES(p.id,first_branch,p.id);
  FOREACH target IN ARRAY branches LOOP
   IF target=first_branch THEN CONTINUE; END IF;
   copy_id:=gen_random_uuid();
   INSERT INTO public.products(id,pharmacy_id,branch_id,category_id,name,generic_name,sku,barcode,dosage_form,strength,
     cost_price,selling_price,min_stock_level,is_prescription_required,is_active,created_at,updated_at,image_url,brand_name,
     description,unit_of_measurement,packaging,supplier_id,report_classification,report_unit_multiplier,report_base_unit,
     storage_requirement,merged_into,wholesale_price,sales_tax_rate,sales_tax_inclusive,source_catalogue_code,product_type)
   VALUES(copy_id,p.pharmacy_id,target,p.category_id,p.name,p.generic_name,p.sku,p.barcode,p.dosage_form,p.strength,
     p.cost_price,p.selling_price,p.min_stock_level,p.is_prescription_required,p.is_active,p.created_at,now(),p.image_url,p.brand_name,
     p.description,p.unit_of_measurement,p.packaging,p.supplier_id,p.report_classification,p.report_unit_multiplier,p.report_base_unit,
     p.storage_requirement,p.merged_into,p.wholesale_price,p.sales_tax_rate,p.sales_tax_inclusive,p.source_catalogue_code,p.product_type);
   INSERT INTO pg_temp.product_branch_copy_map VALUES(p.id,target,copy_id);
  END LOOP;
 END LOOP;
END $$;
ALTER TABLE public.products ENABLE TRIGGER products_identity_guard;

INSERT INTO afyadawa_private.product_branch_copies(business_id,source_product_id,branch_id,product_id)
SELECT p.pharmacy_id,m.source_product_id,m.branch_id,m.product_id
FROM pg_temp.product_branch_copy_map m JOIN public.products p ON p.id=m.source_product_id;

SELECT set_config('afyadawa.branch_catalogue_migration','on',true);

UPDATE public.inventory_batches b SET product_id=m.product_id
FROM pg_temp.product_branch_copy_map m
WHERE b.product_id=m.source_product_id AND b.branch_id=m.branch_id AND b.product_id<>m.product_id;
UPDATE public.stock_movements sm SET product_id=b.product_id
FROM public.inventory_batches b WHERE sm.batch_id=b.id AND sm.product_id<>b.product_id;
UPDATE public.sale_items i SET product_id=m.product_id
FROM public.sales s,pg_temp.product_branch_copy_map m
WHERE s.id=i.sale_id AND s.branch_id=m.branch_id AND i.product_id=m.source_product_id AND i.product_id<>m.product_id;
UPDATE public.procurement_request_items i SET product_id=m.product_id
FROM pg_temp.product_branch_copy_map m
WHERE i.product_id=m.source_product_id AND i.branch_id=m.branch_id AND i.product_id<>m.product_id;
UPDATE public.bulk_import_receipts i SET product_id=m.product_id
FROM pg_temp.product_branch_copy_map m
WHERE i.product_id=m.source_product_id AND i.branch_id=m.branch_id AND i.product_id<>m.product_id;
UPDATE public.stock_transfer_items i SET product_id=m.product_id
FROM public.stock_transfers t,pg_temp.product_branch_copy_map m
WHERE t.id=i.transfer_id AND m.branch_id=t.from_branch_id AND i.product_id=m.source_product_id AND i.product_id<>m.product_id;
UPDATE public.bulk_import_commits c SET product_id=b.product_id
FROM public.inventory_batches b WHERE b.id=c.batch_id AND c.product_id<>b.product_id;
UPDATE public.bulk_import_commits c SET product_id=m.product_id
FROM public.bulk_import_jobs j,pg_temp.product_branch_copy_map m
WHERE j.id=c.job_id AND j.branch_id=m.branch_id AND c.product_id=m.source_product_id AND c.batch_id IS NULL AND c.product_id<>m.product_id;
UPDATE public.bulk_import_rows r SET created_product_id=m.product_id
FROM public.bulk_import_jobs j,pg_temp.product_branch_copy_map m
WHERE j.id=r.job_id AND j.branch_id=m.branch_id AND r.created_product_id=m.source_product_id AND r.created_product_id<>m.product_id;
UPDATE public.bulk_import_rows r SET existing_product_id=m.product_id
FROM public.bulk_import_jobs j,pg_temp.product_branch_copy_map m
WHERE j.id=r.job_id AND j.branch_id=m.branch_id AND r.existing_product_id=m.source_product_id AND r.existing_product_id<>m.product_id;
UPDATE afyadawa_private.purchasing_lines l SET product_id=m.product_id
FROM afyadawa_private.purchasing_orders o,pg_temp.product_branch_copy_map m
WHERE o.id=l.order_id AND o.branch_id=m.branch_id AND l.product_id=m.source_product_id AND l.product_id<>m.product_id;
UPDATE afyadawa_private.purchasing_receipt_items i SET product_id=m.product_id
FROM afyadawa_private.purchasing_receipts r,pg_temp.product_branch_copy_map m
WHERE r.id=i.receipt_id AND r.branch_id=m.branch_id AND i.product_id=m.source_product_id AND i.product_id<>m.product_id;
UPDATE afyadawa_private.sales_returns r SET product_id=m.product_id
FROM pg_temp.product_branch_copy_map m,public.products p
WHERE r.product_id=m.source_product_id AND r.product_id<>m.product_id
  AND p.id=m.source_product_id
  AND ((r.seller_id=p.pharmacy_id AND m.branch_id=r.seller_branch) OR (r.buyer_id=p.pharmacy_id AND m.branch_id=r.buyer_branch));
UPDATE afyadawa_private.continuity_reservations r SET product_id=b.product_id
FROM public.inventory_batches b WHERE b.id=r.batch_id AND r.product_id<>b.product_id;

-- Branch product identifiers are now independently addressable.
CREATE TEMP TABLE product_identifiers_before ON COMMIT DROP AS
SELECT * FROM afyadawa_private.product_identifiers;
ALTER TABLE afyadawa_private.product_identifiers ADD COLUMN branch_id uuid REFERENCES public.branches(id);
ALTER TABLE afyadawa_private.product_identifiers DROP CONSTRAINT product_identifiers_pkey;
DELETE FROM afyadawa_private.product_identifiers i WHERE EXISTS
  (SELECT 1 FROM pg_temp.product_branch_copy_map m WHERE m.source_product_id=i.product_id);
INSERT INTO afyadawa_private.product_identifiers(pharmacy_id,branch_id,identifier,product_id,created_at)
SELECT DISTINCT i.pharmacy_id,m.branch_id,i.identifier,m.product_id,i.created_at
FROM pg_temp.product_identifiers_before i JOIN pg_temp.product_branch_copy_map m ON m.source_product_id=i.product_id;
CREATE UNIQUE INDEX product_identifiers_branch_key ON afyadawa_private.product_identifiers(pharmacy_id,branch_id,identifier) WHERE branch_id IS NOT NULL;
CREATE UNIQUE INDEX product_identifiers_global_key ON afyadawa_private.product_identifiers(pharmacy_id,identifier) WHERE branch_id IS NULL;
ALTER TABLE afyadawa_private.product_identifiers ADD CONSTRAINT product_identifiers_owned_product_fkey
  FOREIGN KEY(pharmacy_id,branch_id,product_id) REFERENCES public.products(pharmacy_id,branch_id,id);

-- Enterprise source codes are branch-specific too, so imports in one branch
-- cannot match or update another branch's copy.
CREATE TEMP TABLE enterprise_product_codes_before ON COMMIT DROP AS
SELECT * FROM afyadawa_private.enterprise_product_codes;
ALTER TABLE afyadawa_private.enterprise_product_codes ADD COLUMN branch_id uuid REFERENCES public.branches(id);
ALTER TABLE afyadawa_private.enterprise_product_codes DROP CONSTRAINT enterprise_product_codes_pkey;
DELETE FROM afyadawa_private.enterprise_product_codes c WHERE EXISTS
  (SELECT 1 FROM pg_temp.product_branch_copy_map m WHERE m.source_product_id=c.product_id);
INSERT INTO afyadawa_private.enterprise_product_codes(business_id,branch_id,code,product_id)
SELECT DISTINCT c.business_id,m.branch_id,c.code,m.product_id
FROM pg_temp.enterprise_product_codes_before c JOIN pg_temp.product_branch_copy_map m ON m.source_product_id=c.product_id;
CREATE UNIQUE INDEX enterprise_product_codes_branch_key ON afyadawa_private.enterprise_product_codes(business_id,branch_id,code) WHERE branch_id IS NOT NULL;
CREATE UNIQUE INDEX enterprise_product_codes_global_key ON afyadawa_private.enterprise_product_codes(business_id,code) WHERE branch_id IS NULL;
ALTER TABLE afyadawa_private.enterprise_product_codes ADD CONSTRAINT enterprise_product_codes_owned_product_fkey
  FOREIGN KEY(business_id,branch_id,product_id) REFERENCES public.products(pharmacy_id,branch_id,id);

-- Match product identities only inside the requested branch. Supplier catalogues
-- remain business-wide because supplier products are not branch-owned here.
CREATE OR REPLACE FUNCTION afyadawa_private.match_product(_pharmacy uuid,_row jsonb,_except uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE matches uuid[]; lookup_core jsonb:=afyadawa_private.product_core(_row); target_branch uuid:=try_uuid(_row->>'branch_id');
BEGIN
 SELECT array_agg(p.id ORDER BY p.id) INTO matches FROM public.products p
 WHERE p.pharmacy_id=_pharmacy AND p.merged_into IS NULL AND p.id IS DISTINCT FROM _except
   AND p.branch_id IS NOT DISTINCT FROM target_branch AND p.canonical_identity=lookup_core
   AND afyadawa_private.product_compatible(to_jsonb(p),_row);
 IF cardinality(matches)>1 THEN RAISE EXCEPTION 'Product identity is ambiguous. Verify strength, dosage form and pack.'; END IF;
 RETURN matches[1];
END $$;

CREATE OR REPLACE FUNCTION afyadawa_private.import_product_identity(_pharmacy uuid,_row jsonb)
RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE matches uuid[]; lookup_core jsonb:=afyadawa_private.product_core(_row); target_branch uuid; code text:=lower(trim(coalesce(_row->>'sku',''))); normalized text;
BEGIN
 IF EXISTS(SELECT 1 FROM public.pharmacies WHERE id=_pharmacy AND business_type='pharmacy') THEN
  target_branch:=coalesce(try_uuid(_row->>'branch_id'),
    (SELECT b.id FROM public.branches b WHERE b.pharmacy_id=_pharmacy AND lower(trim(b.code))=lower(trim(_row->>'branch_code')) AND b.is_active LIMIT 1));
  IF target_branch IS NULL OR NOT EXISTS(SELECT 1 FROM public.branches b WHERE b.id=target_branch AND b.pharmacy_id=_pharmacy AND b.is_active)
     OR NOT public.can_access_branch(_pharmacy,target_branch) THEN RAISE EXCEPTION 'Choose an authorized branch' USING ERRCODE='42501'; END IF;
 ELSE target_branch:=NULL;
 END IF;
 IF code<>'' THEN
  SELECT array_agg(DISTINCT afyadawa_private.canonical_product(p.id)) INTO matches FROM public.products p
   WHERE p.pharmacy_id=_pharmacy AND p.branch_id IS NOT DISTINCT FROM target_branch AND lower(trim(p.sku))=code;
  IF matches IS NULL THEN
   SELECT array_agg(DISTINCT i.product_id) INTO matches FROM afyadawa_private.product_identifiers i
    WHERE i.pharmacy_id=_pharmacy AND i.branch_id IS NOT DISTINCT FROM target_branch AND i.identifier=code;
  END IF;
  IF cardinality(matches)=1 THEN
   IF NOT EXISTS(SELECT 1 FROM public.products p WHERE p.id=matches[1] AND p.pharmacy_id=_pharmacy
     AND p.branch_id IS NOT DISTINCT FROM target_branch AND p.canonical_identity=lookup_core
     AND afyadawa_private.product_compatible(to_jsonb(p),_row)) THEN RAISE EXCEPTION 'SKU already belongs to a different medicine or pack. Review the import'; END IF;
   RETURN matches[1];
  ELSIF cardinality(matches)>1 THEN RAISE EXCEPTION 'Ambiguous SKU in this branch. Review existing product identities'; END IF;
 END IF;
 normalized:=regexp_replace(code,'^ph-([0-9]+)$','\1');
 IF code<>'' THEN
  SELECT array_agg(p.id ORDER BY p.id) INTO matches FROM public.products p WHERE p.pharmacy_id=_pharmacy
   AND p.branch_id IS NOT DISTINCT FROM target_branch AND p.merged_into IS NULL
   AND regexp_replace(lower(trim(p.sku)),'^ph-([0-9]+)$','\1')=normalized
   AND p.canonical_identity=lookup_core AND afyadawa_private.product_compatible(to_jsonb(p),_row);
 END IF;
 IF matches IS NULL THEN
  SELECT array_agg(p.id ORDER BY p.id) INTO matches FROM public.products p WHERE p.pharmacy_id=_pharmacy
   AND p.branch_id IS NOT DISTINCT FROM target_branch AND p.merged_into IS NULL
   AND p.canonical_identity=lookup_core AND afyadawa_private.product_compatible(to_jsonb(p),_row);
 END IF;
 IF cardinality(matches)>1 THEN RAISE EXCEPTION 'Multiple product identities in this branch. Use the exact branch SKU'; END IF;
 RETURN matches[1];
END $$;

CREATE OR REPLACE FUNCTION public.workspace_products(_pharmacy uuid,_branches uuid[] DEFAULT NULL,_catalogue boolean DEFAULT false,_from integer DEFAULT 0,_to integer DEFAULT 999)
RETURNS SETOF jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE buying boolean; selling boolean; b uuid; allowed uuid[]:='{}'; prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); supplier_business boolean;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF auth.uid() IS NULL OR _from<0 OR _to<_from OR _to-_from>999 THEN RAISE EXCEPTION 'Invalid inventory request'; END IF;
 SELECT ph.business_type='supplier' INTO supplier_business FROM public.pharmacies ph WHERE ph.id=_pharmacy;
 IF _catalogue THEN
  IF NOT public.has_any_business_permission(_pharmacy,'products.catalogue') THEN RAISE EXCEPTION 'Catalogue access denied'; END IF;
  buying:=public.has_business_permission(_pharmacy,NULL,'prices.buying'); selling:=public.has_business_permission(_pharmacy,NULL,'prices.selling');
 ELSIF _branches IS NULL THEN
  PERFORM public.require_business_permission(_pharmacy,NULL,'inventory.organization',false);
  buying:=public.has_business_permission(_pharmacy,NULL,'prices.buying'); selling:=public.has_business_permission(_pharmacy,NULL,'prices.selling');
 ELSE
  IF cardinality(_branches)=0 THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN; END IF;
  buying:=true; selling:=true;
  FOREACH b IN ARRAY _branches LOOP
   PERFORM public.require_business_permission(_pharmacy,b,'inventory.view',false);
   PERFORM public.require_business_permission(_pharmacy,b,'products.view',false);
   buying:=buying AND public.has_business_permission(_pharmacy,b,'prices.buying');
   selling:=selling AND public.has_business_permission(_pharmacy,b,'prices.selling');
  END LOOP;
 END IF;
 IF NOT _catalogue THEN
  SELECT coalesce(array_agg(br.id),'{}'::uuid[]) INTO allowed FROM public.branches br
   WHERE br.pharmacy_id=_pharmacy AND (_branches IS NULL OR br.id=ANY(_branches))
   AND public.has_business_permission(_pharmacy,br.id,'inventory.view');
 END IF;
 RETURN QUERY SELECT to_jsonb(p)||jsonb_build_object(
   'cost_price',CASE WHEN buying THEN p.cost_price ELSE NULL END,
   'selling_price',CASE WHEN selling THEN p.selling_price ELSE NULL END,
   'categories',jsonb_build_object('name',c.name))
  FROM public.products p LEFT JOIN public.categories c ON c.id=p.category_id AND c.pharmacy_id=p.pharmacy_id
  WHERE p.pharmacy_id=_pharmacy AND p.merged_into IS NULL
    AND (_catalogue OR (supplier_business AND p.branch_id IS NULL) OR p.branch_id=ANY(allowed))
  ORDER BY p.name,p.id OFFSET _from LIMIT least(_to-_from+1,1000);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;

-- New pharmacy products must be owned by one active branch, and an existing
-- product cannot be moved to another branch by editing its row.
CREATE OR REPLACE FUNCTION afyadawa_private.guard_product_branch_owner()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE kind text;
BEGIN
 SELECT business_type INTO kind FROM public.pharmacies WHERE id=NEW.pharmacy_id;
 IF kind='pharmacy' THEN
  IF NEW.branch_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.branches b WHERE b.id=NEW.branch_id AND b.pharmacy_id=NEW.pharmacy_id AND b.is_active) THEN
   RAISE EXCEPTION 'Choose one active branch for this pharmacy product';
  END IF;
  IF TG_OP='UPDATE' AND OLD.branch_id IS DISTINCT FROM NEW.branch_id THEN RAISE EXCEPTION 'A product cannot be moved between branches'; END IF;
 ELSIF NEW.branch_id IS NOT NULL THEN RAISE EXCEPTION 'Supplier products remain in the supplier catalogue';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER products_branch_owner_guard BEFORE INSERT OR UPDATE OF branch_id ON public.products
 FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_product_branch_owner();

CREATE OR REPLACE FUNCTION afyadawa_private.guard_inventory_product_branch()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE business_kind text; product_branch uuid; merged uuid;
BEGIN
 SELECT ph.business_type,p.branch_id,p.merged_into INTO business_kind,product_branch,merged
  FROM public.products p JOIN public.pharmacies ph ON ph.id=p.pharmacy_id
  WHERE p.id=NEW.product_id AND p.pharmacy_id=NEW.pharmacy_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Product is outside this business'; END IF;
 IF business_kind='pharmacy' AND merged IS NULL AND product_branch IS DISTINCT FROM NEW.branch_id THEN
  RAISE EXCEPTION 'Choose a product owned by this branch';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER zz_inventory_product_branch_guard BEFORE INSERT OR UPDATE OF pharmacy_id,branch_id,product_id ON public.inventory_batches
 FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_inventory_product_branch();

DROP POLICY product_create ON public.products;
CREATE POLICY product_create ON public.products FOR INSERT TO public WITH CHECK(
 current_setting('afyadawa.rpc_definer',true)='on' OR
 (auth.role()='authenticated' AND has_business_permission(pharmacy_id,branch_id,'products.create',true)));
DROP POLICY product_update ON public.products;
CREATE POLICY product_update ON public.products FOR UPDATE TO public USING(
 current_setting('afyadawa.rpc_definer',true)='on' OR
 (auth.role()='authenticated' AND has_business_permission(pharmacy_id,branch_id,'products.edit',true)))
 WITH CHECK(current_setting('afyadawa.rpc_definer',true)='on' OR
 (auth.role()='authenticated' AND has_business_permission(pharmacy_id,branch_id,'products.edit',true)));
DROP POLICY product_delete ON public.products;
CREATE POLICY product_delete ON public.products FOR DELETE TO public USING(
 current_setting('afyadawa.rpc_definer',true)='on' OR
 (auth.role()='authenticated' AND has_business_permission(pharmacy_id,branch_id,'products.delete',true)));
DROP POLICY product_private_read ON public.products;
CREATE POLICY product_private_read ON public.products FOR SELECT TO public USING(
 current_setting('afyadawa.rpc_definer',true)='on' OR (auth.role()='authenticated' AND (
  (branch_id IS NULL AND has_business_permission(pharmacy_id,NULL::uuid,'products.catalogue')
    AND has_business_permission(pharmacy_id,NULL::uuid,'prices.buying') AND has_business_permission(pharmacy_id,NULL::uuid,'prices.selling')) OR
  (branch_id IS NOT NULL AND has_business_permission(pharmacy_id,branch_id,'products.view')
    AND has_business_permission(pharmacy_id,branch_id,'prices.buying') AND has_business_permission(pharmacy_id,branch_id,'prices.selling')))));

-- Resolve the branch before permission checks and persist it on pharmacy rows.
DO $$
DECLARE impl regprocedure; source_name text; d text; old_scope text; new_scope text; old_value text; new_value text; v_branch_lookup text;
BEGIN
 source_name:=(regexp_match(pg_get_functiondef('public.save_business_entry(uuid,text,jsonb,uuid)'::regprocedure),
   'afyadawa_auth_impl\.([a-z0-9_]+)\('))[1];
 impl:=to_regprocedure(format('afyadawa_auth_impl.%I(uuid,text,jsonb,uuid)',source_name));
 IF impl IS NULL THEN RAISE EXCEPTION 'save_business_entry implementation not found'; END IF;
 d:=pg_get_functiondef(impl);
 old_scope:='CASE WHEN _module=''batches'' OR (_module=''products'' AND _id IS NULL) OR (_module=''categories'' AND nullif(btrim(_row->>''branch_code''),'''') IS NOT NULL) THEN (SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(trim(_row->>''branch_code'')) LIMIT 1) ELSE NULL END';
 new_scope:='CASE WHEN _module=''products'' THEN coalesce(try_uuid(_row->>''branch_id''),(SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(trim(_row->>''branch_code'')) LIMIT 1)) WHEN _module=''batches'' OR (_module=''categories'' AND nullif(btrim(_row->>''branch_code''),'''') IS NOT NULL) THEN (SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(trim(_row->>''branch_code'')) LIMIT 1) ELSE NULL END';
 IF position(old_scope IN d)=0 THEN RAISE EXCEPTION 'Product branch permission contract changed'; END IF;
 d:=replace(d,old_scope,new_scope);
 old_value:='IF _module=''products'' THEN';
 new_value:='IF _module=''products'' THEN'||chr(10)||'  IF EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type=''pharmacy'') THEN'||chr(10)||'   v_branch:=coalesce(try_uuid(_row->>''branch_id''),(SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(trim(_row->>''branch_code'')) LIMIT 1));'||chr(10)||'   IF v_branch IS NULL OR NOT EXISTS(SELECT 1 FROM branches WHERE id=v_branch AND pharmacy_id=_pharmacy AND is_active) OR NOT can_access_branch(_pharmacy,v_branch) THEN RAISE EXCEPTION ''Choose an authorized active branch'' USING ERRCODE=''42501''; END IF;'||chr(10)||'  ELSE v_branch:=NULL; END IF;'||chr(10)||'  IF _id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM products WHERE id=_id AND pharmacy_id=_pharmacy AND branch_id IS NOT DISTINCT FROM v_branch) THEN RAISE EXCEPTION ''Product is not owned by this branch'' USING ERRCODE=''42501''; END IF;';
 IF position(old_value IN d)=0 THEN RAISE EXCEPTION 'Product branch save block changed'; END IF;
 d:=replace(d,old_value,new_value);
 old_value:='SELECT afyadawa_private.canonical_product(id) INTO v_product FROM products WHERE pharmacy_id=_pharmacy AND lower(sku)=lower(_row->>''product_sku'');';
 v_branch_lookup:='coalesce(try_uuid(_row->>''branch_id''),(SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(trim(_row->>''branch_code'')) LIMIT 1))';
 new_value:='SELECT afyadawa_private.canonical_product(id) INTO v_product FROM products WHERE pharmacy_id=_pharmacy AND branch_id IS NOT DISTINCT FROM CASE WHEN EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type=''pharmacy'') THEN '||v_branch_lookup||' ELSE NULL END AND lower(sku)=lower(_row->>''product_sku'');';
 IF position(old_value IN d)=0 THEN RAISE EXCEPTION 'Batch SKU branch lookup changed'; END IF;
 d:=replace(d,old_value,new_value);
 old_value:='SELECT product_id INTO v_product FROM afyadawa_private.product_identifiers WHERE pharmacy_id=_pharmacy AND identifier=lower(trim(_row->>''product_sku''));';
 new_value:='SELECT product_id INTO v_product FROM afyadawa_private.product_identifiers WHERE pharmacy_id=_pharmacy AND branch_id IS NOT DISTINCT FROM CASE WHEN EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type=''pharmacy'') THEN '||v_branch_lookup||' ELSE NULL END AND identifier=lower(trim(_row->>''product_sku''));';
 IF position(old_value IN d)=0 THEN RAISE EXCEPTION 'Batch identifier branch lookup changed'; END IF;
 d:=replace(d,old_value,new_value);
 old_value:='image_url,product_type)'; new_value:='image_url,product_type,branch_id)';
 IF position(old_value IN d)=0 THEN RAISE EXCEPTION 'Product insert columns changed'; END IF;
 d:=replace(d,old_value,new_value);
 old_value:='coalesce(nullif(_row->>''product_type'',''''),''Stockable'')) RETURNING id INTO v_id;';
 new_value:='coalesce(nullif(_row->>''product_type'',''''),''Stockable''),v_branch) RETURNING id INTO v_id;';
 IF position(old_value IN d)=0 THEN RAISE EXCEPTION 'Product insert values changed'; END IF;
 d:=replace(d,old_value,new_value);
 old_value:='WHERE id=_id AND pharmacy_id=_pharmacy RETURNING id INTO v_id;';
 new_value:='WHERE id=_id AND pharmacy_id=_pharmacy AND branch_id IS NOT DISTINCT FROM v_branch RETURNING id INTO v_id;';
 IF position(old_value IN d)=0 THEN RAISE EXCEPTION 'Product update scope changed'; END IF;
 d:=replace(d,old_value,new_value);
 old_value:='WHERE pharmacy_id=_pharmacy AND lower(trim(sku))=lower(trim(_row->>''sku'')) AND afyadawa_private.canonical_product(id)<>v_id';
 new_value:='WHERE pharmacy_id=_pharmacy AND branch_id IS NOT DISTINCT FROM v_branch AND lower(trim(sku))=lower(trim(_row->>''sku'')) AND afyadawa_private.canonical_product(id)<>v_id';
 IF position(old_value IN d)=0 THEN RAISE EXCEPTION 'SKU branch conflict check changed'; END IF;
 d:=replace(d,old_value,new_value);
 old_value:='WHERE pharmacy_id=_pharmacy AND identifier=lower(trim(_row->>''sku'')) AND product_id<>v_id';
 new_value:='WHERE pharmacy_id=_pharmacy AND branch_id IS NOT DISTINCT FROM v_branch AND identifier=lower(trim(_row->>''sku'')) AND product_id<>v_id';
 IF position(old_value IN d)=0 THEN RAISE EXCEPTION 'Identifier branch conflict check changed'; END IF;
 d:=replace(d,old_value,new_value);
 old_value:='INSERT INTO afyadawa_private.product_identifiers(pharmacy_id,identifier,product_id) VALUES(_pharmacy,lower(trim(_row->>''sku'')),v_id)';
 new_value:='INSERT INTO afyadawa_private.product_identifiers(pharmacy_id,branch_id,identifier,product_id) VALUES(_pharmacy,v_branch,lower(trim(_row->>''sku'')),v_id)';
 IF position(old_value IN d)=0 THEN RAISE EXCEPTION 'Identifier branch insert changed'; END IF;
 d:=replace(d,old_value,new_value);
 EXECUTE d;
END $$;

-- Bulk enterprise matching and creation are constrained to the selected branch.
DO $$ DECLARE d text; old text; new text; BEGIN
 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO d;
 old:='WHERE p.pharmacy_id=_business';
 new:='WHERE p.pharmacy_id=_business AND (NOT EXISTS(SELECT 1 FROM public.pharmacies ph WHERE ph.id=_business AND ph.business_type=''pharmacy'') OR p.branch_id=_branch)';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Enterprise branch lookup changed'; END IF;
 d:=replace(d,old,new);
 old:='JOIN public.products p ON p.id=c.product_id AND p.pharmacy_id=c.business_id WHERE c.business_id=_business GROUP BY c.code';
 new:='JOIN public.products p ON p.id=c.product_id AND p.pharmacy_id=c.business_id WHERE c.business_id=_business AND ((p.branch_id=_branch) OR (p.branch_id IS NULL AND NOT EXISTS(SELECT 1 FROM public.pharmacies ph WHERE ph.id=_business AND ph.business_type=''pharmacy''))) GROUP BY c.code';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Enterprise source-code lookup changed'; END IF;
 d:=replace(d,old,new);
 EXECUTE d;
END $$;

DO $$ DECLARE d text; old text; new text; BEGIN
 SELECT pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure) INTO d;
 old:='''branch_code'',branch_code)'; new:='''branch_code'',branch_code,''branch_id'',_branch)';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Enterprise product branch payload changed'; END IF; d:=replace(d,old,new);
 old:='SELECT p.id INTO pid FROM products p WHERE p.pharmacy_id=_business AND p.sku=r->>''sku'';';
 new:='SELECT p.id INTO pid FROM products p WHERE p.pharmacy_id=_business AND (NOT EXISTS(SELECT 1 FROM pharmacies ph WHERE ph.id=_business AND ph.business_type=''pharmacy'') OR p.branch_id=_branch) AND p.sku=r->>''sku'';';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Enterprise SKU lookup changed'; END IF; d:=replace(d,old,new);
 old:='INSERT INTO products(pharmacy_id,name,sku,source_catalogue_code';
 new:='INSERT INTO products(pharmacy_id,branch_id,name,sku,source_catalogue_code';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Enterprise product insert columns changed'; END IF; d:=replace(d,old,new);
 old:='VALUES(_business,r->>''name'',r->>''sku'',r->>''code'',''piece''';
 new:='VALUES(_business,CASE WHEN EXISTS(SELECT 1 FROM pharmacies ph WHERE ph.id=_business AND ph.business_type=''pharmacy'') THEN _branch ELSE NULL END,r->>''name'',r->>''sku'',r->>''code'',''piece''';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Enterprise product insert values changed'; END IF; d:=replace(d,old,new);
 old:='WHERE id=pid AND pharmacy_id=_business;END IF;';
 new:='WHERE id=pid AND pharmacy_id=_business AND (NOT EXISTS(SELECT 1 FROM pharmacies ph WHERE ph.id=_business AND ph.business_type=''pharmacy'') OR branch_id=_branch);END IF;';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Enterprise product update scope changed'; END IF; d:=replace(d,old,new);
 old:='INSERT INTO afyadawa_private.enterprise_product_codes VALUES(_business,r->>''code'',pid) ON CONFLICT(business_id,code) DO NOTHING;';
 new:='INSERT INTO afyadawa_private.enterprise_product_codes(business_id,branch_id,code,product_id) VALUES(_business,CASE WHEN EXISTS(SELECT 1 FROM pharmacies ph WHERE ph.id=_business AND ph.business_type=''pharmacy'') THEN _branch ELSE NULL END,r->>''code'',pid) ON CONFLICT DO NOTHING;';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Enterprise source-code insert changed'; END IF; d:=replace(d,old,new);
 EXECUTE d;
END $$;

-- A wholesale receipt belongs to the buyer's order branch. Transfer receipts
-- create a destination-owned copy while keeping source transfer history intact.
CREATE OR REPLACE FUNCTION afyadawa_private.ensure_branch_product(_business uuid,_branch uuid,_source uuid)
RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE src public.products; root uuid; target uuid; matched uuid;
BEGIN
 IF current_setting('afyadawa.rpc_definer',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'Internal product copy access required' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT src FROM public.products WHERE id=_source AND pharmacy_id=_business;
 IF NOT EXISTS(SELECT 1 FROM public.pharmacies WHERE id=_business AND business_type='pharmacy') OR src.branch_id=_branch THEN RETURN src.id; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.branches WHERE id=_branch AND pharmacy_id=_business AND is_active) THEN RAISE EXCEPTION 'Receiving branch is unavailable'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('branch-product:'||_business::text||':'||_branch::text||':'||src.canonical_identity::text,0));
 SELECT coalesce((SELECT c.source_product_id FROM afyadawa_private.product_branch_copies c WHERE c.product_id=src.id),src.id) INTO root;
 SELECT c.product_id INTO target FROM afyadawa_private.product_branch_copies c WHERE c.source_product_id=root AND c.branch_id=_branch;
 IF target IS NOT NULL THEN RETURN target; END IF;
 matched:=afyadawa_private.match_product(_business,to_jsonb(src)||jsonb_build_object('branch_id',_branch));
 IF matched IS NOT NULL THEN
  INSERT INTO afyadawa_private.product_branch_copies(business_id,source_product_id,branch_id,product_id)
   VALUES(_business,root,_branch,matched) ON CONFLICT(source_product_id,branch_id) DO NOTHING;
  SELECT c.product_id INTO target FROM afyadawa_private.product_branch_copies c WHERE c.source_product_id=root AND c.branch_id=_branch;
  RETURN coalesce(target,matched);
 END IF;
 target:=gen_random_uuid();
 INSERT INTO public.products(id,pharmacy_id,branch_id,category_id,name,generic_name,sku,barcode,dosage_form,strength,
  cost_price,selling_price,min_stock_level,is_prescription_required,is_active,created_at,updated_at,image_url,brand_name,
  description,unit_of_measurement,packaging,supplier_id,report_classification,report_unit_multiplier,report_base_unit,
  storage_requirement,merged_into,wholesale_price,sales_tax_rate,sales_tax_inclusive,source_catalogue_code,product_type)
 VALUES(target,src.pharmacy_id,_branch,src.category_id,src.name,src.generic_name,src.sku,src.barcode,src.dosage_form,src.strength,
  src.cost_price,src.selling_price,src.min_stock_level,src.is_prescription_required,src.is_active,src.created_at,now(),src.image_url,src.brand_name,
  src.description,src.unit_of_measurement,src.packaging,src.supplier_id,src.report_classification,src.report_unit_multiplier,src.report_base_unit,
  src.storage_requirement,NULL,src.wholesale_price,src.sales_tax_rate,src.sales_tax_inclusive,src.source_catalogue_code,src.product_type);
 INSERT INTO afyadawa_private.product_branch_copies(business_id,source_product_id,branch_id,product_id)
  VALUES(_business,root,_branch,target) ON CONFLICT(source_product_id,branch_id) DO NOTHING;
 IF nullif(trim(src.sku),'') IS NOT NULL THEN
  INSERT INTO afyadawa_private.product_identifiers(pharmacy_id,branch_id,identifier,product_id)
   VALUES(_business,_branch,lower(trim(src.sku)),target) ON CONFLICT DO NOTHING;
 END IF;
 SELECT c.product_id INTO target FROM afyadawa_private.product_branch_copies c WHERE c.source_product_id=root AND c.branch_id=_branch;
 RETURN coalesce(target,src.id);
END $$;

DO $$ DECLARE d text; impl regprocedure; source_name text; BEGIN
 source_name:=(regexp_match(pg_get_functiondef('afyadawa_private.receive_wholesale_manifest(uuid,text)'::regprocedure),
   'afyadawa_auth_impl\.([a-z0-9_]+)\('))[1];
 impl:=to_regprocedure(format('afyadawa_auth_impl.%I(uuid,text)',source_name));
 IF impl IS NULL THEN RAISE EXCEPTION 'Wholesale receipt implementation not found'; END IF;
 d:=pg_get_functiondef(impl);
 IF position('and lower(coalesce(packaging,''''))=lower(coalesce(sp.packaging,''''));' IN d)=0 THEN RAISE EXCEPTION 'Wholesale product branch lookup changed'; END IF;
 d:=replace(d,'and lower(coalesce(packaging,''''))=lower(coalesce(sp.packaging,''''));','and lower(coalesce(packaging,''''))=lower(coalesce(sp.packaging,'''')) and branch_id=o.branch_id;');
 d:=replace(d,'insert into public.products(pharmacy_id,name,generic_name','insert into public.products(pharmacy_id,branch_id,name,generic_name');
 d:=replace(d,'values(o.buyer_pharmacy_id,sp.name,sp.generic_name','values(o.buyer_pharmacy_id,o.branch_id,sp.name,sp.generic_name');
 d:=replace(d,'where id=buyer_product;','where id=buyer_product and branch_id=o.branch_id;');
 EXECUTE d;
END $$;

DO $$ DECLARE d text; old text; new text; BEGIN
 SELECT pg_get_functiondef('afyadawa_private.receive_priced_products_core(uuid,jsonb,text)'::regprocedure) INTO d;
 old:='SELECT * INTO STRICT o FROM wholesale_orders WHERE id=_order FOR UPDATE;';
 new:='SELECT * INTO STRICT o FROM wholesale_orders WHERE id=_order FOR UPDATE; PERFORM set_config(''afyadawa.receiving_branch'',o.branch_id::text,true);';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Priced receiving branch context changed'; END IF; d:=replace(d,old,new);
 old:='UPDATE products SET selling_price=(decision->>''selling_price'')::numeric WHERE id=match_id AND pharmacy_id=o.buyer_pharmacy_id;';
 new:='UPDATE products SET selling_price=(decision->>''selling_price'')::numeric WHERE id=match_id AND pharmacy_id=o.buyer_pharmacy_id AND branch_id=o.branch_id;';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Priced receiving update scope changed'; END IF; d:=replace(d,old,new);
 EXECUTE d;
END $$;

CREATE OR REPLACE FUNCTION afyadawa_private.receiving_product_match(_buyer uuid,_source uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE sp public.products; branch uuid:=try_uuid(current_setting('afyadawa.receiving_branch',true));
BEGIN
 SELECT * INTO sp FROM public.products WHERE id=afyadawa_private.canonical_product(_source);
 IF NOT FOUND THEN RAISE EXCEPTION 'Source product not found'; END IF;
 RETURN afyadawa_private.match_product(_buyer,to_jsonb(sp)||jsonb_build_object('branch_id',branch));
END $$;

DO $$ DECLARE d text; impl regprocedure; source_name text; old text; new text; BEGIN
 source_name:=(regexp_match(pg_get_functiondef('afyadawa_private.receive_stock_transfer_manifest(uuid,jsonb,text)'::regprocedure),
   'afyadawa_auth_impl\.([a-z0-9_]+)\('))[1];
 impl:=to_regprocedure(format('afyadawa_auth_impl.%I(uuid,jsonb,text)',source_name));
 IF impl IS NULL THEN RAISE EXCEPTION 'Stock transfer receipt implementation not found'; END IF;
 d:=pg_get_functiondef(impl);
 old:='DECLARE _t stock_transfers; _i record; _b record; _r int; _d int; _left int; _take int; _nb uuid; _short boolean := false; _e jsonb;';
 new:='DECLARE _t stock_transfers; _i record; _b record; _r int; _d int; _left int; _take int; _nb uuid; _branch_product uuid; _short boolean := false; _e jsonb;';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Stock transfer receipt declarations changed'; END IF; d:=replace(d,old,new);
 old:='FOR _i IN SELECT * FROM stock_transfer_items WHERE transfer_id=_transfer AND coalesce(dispatched_qty,0)>0 LOOP';
 new:='FOR _i IN SELECT * FROM stock_transfer_items WHERE transfer_id=_transfer AND coalesce(dispatched_qty,0)>0 LOOP'||chr(10)||'    _branch_product:=afyadawa_private.ensure_branch_product(_t.pharmacy_id,_t.to_branch_id,_i.product_id);';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Stock transfer item loop changed'; END IF; d:=replace(d,old,new);
 d:=replace(d,'VALUES (_t.pharmacy_id, _t.to_branch_id, _i.product_id, _b.batch_number','VALUES (_t.pharmacy_id, _t.to_branch_id, _branch_product, _b.batch_number');
 d:=replace(d,'VALUES (_t.pharmacy_id, _i.product_id, _nb, ''transfer_in''','VALUES (_t.pharmacy_id, _branch_product, _nb, ''transfer_in''');
 EXECUTE d;
END $$;

DO $$ DECLARE d text; impl regprocedure; source_name text; old text; new text; BEGIN
 source_name:=(regexp_match(pg_get_functiondef('public.create_sale(uuid,uuid,jsonb,text,numeric,text)'::regprocedure),
   'afyadawa_auth_impl\.([a-z0-9_]+)\('))[1];
 impl:=to_regprocedure(format('afyadawa_auth_impl.%I(uuid,uuid,jsonb,text,numeric,text)',source_name));
 IF impl IS NULL THEN RAISE EXCEPTION 'Sale implementation not found'; END IF;
 d:=pg_get_functiondef(impl);
 old:='SELECT * INTO _p FROM products WHERE id = public.try_uuid(_it->>''product_id'') AND pharmacy_id=_pharmacy AND is_active IS NOT FALSE;';
 new:='SELECT * INTO _p FROM products WHERE id = public.try_uuid(_it->>''product_id'') AND pharmacy_id=_pharmacy AND branch_id IS NOT DISTINCT FROM CASE WHEN EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type=''pharmacy'') THEN _branch ELSE NULL END AND is_active IS NOT FALSE;';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Sale product branch check changed'; END IF;
 d:=replace(d,old,new);
 EXECUTE d;
END $$;

-- Requests bind to the source branch's own product IDs. Legacy requests that
-- were created without a source are assigned to a branch when reviewed.
DO $$ DECLARE d text; impl regprocedure; source_name text; old text; new text; BEGIN
 source_name:=(regexp_match(pg_get_functiondef('public.request_stock_transfer(uuid,uuid,uuid,jsonb,text,text,text)'::regprocedure),
   'afyadawa_auth_impl\.([a-z0-9_]+)\('))[1];
 impl:=to_regprocedure(format('afyadawa_auth_impl.%I(uuid,uuid,uuid,jsonb,text,text,text)',source_name));
 IF impl IS NULL THEN RAISE EXCEPTION 'Stock transfer request implementation not found'; END IF;
 d:=pg_get_functiondef(impl);
 old:='IF NOT EXISTS (SELECT 1 FROM products WHERE id=(_it->>''product_id'')::uuid AND pharmacy_id=_pharmacy) THEN RAISE EXCEPTION ''Unknown product''; END IF;';
 new:='IF NOT EXISTS (SELECT 1 FROM products WHERE id=(_it->>''product_id'')::uuid AND pharmacy_id=_pharmacy AND branch_id IS NOT DISTINCT FROM CASE WHEN EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type=''pharmacy'') THEN _from_branch ELSE NULL END) THEN RAISE EXCEPTION ''Product is not owned by the selected source branch''; END IF;';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Stock transfer request product scope changed'; END IF;
 d:=replace(d,old,new);
 EXECUTE d;
END $$;

DO $$ DECLARE d text; impl regprocedure; source_name text; old text; new text; BEGIN
 source_name:=(regexp_match(pg_get_functiondef('public.review_stock_transfer(uuid,text,uuid,jsonb,text)'::regprocedure),
   'afyadawa_auth_impl\.([a-z0-9_]+)\('))[1];
 impl:=to_regprocedure(format('afyadawa_auth_impl.%I(uuid,text,uuid,jsonb,text)',source_name));
 IF impl IS NULL THEN RAISE EXCEPTION 'Stock transfer review implementation not found'; END IF;
 d:=pg_get_functiondef(impl);
 old:='FOR _i IN SELECT i.*, p.name FROM stock_transfer_items i JOIN products p ON p.id=i.product_id WHERE transfer_id=_transfer ORDER BY i.product_id LOOP';
 new:='FOR _i IN SELECT * FROM stock_transfer_items WHERE transfer_id=_transfer LOOP UPDATE stock_transfer_items SET product_id=afyadawa_private.ensure_branch_product(_t.pharmacy_id,_from_branch,product_id) WHERE id=_i.id; END LOOP;'||chr(10)||old;
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Stock transfer review item loop changed'; END IF;
 d:=replace(d,old,new);
 EXECUTE d;
END $$;

DO $$ DECLARE d text; old text; new text; BEGIN
 SELECT pg_get_functiondef('public.submit_purchase_requisition(uuid,uuid,jsonb,text,uuid)'::regprocedure) INTO d;
 old:='SELECT * INTO product FROM products WHERE id=(item->>''product_id'')::uuid AND pharmacy_id=_pharmacy AND is_active;';
 new:='SELECT * INTO product FROM products WHERE id=(item->>''product_id'')::uuid AND pharmacy_id=_pharmacy AND branch_id IS NOT DISTINCT FROM CASE WHEN EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type=''pharmacy'') THEN _branch ELSE NULL END AND is_active;';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Purchase requisition branch scope changed'; END IF;
 d:=replace(d,old,new); EXECUTE d;
END $$;

DO $$ DECLARE d text; old text; new text; BEGIN
 SELECT pg_get_functiondef('public.update_workspace_prices(uuid,uuid,jsonb,jsonb,text,uuid)'::regprocedure) INTO d;
 old:='PERFORM set_config(''afyadawa.rpc_definer'',''on'',true);PERFORM afyadawa_private.history_scope(_pharmacy,NULL,''inventory.view'');PERFORM require_business_permission(_pharmacy,NULL,''products.edit'',true);PERFORM require_business_permission(_pharmacy,NULL,''prices.buying'',false);PERFORM require_business_permission(_pharmacy,NULL,''prices.selling'',false);';
 new:='PERFORM set_config(''afyadawa.rpc_definer'',''on'',true);';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Workspace price permission block changed'; END IF; d:=replace(d,old,new);
 old:='IF p.id IS NULL THEN RAISE EXCEPTION ''Product unavailable'' USING ERRCODE=''42501'';END IF;';
 new:=old||'PERFORM afyadawa_private.history_scope(_pharmacy,p.branch_id,''inventory.view'');PERFORM require_business_permission(_pharmacy,p.branch_id,''products.edit'',true);PERFORM require_business_permission(_pharmacy,p.branch_id,''prices.buying'',false);PERFORM require_business_permission(_pharmacy,p.branch_id,''prices.selling'',false);';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Workspace price product check changed'; END IF; d:=replace(d,old,new);
 EXECUTE d;
END $$;

DO $$ DECLARE d text; impl regprocedure; source_name text; old text; new text; BEGIN
 source_name:=(regexp_match(pg_get_functiondef('public.set_product_reporting_attributes(uuid,text,numeric,text)'::regprocedure),
   'afyadawa_auth_impl\.([a-z0-9_]+)\('))[1];
 impl:=to_regprocedure(format('afyadawa_auth_impl.%I(uuid,text,numeric,text)',source_name));
 IF impl IS NULL THEN RAISE EXCEPTION 'Product reporting implementation not found'; END IF;
 d:=pg_get_functiondef(impl);
 old:='PERFORM require_business_permission(p.pharmacy_id,NULL,''products.edit'',true);';
 new:='PERFORM require_business_permission(p.pharmacy_id,p.branch_id,''products.edit'',true);';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Product reporting permission scope changed'; END IF;
 d:=replace(d,old,new); EXECUTE d;
END $$;

DO $$ DECLARE d text; old text; new text; BEGIN
 SELECT pg_get_functiondef('public.set_product_storage_requirement(uuid,text)'::regprocedure) INTO d;
 old:='has_business_permission(p.pharmacy_id,null,''products.edit'',true) OR has_business_permission(p.pharmacy_id,null,''quality.manage'',true)';
 new:='has_business_permission(p.pharmacy_id,p.branch_id,''products.edit'',true) OR has_business_permission(p.pharmacy_id,p.branch_id,''quality.manage'',true)';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Product storage permission scope changed'; END IF;
 d:=replace(d,old,new); EXECUTE d;
END $$;

-- A branch-scoped remove archives every local product copy, including products
-- with no current stock. It never writes off stock or operational history.
DO $$ DECLARE d text; needle text; insert_text text; BEGIN
 SELECT pg_get_functiondef('public.delete_inventory_products(uuid,uuid,uuid[],boolean,text,uuid)'::regprocedure) INTO d;
 needle:='UPDATE pg_temp.inventory_delete_selection s SET reason=''other_branch'' WHERE reason IS NULL AND _branch IS NOT NULL AND EXISTS(SELECT 1 FROM inventory_batches b WHERE b.product_id=s.id AND b.branch_id IS DISTINCT FROM _branch);';
 insert_text:=needle||chr(10)||' UPDATE pg_temp.inventory_delete_selection s SET reason=''history'' WHERE s.reason IS NULL AND _branch IS NOT NULL AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_business AND business_type=''pharmacy'');';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Branch deletion classification changed'; END IF;
 d:=replace(d,needle,insert_text);
 EXECUTE d;
END $$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'schema'='public' AND f->>'name' IN ('workspace_products','enterprise_commit_import','delete_inventory_products')
   THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
  FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'schema'='public' AND f->>'name' IN ('submit_purchase_requisition','update_workspace_prices','set_product_storage_requirement')
   THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
  FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;

