-- Financial values cannot be recovered through related tables or broad write policies.
DROP POLICY wholesale_read ON public.wholesale_orders;
CREATE POLICY wholesale_read ON public.wholesale_orders FOR SELECT TO authenticated USING(
 (has_business_permission(buyer_pharmacy_id,branch_id,'procurement.view') AND has_business_permission(buyer_pharmacy_id,branch_id,'prices.buying'))
 OR (has_business_permission(supplier_id,NULL,'procurement.view') AND has_business_permission(supplier_id,NULL,'prices.selling')));
DROP POLICY sales_read ON public.sales;
CREATE POLICY sales_read ON public.sales FOR SELECT TO authenticated USING(has_business_permission(pharmacy_id,branch_id,'sales.history') AND has_business_permission(pharmacy_id,branch_id,'prices.selling'));
DROP POLICY purchase_read ON public.purchase_orders;
DROP POLICY purchase_write ON public.purchase_orders;
CREATE POLICY purchase_read ON public.purchase_orders FOR SELECT TO authenticated USING(has_business_permission(pharmacy_id,NULL,'procurement.view') AND has_business_permission(pharmacy_id,NULL,'prices.buying'));
CREATE POLICY purchase_insert ON public.purchase_orders FOR INSERT TO authenticated WITH CHECK(has_business_permission(pharmacy_id,NULL,'procurement.manage',true));
CREATE POLICY purchase_update ON public.purchase_orders FOR UPDATE TO authenticated USING(has_business_permission(pharmacy_id,NULL,'procurement.manage',true)) WITH CHECK(has_business_permission(pharmacy_id,NULL,'procurement.manage',true));
CREATE POLICY purchase_delete ON public.purchase_orders FOR DELETE TO authenticated USING(has_business_permission(pharmacy_id,NULL,'procurement.manage',true));
DROP POLICY purchase_item_write ON public.purchase_order_items;
CREATE POLICY purchase_item_insert ON public.purchase_order_items FOR INSERT TO authenticated WITH CHECK(EXISTS(SELECT 1 FROM purchase_orders p WHERE p.id=purchase_order_items.purchase_order_id AND has_business_permission(p.pharmacy_id,NULL,'procurement.manage',true)));
CREATE POLICY purchase_item_update ON public.purchase_order_items FOR UPDATE TO authenticated USING(EXISTS(SELECT 1 FROM purchase_orders p WHERE p.id=purchase_order_items.purchase_order_id AND has_business_permission(p.pharmacy_id,NULL,'procurement.manage',true))) WITH CHECK(EXISTS(SELECT 1 FROM purchase_orders p WHERE p.id=purchase_order_items.purchase_order_id AND has_business_permission(p.pharmacy_id,NULL,'procurement.manage',true)));
CREATE POLICY purchase_item_delete ON public.purchase_order_items FOR DELETE TO authenticated USING(EXISTS(SELECT 1 FROM purchase_orders p WHERE p.id=purchase_order_items.purchase_order_id AND has_business_permission(p.pharmacy_id,NULL,'procurement.manage',true)));
DROP POLICY expenses_write ON public.expenses;
CREATE POLICY expenses_insert ON public.expenses FOR INSERT TO authenticated WITH CHECK(recorded_by=auth.uid() AND has_business_permission(pharmacy_id,NULL,'expenses.manage',true));
CREATE POLICY expenses_update ON public.expenses FOR UPDATE TO authenticated USING(has_business_permission(pharmacy_id,NULL,'expenses.manage',true)) WITH CHECK(has_business_permission(pharmacy_id,NULL,'expenses.manage',true));
CREATE POLICY expenses_delete ON public.expenses FOR DELETE TO authenticated USING(has_business_permission(pharmacy_id,NULL,'expenses.manage',true));
CREATE POLICY transfer_private_costs ON public.stock_transfer_batches AS RESTRICTIVE FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM stock_transfer_items i JOIN stock_transfers t ON t.id=i.transfer_id WHERE i.id=stock_transfer_batches.item_id AND (has_business_permission(t.pharmacy_id,t.from_branch_id,'prices.buying') OR has_business_permission(t.pharmacy_id,t.to_branch_id,'prices.buying'))));
CREATE POLICY document_price_permission ON public.business_documents AS RESTRICTIVE FOR SELECT TO authenticated USING(CASE WHEN source_sale_id IS NULL THEN has_business_permission(pharmacy_id,NULL,'prices.selling') ELSE EXISTS(SELECT 1 FROM sales s WHERE s.id=business_documents.source_sale_id AND s.pharmacy_id=business_documents.pharmacy_id AND has_business_permission(s.pharmacy_id,s.branch_id,'prices.selling')) END);
-- Put pg_temp last so temporary relation names cannot shadow privileged reads.
DO $$ DECLARE f record; BEGIN FOR f IN SELECT p.proname,oidvectortypes(p.proargtypes) args FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prosecdef LOOP EXECUTE format('ALTER FUNCTION public.%I(%s) SET search_path=public,pg_temp',f.proname,f.args); END LOOP; END $$;
NOTIFY pgrst,'reload schema';
