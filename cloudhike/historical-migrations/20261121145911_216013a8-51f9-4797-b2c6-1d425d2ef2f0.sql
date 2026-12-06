REVOKE EXECUTE ON FUNCTION public.transfer_available_qty(uuid,uuid,uuid) FROM authenticated;
CREATE INDEX IF NOT EXISTS stb_item_idx ON public.stock_transfer_batches(item_id);
CREATE INDEX IF NOT EXISTS stb_src_idx ON public.stock_transfer_batches(source_batch_id);
CREATE INDEX IF NOT EXISTS sti_transfer_idx ON public.stock_transfer_items(transfer_id);
CREATE INDEX IF NOT EXISTS sti_product_idx ON public.stock_transfer_items(product_id);
CREATE INDEX IF NOT EXISTS ste_transfer_idx ON public.stock_transfer_events(transfer_id);
CREATE INDEX IF NOT EXISTS st_from_idx ON public.stock_transfers(from_branch_id);
CREATE INDEX IF NOT EXISTS st_to_idx ON public.stock_transfers(to_branch_id);