-- Support the existing guarded import and deletion paths without changing identity,
-- permissions, quantities, history, fingerprints or transaction boundaries.
-- SKU remains non-unique: existing imported identities must not be merged here.
CREATE INDEX products_business_sku_lookup ON public.products(pharmacy_id,sku);
CREATE INDEX inventory_batches_product_lookup ON public.inventory_batches(product_id);
CREATE INDEX stock_movements_batch_lookup ON public.stock_movements(batch_id) WHERE batch_id IS NOT NULL;
CREATE INDEX stock_movements_product_lookup ON public.stock_movements(product_id);
CREATE INDEX product_identifiers_product_lookup ON afyadawa_private.product_identifiers(product_id);
CREATE INDEX enterprise_product_codes_product_lookup ON afyadawa_private.enterprise_product_codes(product_id);
