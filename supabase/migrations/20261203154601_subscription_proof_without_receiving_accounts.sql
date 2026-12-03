-- A proof is an unverified claim, not a charge or subscription activation.
-- Receiving-account setup must not prevent owners submitting evidence of a prior payment.
do $migration$
declare original text; updated text;
begin
 original:=pg_get_functiondef('public.submit_subscription_checkout(uuid,text,integer,text,text,text,numeric)'::regprocedure);
 updated:=replace(original,$old$IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(configuration->'accounts','[]')) a WHERE a->>'method'=_method AND coalesce(a->>'number','')<>'') THEN RAISE EXCEPTION 'Payment method is not configured'; END IF;$old$,
 $new$IF _method IS NULL OR _method NOT IN ('mpesa','tigopesa','airtel_money','halopesa','bank_transfer') THEN RAISE EXCEPTION 'Choose the payment method you used'; END IF;$new$);
 if updated=original then raise exception 'Checkout contract changed; inspect before changing proof submission'; end if;
 updated:=replace(updated,$old$result::text,q);$old$,$new$result::text,q||jsonb_build_object('receiving_account_configured',EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(configuration->'accounts','[]')) a WHERE a->>'method'=_method AND coalesce(a->>'number','')<>'')));$new$);
 execute updated;
end $migration$;
notify pgrst,'reload schema';
