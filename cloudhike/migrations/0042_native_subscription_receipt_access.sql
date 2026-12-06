-- Checkout validates native private uploads; submitting proof keeps trial access unchanged.
DO $$ DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('afyadawa_auth_impl.source_176d61c3b58b12d88e68(uuid,text,integer,text,text,text,numeric)'::regprocedure) INTO definition;
 IF position('FROM storage.objects WHERE bucket_id=''payment-receipts'' AND name=_receipt_path' IN definition)=0 THEN RAISE EXCEPTION 'Unexpected checkout receipt validator'; END IF;
 definition:=replace(definition,'FROM storage.objects WHERE bucket_id=''payment-receipts'' AND name=_receipt_path','FROM afyadawa_primary.file_links WHERE bucket=''payment-receipts'' AND path=_receipt_path AND owner_id=auth.uid()');
 EXECUTE definition;
END $$;
