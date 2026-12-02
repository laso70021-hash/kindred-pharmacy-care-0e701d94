CREATE TABLE afyadawa_private.wholesale_cost_snapshots (
 item_id uuid PRIMARY KEY REFERENCES public.wholesale_order_items(id) ON DELETE CASCADE,
 total_cost numeric NOT NULL CHECK(total_cost>=0 AND total_cost::text NOT IN ('NaN','Infinity','-Infinity')),
 recorded_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE afyadawa_private.wholesale_cost_snapshots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_private.wholesale_cost_snapshots FROM PUBLIC,anon,authenticated;
INSERT INTO afyadawa_private.wholesale_cost_snapshots(item_id,total_cost) SELECT id,report_total_cost FROM public.wholesale_order_items WHERE report_total_cost IS NOT NULL;
DROP TRIGGER guard_wholesale_profit_snapshot ON public.wholesale_order_items;
DROP FUNCTION public.guard_wholesale_cost_snapshot();
CREATE OR REPLACE FUNCTION public.capture_wholesale_cost_snapshots() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE item record; consumed numeric; recorded_cost numeric;
BEGIN
 IF NEW.status='confirmed' AND OLD.status IS DISTINCT FROM 'confirmed' THEN
  FOR item IN SELECT i.* FROM public.wholesale_order_items i WHERE i.order_id=NEW.id AND NOT EXISTS(SELECT 1 FROM afyadawa_private.wholesale_cost_snapshots c WHERE c.item_id=i.id) FOR UPDATE LOOP
   IF (SELECT count(*) FROM public.wholesale_order_items WHERE order_id=NEW.id AND supplier_product_id=item.supplier_product_id)<>1 THEN CONTINUE; END IF;
   SELECT sum(-m.quantity),sum(-m.quantity*b.cost_per_unit) INTO consumed,recorded_cost FROM public.stock_movements m
   JOIN public.inventory_batches b ON b.id=m.batch_id AND b.pharmacy_id=NEW.supplier_id
   WHERE m.reference_id=NEW.id AND m.pharmacy_id=NEW.supplier_id AND m.product_id=item.supplier_product_id AND m.movement_type='wholesale_out' AND m.quantity<0;
   IF consumed=item.quantity AND recorded_cost IS NOT NULL THEN INSERT INTO afyadawa_private.wholesale_cost_snapshots(item_id,total_cost) VALUES(item.id,recorded_cost) ON CONFLICT DO NOTHING; END IF;
  END LOOP;
 END IF;
 RETURN NEW;
END $$;
ALTER TABLE public.wholesale_order_items DROP COLUMN report_total_cost;
CREATE FUNCTION public.wholesale_product_profit_costs(_pharmacy uuid,_starts_at timestamptz,_ends_at timestamptz)
RETURNS TABLE(item_id uuid,total_cost numeric) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.user_belongs_to_pharmacy(_pharmacy)
 OR NOT public.has_business_permission(_pharmacy,NULL,'procurement.view',false)
 OR NOT public.has_business_permission(_pharmacy,NULL,'prices.selling',false)
 OR NOT public.has_business_permission(_pharmacy,NULL,'prices.buying',false)
 OR NOT public.has_business_permission(_pharmacy,NULL,'reports.finance',false) THEN RAISE EXCEPTION 'Supplier profit access denied'; END IF;
 IF _starts_at IS NULL OR _ends_at IS NULL OR _ends_at<=_starts_at OR _ends_at-_starts_at>interval '370 days' THEN RAISE EXCEPTION 'Invalid profit reporting window'; END IF;
 RETURN QUERY SELECT c.item_id,c.total_cost FROM afyadawa_private.wholesale_cost_snapshots c JOIN public.wholesale_order_items i ON i.id=c.item_id JOIN public.wholesale_orders o ON o.id=i.order_id
 WHERE o.supplier_id=_pharmacy AND o.status IN ('confirmed','preparing','dispatched','in_transit','delivered','completed') AND o.reviewed_at>=_starts_at AND o.reviewed_at<_ends_at;
END $$;
REVOKE ALL ON FUNCTION public.wholesale_product_profit_costs(uuid,timestamptz,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wholesale_product_profit_costs(uuid,timestamptz,timestamptz) TO authenticated;
DO $$ DECLARE definition text; BEGIN
 definition:=pg_get_functiondef('public.reporting_source(uuid,jsonb,text,timestamptz)'::regprocedure);
 IF position('''unit_cost'',NULL' IN definition)=0 THEN RAISE EXCEPTION 'Reporting source contract changed; review required'; END IF;
 definition:=replace(definition,'''unit_cost'',NULL','''unit_cost'',CASE WHEN profit AND i.quantity>0 THEN (SELECT c.total_cost/i.quantity FROM afyadawa_private.wholesale_cost_snapshots c WHERE c.item_id=i.id) END');
 EXECUTE definition;
END $$;
NOTIFY pgrst,'reload schema';
