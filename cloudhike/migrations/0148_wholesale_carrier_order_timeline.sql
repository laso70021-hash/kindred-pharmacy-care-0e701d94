-- Show carrier updates to both businesses in the shared order history.
-- The shipment event is already committed in the same transaction, so this
-- records its exact stage and note only after the order-status sync trigger ran.
CREATE FUNCTION afyadawa_private.record_wholesale_carrier_order_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
DECLARE
  prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
  target_order_id uuid;
  order_status text;
  carrier_status text;
  stage text;
BEGIN
  IF NEW.action NOT IN ('external_transport_update','delivery_status_corrected') THEN
    RETURN NEW;
  END IF;

  SELECT j.wholesale_order_id,o.status,j.carrier_status
    INTO target_order_id,order_status,carrier_status
  FROM delivery_jobs j
  JOIN wholesale_orders o ON o.id=j.wholesale_order_id
  WHERE j.id=NEW.job_id;
  IF target_order_id IS NULL THEN RETURN NEW; END IF;

  stage:=CASE coalesce(carrier_status,NEW.tracking_stage,NEW.new_status,NEW.status)
    WHEN 'pending' THEN 'Order received by carrier'
    WHEN 'ready_for_pickup' THEN 'Ready for pickup'
    WHEN 'picked_up' THEN 'Picked up'
    WHEN 'in_transit' THEN 'In transit'
    WHEN 'local_facility' THEN 'Arrived at local facility'
    WHEN 'arrived' THEN 'Out for delivery'
    WHEN 'delivered' THEN 'Delivered'
    WHEN 'delivery_attempted' THEN 'Delivery attempted'
    WHEN 'failed' THEN 'Delivery failed'
    WHEN 'delayed' THEN 'Delayed'
    WHEN 'returning' THEN 'Returning to sender'
    WHEN 'returned' THEN 'Returned to sender'
    ELSE coalesce(carrier_status,NEW.tracking_stage,NEW.new_status,NEW.status,'Transport updated')
  END;

  PERFORM set_config('afyadawa.rpc_definer','on',true);
  INSERT INTO wholesale_order_events(order_id,status,actor_id,note)
  VALUES(target_order_id,order_status,NEW.actor_id,'Transport update · '||stage||CASE
    WHEN nullif(trim(coalesce(NEW.note,'')),'') IS NULL THEN ''
    ELSE ' · '||left(trim(NEW.note),2000)
  END);
  PERFORM set_config('afyadawa.rpc_definer',prior,true);
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('afyadawa.rpc_definer',prior,true);
  RAISE;
END $$;

REVOKE ALL ON FUNCTION afyadawa_private.record_wholesale_carrier_order_event() FROM PUBLIC;
CREATE TRIGGER wholesale_carrier_order_event
AFTER INSERT ON public.delivery_job_events
FOR EACH ROW
WHEN (NEW.action IN ('external_transport_update','delivery_status_corrected'))
EXECUTE FUNCTION afyadawa_private.record_wholesale_carrier_order_event();
