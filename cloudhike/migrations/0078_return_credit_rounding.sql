-- Keep fractional credits exact when an earlier request is withdrawn or rejected.
DO $$ DECLARE d text;needle text;BEGIN
 SELECT pg_get_functiondef('public.request_sales_return(uuid,text,uuid,uuid,uuid,integer,text,uuid)'::regprocedure) INTO d;
 needle:='refund:=round((line->>''credited_total'')::numeric*(used+_quantity)/(line->>''quantity'')::numeric,2)-round((line->>''credited_total'')::numeric*used/(line->>''quantity'')::numeric,2);';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review cumulative return-credit integration'; END IF;
 EXECUTE replace(d,needle,'refund:=round(coalesce((line->>''credited_total'')::numeric,0)*(used+_quantity)/(line->>''quantity'')::numeric,2)-coalesce((SELECT sum(credit) FROM afyadawa_private.sales_returns WHERE channel=_channel AND source_id=_source AND item_id=_item AND status NOT IN (''rejected'',''cancelled'')),0);');
 SELECT pg_get_functiondef('public.update_sales_return(uuid,uuid,text,text)'::regprocedure) INTO d;
 needle:='PERFORM notify_user(r.requested_by,r.requester_business,''info'',''Sales return ''||_action,r.number,''#sales-returns'');';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review return notification integration'; END IF;
 EXECUTE replace(d,needle,needle||E'\n IF r.requester_business<>r.seller_id THEN PERFORM notify_user((SELECT owner_id FROM pharmacies WHERE id=r.seller_id),r.seller_id,''info'',''Sales return ''||_action,r.number,''#sales-returns''); END IF;');
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name' IN ('request_sales_return','update_sales_return') THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef((f->>'signature')::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
