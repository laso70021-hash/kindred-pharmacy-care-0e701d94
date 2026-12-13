-- Enterprise payment proofs use the business agreement, never a public list price.
-- Existing receipts keep their original terms; only new Enterprise proofs get a snapshot.
ALTER TABLE public.subscription_payments ADD COLUMN checkout_details jsonb;

CREATE OR REPLACE FUNCTION public.subscription_checkout_quote(_pharmacy uuid,_plan_slug text,_months integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');p subscription_plans;
 cfg afyadawa_private.enterprise_configurations;answer jsonb;reason text;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF NOT can_manage_business_subscription(_pharmacy) THEN RAISE EXCEPTION 'Business owner required' USING ERRCODE='42501';END IF;
 IF _plan_slug IS DISTINCT FROM 'enterprise' THEN
  answer:=afyadawa_auth_impl.source_9424e33925c245255bac(_pharmacy,_plan_slug,_months);
 ELSE
  SELECT * INTO p FROM subscription_plans WHERE slug='enterprise' AND is_active;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Enterprise Elite is currently unavailable';END IF;
  SELECT * INTO cfg FROM afyadawa_private.enterprise_configurations WHERE business_id=_pharmacy;
  reason:=CASE
   WHEN cfg.business_id IS NULL OR NOT cfg.active OR cfg.price_tzs IS NULL THEN 'Contact Admin to agree your Enterprise Elite price and service term. Admin manages this in Enterprise Elite.'
   WHEN cfg.price_tzs=0 THEN 'Your current Enterprise Elite agreement has no payment due. Contact Admin to arrange a renewal quote.'
   WHEN cfg.ends_at<=now() THEN 'Your Enterprise Elite service term has ended. Contact Admin to agree a new service end date before paying.'
   WHEN cfg.billing_period='custom' AND cfg.ends_at IS NULL THEN 'Contact Admin to set the service end date for your custom Enterprise Elite agreement.' END;
  answer:=jsonb_build_object('plan_id',p.id,'plan_name',p.name,'months',CASE WHEN cfg.billing_period='monthly' THEN 1 ELSE 12 END,
   'amount',CASE WHEN reason IS NULL THEN cfg.price_tzs ELSE 0 END,'subtotal',CASE WHEN reason IS NULL THEN cfg.price_tzs ELSE 0 END,
   'discount',0,'first_year_offer',false,'renewal_annual',0,'custom_pricing',true,
   'requires_quote',reason IS NOT NULL,'message',reason,'billing_period',coalesce(cfg.billing_period,'custom'),
   'service_ends_at',cfg.ends_at,'agreement_revision',cfg.revision);
 END IF;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.submit_subscription_checkout(_pharmacy uuid,_plan_slug text,_months integer,_method text,_reference text,_receipt_path text,_expected_amount numeric)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');q jsonb;answer uuid;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF NOT can_manage_business_subscription(_pharmacy) THEN RAISE EXCEPTION 'Business owner required' USING ERRCODE='42501';END IF;
 -- Admin agreement edits and payment submissions share the business lock.
 PERFORM 1 FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 q:=subscription_checkout_quote(_pharmacy,_plan_slug,_months);
 IF coalesce((q->>'requires_quote')::boolean,false) THEN RAISE EXCEPTION '%',q->>'message';END IF;
 answer:=afyadawa_auth_impl.source_176d61c3b58b12d88e68(_pharmacy,_plan_slug,(q->>'months')::integer,_method,_reference,_receipt_path,_expected_amount);
 IF coalesce((q->>'custom_pricing')::boolean,false) THEN
  UPDATE subscription_payments SET checkout_details=q WHERE id=answer;
 END IF;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

-- An administrator must review the same agreement the customer submitted.
-- Custom service dates must not turn into an automatic one-year extension.
DO $$ DECLARE d text;needle text;BEGIN
 SELECT pg_get_functiondef('afyadawa_auth_impl.source_6723092a11a24eae7c66(uuid,text,text)'::regprocedure) INTO d;
 needle:='  IF _decision = ''confirm'' THEN
    UPDATE public.subscription_payments';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Payment review boundary changed';END IF;
 d:=replace(d,needle,$patch$  IF _decision = 'confirm' AND coalesce((v_pay.checkout_details->>'custom_pricing')::boolean,false) THEN
    IF NOT EXISTS(SELECT 1 FROM afyadawa_private.enterprise_configurations e
      WHERE e.business_id=v_pay.pharmacy_id AND e.active
        AND e.revision=(v_pay.checkout_details->>'agreement_revision')::integer
        AND e.price_tzs=v_pay.amount_tzs AND e.billing_period=v_pay.checkout_details->>'billing_period'
        AND e.ends_at IS NOT DISTINCT FROM (v_pay.checkout_details->>'service_ends_at')::timestamptz
        AND (e.ends_at IS NULL OR e.ends_at>now())) THEN
      RAISE EXCEPTION 'Enterprise agreement changed or expired. Review the agreement and request a new payment proof';
    END IF;
  END IF;
  IF _decision = 'confirm' THEN
    UPDATE public.subscription_payments$patch$);
 needle:='GREATEST(COALESCE(subscription_ends_at, now()), now()) + make_interval(months => v_pay.period_months)';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Payment service date boundary changed';END IF;
 d:=replace(d,needle,$patch$CASE WHEN v_pay.checkout_details->>'service_ends_at' IS NOT NULL
      THEN greatest(coalesce(subscription_ends_at,now()),(v_pay.checkout_details->>'service_ends_at')::timestamptz)
      ELSE GREATEST(COALESCE(subscription_ends_at, now()), now()) + make_interval(months => v_pay.period_months) END$patch$);
 EXECUTE d;
END $$;

REVOKE ALL ON FUNCTION public.subscription_checkout_quote(uuid,text,integer),public.submit_subscription_checkout(uuid,text,integer,text,text,text,numeric) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'=ANY(ARRAY['subscription_checkout_quote','submit_subscription_checkout','review_subscription_payment'])
 THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
 FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
