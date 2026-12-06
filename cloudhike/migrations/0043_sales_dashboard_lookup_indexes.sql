-- Correlated, RLS-protected sales projections must locate their child rows
-- without scanning every tenant's sale items and payments for each invoice.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment='development') THEN RAISE EXCEPTION 'Verified development target required'; END IF;
END $$;
CREATE INDEX IF NOT EXISTS sale_items_sale_lookup ON public.sale_items(sale_id);
CREATE INDEX IF NOT EXISTS sale_payments_sale_date_lookup ON public.sale_payments(sale_id,paid_at);
CREATE INDEX IF NOT EXISTS sale_payments_date_lookup ON public.sale_payments(paid_at);
