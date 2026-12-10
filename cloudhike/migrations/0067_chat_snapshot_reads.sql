-- Polling reads must not create operation-ledger writes on every refresh.
ALTER FUNCTION public.business_chat_snapshot(uuid,uuid,text) STABLE;
ALTER FUNCTION public.business_partner_online(uuid,uuid,text) STABLE;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name' IN ('business_chat_snapshot','business_partner_online') THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
