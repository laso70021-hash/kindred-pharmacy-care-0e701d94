-- Export authorization writes an audit record and therefore must be volatile.
ALTER FUNCTION public.get_intelligence_report_export(uuid) VOLATILE;
NOTIFY pgrst, 'reload schema';
