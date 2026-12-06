-- Internal reporting snapshots run only as triggers, never as public RPCs.
REVOKE ALL ON FUNCTION public.snapshot_sale_reporting() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.snapshot_sale_item_reporting() FROM PUBLIC, anon, authenticated;
NOTIFY pgrst, 'reload schema';
