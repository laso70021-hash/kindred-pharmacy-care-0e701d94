-- Supplier responsibilities reuse the existing profile/membership model.
-- Installing profiles never assigns an employee or changes existing profiles.
DO $$ DECLARE definition text; BEGIN
 IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF;
 IF to_regprocedure('afyadawa_private.legacy_permission_codes_v1()') IS NULL THEN
  definition:=pg_get_functiondef('public.business_permission_codes()'::regprocedure);
  EXECUTE replace(definition,'public.business_permission_codes()','afyadawa_private.legacy_permission_codes_v1()');
 END IF;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.legacy_permission_codes_v1() FROM PUBLIC;
CREATE OR REPLACE FUNCTION public.business_permission_codes() RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path=public,pg_temp AS $$
 SELECT ARRAY(SELECT DISTINCT code FROM unnest(afyadawa_private.legacy_permission_codes_v1()||ARRAY['orders.process','orders.support','quotations.manage','finance.reconcile','warehouse.fulfill','dispatch.manage','quality.manage','crm.view','crm.manage','crm.assign','crm.organization','documents.invoice','documents.receipt','documents.proforma','documents.delivery_note','documents.label']) code ORDER BY code)
$$;

-- Keep all original transactional quote and FIFO allocation code. Only replace
-- their coarse authorization guards with purpose-specific permissions.
DO $$ DECLARE definition text; old_guard text; BEGIN
 definition:=pg_get_functiondef('afyadawa_auth_impl.source_64353304c92edff93a7c(uuid,jsonb,text,boolean)'::regprocedure);
 old_guard:='''procurement.manage'',true';
 IF strpos(definition,old_guard)>0 THEN
  definition:=replace(definition,old_guard,'''quotations.manage'',true');
  definition:=replace(definition,'IF NOT public.can_write_pharmacy(_o.supplier_id, ARRAY[''manager'',''inventory_manager'']::user_role[]) THEN','IF NOT public.pharmacy_is_current(_o.supplier_id) THEN');
  EXECUTE definition;
 END IF;
 definition:=pg_get_functiondef('afyadawa_auth_impl.source_ba09caa74d28d3855968(uuid,text,text)'::regprocedure);
 IF strpos(definition,old_guard)>0 THEN
  definition:=replace(definition,old_guard,'''finance.reconcile'',true');
  definition:=replace(definition,'not public.can_access_branch(o.supplier_id,null) or not public.can_write_pharmacy(o.supplier_id,array[''manager'',''inventory_manager'']::public.user_role[])','not public.can_access_branch(o.supplier_id,null) or not public.pharmacy_is_current(o.supplier_id)');
  definition:=replace(definition,'if o.status<>''payment_submitted'' then','if o.reviewed_by=auth.uid() and not (public.is_platform_admin() or public.is_pharmacy_owner(o.supplier_id)) then raise exception ''A different authorized finance reviewer must verify payment'' using errcode=''42501''; end if; if o.status<>''payment_submitted'' then');
  EXECUTE definition;
 END IF;
END $$;

-- Preserve existing supplier quotation and finance access when it was already
-- explicitly granted. Inventory-only profiles do not acquire reconciliation.
DO $$ DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 UPDATE pharmacy_access_roles r SET permissions=ARRAY(SELECT DISTINCT x FROM unnest(r.permissions||CASE WHEN 'procurement.manage'=ANY(r.permissions) AND r.legacy_role='manager' THEN ARRAY['quotations.manage'] ELSE ARRAY[]::text[] END||CASE WHEN 'reports.finance'=ANY(r.permissions) AND ('procurement.manage'=ANY(r.permissions) OR r.legacy_role='accountant') THEN ARRAY['finance.reconcile'] ELSE ARRAY[]::text[] END||CASE WHEN 'documents.view'=ANY(r.permissions) AND r.legacy_role IN ('manager','accountant') THEN ARRAY['documents.invoice','documents.receipt','documents.proforma','documents.delivery_note','documents.label'] WHEN 'documents.view'=ANY(r.permissions) AND r.legacy_role='inventory_manager' THEN ARRAY['documents.delivery_note','documents.label'] ELSE ARRAY[]::text[] END) x ORDER BY x)
 WHERE r.code NOT LIKE 'supplier_%' AND EXISTS(SELECT 1 FROM pharmacies p WHERE p.id=r.pharmacy_id AND p.business_type='supplier');
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
END $$;

CREATE OR REPLACE FUNCTION afyadawa_private.supplier_document_allowed(_pharmacy uuid,_type text,_branch uuid DEFAULT NULL,_write boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT has_business_permission(_pharmacy,_branch,CASE _type WHEN 'invoice' THEN 'documents.invoice' WHEN 'receipt' THEN 'documents.receipt' WHEN 'proforma' THEN 'documents.proforma' WHEN 'quotation' THEN 'documents.proforma' WHEN 'delivery_note' THEN 'documents.delivery_note' WHEN 'label' THEN 'documents.label' ELSE '__unsupported_document' END,_write)
$$;
REVOKE ALL ON FUNCTION afyadawa_private.supplier_document_allowed(uuid,text,uuid,boolean) FROM PUBLIC;
CREATE OR REPLACE FUNCTION afyadawa_private.guard_supplier_document_type() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE p uuid; t text; sale uuid; branch uuid;
BEGIN
 IF TG_OP='DELETE' THEN p:=OLD.pharmacy_id;t:=OLD.doc_type;sale:=OLD.source_sale_id; ELSE p:=NEW.pharmacy_id;t:=NEW.doc_type;sale:=NEW.source_sale_id; END IF;
 IF EXISTS(SELECT 1 FROM pharmacies WHERE id=p AND business_type='supplier') THEN
  SELECT branch_id INTO branch FROM sales WHERE id=sale AND pharmacy_id=p;
  IF NOT afyadawa_private.supplier_document_allowed(p,t,branch,true) AND NOT (sale IS NOT NULL AND has_business_permission(p,branch,'sales.receipts',true) AND EXISTS(SELECT 1 FROM sales WHERE id=sale AND cashier_id=auth.uid())) THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Missing supplier document permission: documents.'||t;
  END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.guard_supplier_document_type() FROM PUBLIC;
DROP TRIGGER IF EXISTS supplier_document_type_guard ON business_documents;
CREATE TRIGGER supplier_document_type_guard BEFORE INSERT OR UPDATE OR DELETE ON business_documents FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_supplier_document_type();
DROP POLICY IF EXISTS supplier_document_type_read ON business_documents;
CREATE POLICY supplier_document_type_read ON business_documents AS RESTRICTIVE FOR SELECT USING (
 current_setting('afyadawa.rpc_definer',true)='on'
 OR NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=pharmacy_id AND business_type='supplier')
 OR afyadawa_private.supplier_document_allowed(pharmacy_id,doc_type,(SELECT branch_id FROM sales WHERE id=source_sale_id),false)
 OR (source_sale_id IS NOT NULL AND EXISTS(SELECT 1 FROM sales WHERE id=source_sale_id AND cashier_id=auth.uid() AND has_business_permission(pharmacy_id,branch_id,'sales.receipts',false)))
);

CREATE OR REPLACE FUNCTION public.authorize_order_document(_order uuid,_type text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); o wholesale_orders; allowed boolean:=false; reason text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Sign in to open business documents'; END IF;
 IF _type NOT IN ('quotation','invoice','receipt','delivery_note') THEN RAISE EXCEPTION 'Unsupported order document'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO o FROM wholesale_orders WHERE id=_order;
 IF o.id IS NOT NULL THEN
  allowed:=(has_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.view',false) AND has_business_permission(o.buyer_pharmacy_id,o.branch_id,'prices.buying',false) AND has_business_permission(o.buyer_pharmacy_id,o.branch_id,'documents.view',false))
   OR (has_business_permission(o.supplier_id,null,'documents.view',false) AND afyadawa_private.supplier_document_allowed(o.supplier_id,_type,null,false));
 END IF;
 IF allowed AND NOT (CASE _type WHEN 'quotation' THEN o.status NOT IN ('quote_requested','cancelled') WHEN 'invoice' THEN o.status IN ('payment_submitted','confirmed','preparing','dispatched','in_transit','delivered','completed') WHEN 'receipt' THEN o.status IN ('confirmed','preparing','dispatched','in_transit','delivered','completed') WHEN 'delivery_note' THEN o.status IN ('dispatched','in_transit','delivered','completed') ELSE false END) THEN
  allowed:=false;reason:='This document is not available at the current order stage.';
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(CASE WHEN allowed THEN o.supplier_id ELSE NULL END,auth.uid(),CASE WHEN allowed THEN 'document_authorized' ELSE 'document_denied' END,'wholesale_order',_order::text,jsonb_build_object('type',_type));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
 RETURN jsonb_build_object('allowed',allowed,'reason',CASE WHEN allowed THEN NULL ELSE coalesce(reason,'This order document requires assigned document permissions for its business and type.') END);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
REVOKE ALL ON FUNCTION public.authorize_order_document(uuid,text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.install_supplier_role_profiles(_pharmacy uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); common text[]:=ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view'];
BEGIN
 PERFORM require_business_permission(_pharmacy,null,'staff.permissions',true);
 IF NOT (is_pharmacy_owner(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Only the owner can initialize supplier responsibility profiles'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier') THEN RAISE EXCEPTION 'Supplier business required'; END IF;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default)
 SELECT _pharmacy,'supplier_'||code,name,legacy::public.user_role,common||permissions,false FROM (VALUES
 ('manager','Supplier Manager','manager',ARRAY['dashboard.organization','products.view','inventory.view','inventory.batches','inventory.alerts','procurement.view','procurement.manage','prices.selling','prices.buying','orders.process','quotations.manage','warehouse.fulfill','dispatch.manage','deliveries.view','deliveries.manage','reports.view','reports.analytics','reports.ranking','staff.view','documents.view','documents.export','documents.delivery_note','documents.label','crm.view','crm.manage','crm.organization']),
 ('sales_orders','Sales & Orders Officer','manager',ARRAY['products.view','prices.selling','procurement.view','orders.process','orders.support','crm.view','crm.manage']),
 ('quotation','Quotation Officer','manager',ARRAY['products.view','prices.selling','procurement.view','quotations.manage','documents.view','documents.edit','documents.export','documents.proforma']),
 ('catalogue','Product Catalogue Officer','inventory_manager',ARRAY['products.view','products.catalogue','products.create','products.edit','products.import','products.export','prices.selling','prices.buying','documents.view','documents.upload','documents.analyze','documents.import']),
 ('inventory','Supplier Inventory Manager','inventory_manager',ARRAY['products.view','products.catalogue','inventory.view','inventory.batches','inventory.alerts','inventory.receive','inventory.adjust','inventory.transfer','inventory.dispatch','inventory.valuation','prices.buying','prices.selling','procurement.view','procurement.manage','procurement.receive','suppliers.view','reports.view','reports.export']),
 ('warehouse','Warehouse Officer','inventory_manager',ARRAY['products.view','inventory.view','inventory.batches','inventory.dispatch','warehouse.fulfill']),
 ('dispatch','Dispatch & Logistics Officer','manager',ARRAY['dispatch.manage','deliveries.view','deliveries.manage','documents.view','documents.export','documents.delivery_note','documents.label']),
 ('driver','Delivery Driver / Rider','delivery_rider',ARRAY['deliveries.view','deliveries.manage']),
 ('finance','Accountant / Finance Officer','accountant',ARRAY['dashboard.organization','products.view','prices.selling','prices.buying','procurement.view','finance.reconcile','sales.history','sales.receipts','reports.view','reports.finance','reports.organization','reports.export','reports.profit','expenses.manage','documents.view','documents.edit','documents.export','documents.invoice','documents.receipt']),
 ('support','Customer Support Officer','manager',ARRAY['orders.support','dashboard.organization']),
 ('quality','Pharmacist / Quality Assurance Officer','pharmacist',ARRAY['products.view','inventory.view','inventory.batches','inventory.alerts','quality.manage','documents.view','documents.upload','documents.analyze','documents.export'])
 ) t(code,name,legacy,permissions) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id) VALUES(_pharmacy,auth.uid(),'supplier_profiles_initialized','pharmacy_access_roles',_pharmacy::text);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
REVOKE ALL ON FUNCTION public.install_supplier_role_profiles(uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions') f WHERE f->>'name' NOT IN ('business_permission_codes','install_supplier_role_profiles','authorize_order_document')) ||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('business_permission_codes','install_supplier_role_profiles','authorize_order_document'))) WHERE singleton;

