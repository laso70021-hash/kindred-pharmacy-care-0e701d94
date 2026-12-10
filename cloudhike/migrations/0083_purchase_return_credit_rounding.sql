-- Allocate invoice VAT exactly across receipt items and partial returns.
CREATE FUNCTION afyadawa_private.purchasing_return_credit(_item uuid,_quantity integer) RETURNS numeric
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE ri afyadawa_private.purchasing_receipt_items;net numeric;gross numeric;before_net numeric;share numeric;used_qty integer;used_credit numeric;BEGIN
 SELECT * INTO ri FROM afyadawa_private.purchasing_receipt_items WHERE id=_item;
 SELECT sum(quantity*unit_cost),coalesce(sum(quantity*unit_cost) FILTER(WHERE id<ri.id),0) INTO net,before_net FROM afyadawa_private.purchasing_receipt_items WHERE receipt_id=ri.receipt_id;
 SELECT net+round(net*tax_rate/100,2) INTO gross FROM afyadawa_private.purchasing_receipts WHERE id=ri.receipt_id;
 IF net=0 THEN RETURN 0; END IF;
 share:=round(gross*(before_net+ri.quantity*ri.unit_cost)/net,2)-round(gross*before_net/net,2);
 SELECT coalesce(sum(quantity),0),coalesce(sum(credit),0) INTO used_qty,used_credit FROM afyadawa_private.purchasing_returns WHERE item_id=_item AND status IN ('pending','approved');
 IF _quantity+used_qty=ri.quantity THEN RETURN greatest(0,share-used_credit); END IF;
 RETURN greatest(0,least(share-used_credit,round(share*_quantity/ri.quantity,2)));
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.purchasing_return_credit(uuid,integer) FROM PUBLIC;
DO $$ DECLARE d text;needle text:='round(qty*ri.unit_cost*(1+r.tax_rate/100),2)';BEGIN
 SELECT pg_get_functiondef('public.supplier_purchasing_action(uuid,uuid,text,jsonb,uuid)'::regprocedure) INTO d;
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review purchase return credit integration'; END IF;
 EXECUTE replace(d,needle,'afyadawa_private.purchasing_return_credit(ri.id,qty)');
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'='supplier_purchasing_action' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.supplier_purchasing_action(uuid,uuid,text,jsonb,uuid)'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
