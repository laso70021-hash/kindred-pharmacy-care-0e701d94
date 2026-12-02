-- Deleting private chat text must not erase a committed source fingerprint or business receipt.
ALTER TABLE public.covlo_document_reviews DROP CONSTRAINT covlo_document_reviews_thread_id_fkey;
ALTER TABLE public.covlo_document_reviews ALTER COLUMN thread_id DROP NOT NULL;
ALTER TABLE public.covlo_document_reviews ADD CONSTRAINT covlo_document_reviews_thread_id_fkey FOREIGN KEY(thread_id) REFERENCES public.covlo_threads(id) ON DELETE SET NULL;
