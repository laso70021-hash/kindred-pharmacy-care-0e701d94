-- Source-only integration checks. No fixtures survive this transaction.
BEGIN;
SELECT set_config('request.jwt.claims','{"role":"service_role"}',true);
CREATE TABLE public.__cloudhike_verify(id uuid PRIMARY KEY,amount numeric(22,4));
SELECT public.prepare_cloudhike_mirror();
INSERT INTO public.__cloudhike_verify VALUES('00000000-0000-0000-0000-000000000001',123456789012345678.1234);
UPDATE public.__cloudhike_verify SET amount=amount+1;
DELETE FROM public.__cloudhike_verify;
TRUNCATE public.__cloudhike_verify;
DO $$ BEGIN
  IF (SELECT count(*) FROM afyadawa_private.cloudhike_change_queue WHERE table_name='__cloudhike_verify')<>4
    THEN RAISE EXCEPTION 'Change capture failed'; END IF;
  IF (SELECT count(DISTINCT transaction_id) FROM afyadawa_private.cloudhike_change_queue WHERE table_name='__cloudhike_verify')<>1
    THEN RAISE EXCEPTION 'Transaction grouping failed'; END IF;
  IF NOT (public.cloudhike_mirror_changes()->>'requiresSnapshot')::boolean
    THEN RAISE EXCEPTION 'Truncate recovery failed'; END IF;
END $$;
ROLLBACK;
