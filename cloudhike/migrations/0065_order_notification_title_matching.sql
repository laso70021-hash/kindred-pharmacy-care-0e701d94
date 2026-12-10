-- Order triggers put the order number in the title rather than the body.
DO $$ DECLARE definition text;needle text;BEGIN
 SELECT pg_get_functiondef('public.acknowledge_supplier_orders(uuid,jsonb)'::regprocedure) INTO definition;
 needle:='(strpos(coalesce(body,''''),o.order_number)>0 OR strpos(coalesce(link,''''),o.id::text)>0)';
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Review order alert matching before migration'; END IF;
 EXECUTE replace(definition,needle,'(strpos(coalesce(title,''''),''Order ''||o.order_number||'' ·'')=1 OR strpos(coalesce(body,''''),o.order_number)>0 OR strpos(coalesce(link,''''),o.id::text)>0)');
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='acknowledge_supplier_orders' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.acknowledge_supplier_orders(uuid,jsonb)'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
