-- Both writers and the POS use the same Tanzanian expiry calendar.
ALTER FUNCTION public.create_sale(uuid,uuid,jsonb,text,numeric,text) SET TimeZone TO 'Africa/Dar_es_Salaam';
CREATE OR REPLACE FUNCTION public.transfer_available_qty(_product uuid,_branch uuid,_exclude uuid DEFAULT NULL) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET TimeZone='Africa/Dar_es_Salaam' AS $$
 SELECT greatest(0,afyadawa_private.transfer_available_without_continuity(_product,_branch,_exclude)-coalesce(
 (SELECT sum(quantity)::int FROM afyadawa_private.continuity_reservations WHERE product_id=_product AND branch_id=_branch AND expiry_date>=current_date),0))
$$;
