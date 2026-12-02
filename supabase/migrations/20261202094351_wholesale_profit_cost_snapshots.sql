ALTER TABLE public.wholesale_order_items ADD COLUMN report_total_cost numeric CHECK(report_total_cost IS NULL OR (report_total_cost>=0 AND report_total_cost::text NOT IN ('NaN','Infinity','-Infinity')));
CREATE FUNCTION public.guard_wholesale_cost_snapshot() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF TG_OP='INSERT' AND NEW.report_total_cost IS NOT NULL THEN RAISE EXCEPTION 'Cost snapshots are recorded at fulfillment only'; END IF;
 IF TG_OP='UPDATE' AND NEW.report_total_cost IS DISTINCT FROM OLD.report_total_cost AND (pg_trigger_depth()<2 OR current_setting('app.wholesale_transfer',true) IS DISTINCT FROM 'on' OR OLD.report_total_cost IS NOT NULL) THEN RAISE EXCEPTION 'Recorded fulfillment costs are immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_wholesale_profit_snapshot BEFORE INSERT OR UPDATE ON public.wholesale_order_items FOR EACH ROW EXECUTE FUNCTION public.guard_wholesale_cost_snapshot();
CREATE FUNCTION public.capture_wholesale_cost_snapshots() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE item record; consumed numeric; recorded_cost numeric;
BEGIN
 IF NEW.status='confirmed' AND OLD.status IS DISTINCT FROM 'confirmed' THEN
  FOR item IN SELECT * FROM public.wholesale_order_items WHERE order_id=NEW.id AND report_total_cost IS NULL FOR UPDATE LOOP
   IF (SELECT count(*) FROM public.wholesale_order_items WHERE order_id=NEW.id AND supplier_product_id=item.supplier_product_id)<>1 THEN CONTINUE; END IF;
   SELECT sum(-m.quantity),sum(-m.quantity*b.cost_per_unit) INTO consumed,recorded_cost FROM public.stock_movements m
   JOIN public.inventory_batches b ON b.id=m.batch_id AND b.pharmacy_id=NEW.supplier_id
   WHERE m.reference_id=NEW.id AND m.pharmacy_id=NEW.supplier_id AND m.product_id=item.supplier_product_id AND m.movement_type='wholesale_out' AND m.quantity<0;
   IF consumed=item.quantity AND recorded_cost IS NOT NULL THEN UPDATE public.wholesale_order_items SET report_total_cost=recorded_cost WHERE id=item.id; END IF;
  END LOOP;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER capture_wholesale_profit_costs AFTER UPDATE OF status ON public.wholesale_orders FOR EACH ROW EXECUTE FUNCTION public.capture_wholesale_cost_snapshots();
REVOKE ALL ON FUNCTION public.guard_wholesale_cost_snapshot(),public.capture_wholesale_cost_snapshots() FROM PUBLIC,anon,authenticated;
COMMENT ON COLUMN public.wholesale_order_items.report_total_cost IS 'Immutable fulfillment cost from consumed stock movements. NULL means unavailable; historical current-cost backfill is prohibited.';
NOTIFY pgrst,'reload schema';
