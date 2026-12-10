-- Payment entries notify authorized participants once, using the existing bell infrastructure.
CREATE FUNCTION afyadawa_private.notify_supplier_invoice_payment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE o wholesale_orders;recipient record;prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO STRICT o FROM wholesale_orders WHERE id=NEW.order_id;
 INSERT INTO wholesale_order_events(order_id,status,actor_id,note) VALUES(o.id,o.status,NEW.actor_id,'Payment recorded: TZS '||NEW.amount::text||' · '||NEW.method);
 FOR recipient IN
  SELECT u.user_id,side.pharmacy_id FROM (VALUES(o.buyer_pharmacy_id,o.branch_id,'prices.buying'::text),(o.supplier_id,NULL::uuid,'prices.selling'::text)) side(pharmacy_id,branch_id,price)
  CROSS JOIN LATERAL (SELECT owner_id user_id FROM pharmacies WHERE id=side.pharmacy_id UNION SELECT user_id FROM pharmacy_memberships WHERE pharmacy_id=side.pharmacy_id) u
  WHERE afyadawa_private.order_recipient(u.user_id,side.pharmacy_id,side.branch_id,side.price)
 LOOP
  PERFORM notify_user(recipient.user_id,recipient.pharmacy_id,'info','Order '||o.order_number||' · payment recorded','A confirmed invoice payment is available. Open order '||o.order_number||' to review the payment history and balance.','/pharmacy?id='||recipient.pharmacy_id||'#orders');
 END LOOP;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN NEW;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
CREATE TRIGGER notify_supplier_invoice_payment AFTER INSERT ON afyadawa_private.supplier_invoice_payments FOR EACH ROW EXECUTE FUNCTION afyadawa_private.notify_supplier_invoice_payment();
REVOKE ALL ON FUNCTION afyadawa_private.notify_supplier_invoice_payment() FROM PUBLIC;
