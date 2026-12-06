CREATE TABLE afyadawa_private.chat_presence(
 buyer_id uuid REFERENCES public.pharmacies(id) ON DELETE CASCADE,
 supplier_id uuid REFERENCES public.pharmacies(id) ON DELETE CASCADE,
 user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
 side text NOT NULL CHECK(side IN ('buyer','supplier')),
 expires_at timestamptz NOT NULL,
 PRIMARY KEY(buyer_id,supplier_id,user_id,side)
);
ALTER TABLE afyadawa_private.chat_presence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_private.chat_presence FROM PUBLIC;
CREATE FUNCTION afyadawa_private.chat_heartbeat(_buyer uuid,_supplier uuid,_side text,_leave boolean DEFAULT false)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE answer boolean;
BEGIN
 IF NOT afyadawa_private.business_chat_access(_buyer,_supplier,_side) THEN RAISE EXCEPTION 'Conversation access required' USING errcode='42501'; END IF;
 DELETE FROM afyadawa_private.chat_presence WHERE expires_at<clock_timestamp();
 IF _leave THEN DELETE FROM afyadawa_private.chat_presence WHERE buyer_id=_buyer AND supplier_id=_supplier AND user_id=auth.uid() AND side=_side;
 ELSE INSERT INTO afyadawa_private.chat_presence VALUES(_buyer,_supplier,auth.uid(),_side,clock_timestamp()+interval '45 seconds') ON CONFLICT(buyer_id,supplier_id,user_id,side) DO UPDATE SET expires_at=excluded.expires_at; END IF;
 SELECT exists(SELECT 1 FROM afyadawa_private.chat_presence WHERE buyer_id=_buyer AND supplier_id=_supplier AND side<>_side AND expires_at>clock_timestamp()) INTO answer;
 RETURN answer;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.chat_heartbeat(uuid,uuid,text,boolean) FROM PUBLIC;
