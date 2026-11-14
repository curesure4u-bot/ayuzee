-- Forward-only LOCAL candidate: digital delivery is access, never a shipment.
BEGIN;
CREATE TABLE ayuzee_learning.digital_deliveries(
 order_id uuid NOT NULL REFERENCES public.orders(id),resource_id uuid NOT NULL REFERENCES ayuzee_learning.resources(id),
 entitlement_id uuid UNIQUE NOT NULL REFERENCES ayuzee_learning.entitlements(id),delivered_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(order_id,resource_id)
);
ALTER TABLE ayuzee_learning.digital_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ayuzee_learning.digital_deliveries FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION ayuzee_learning.record_digital_delivery() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.orders;
BEGIN
 IF NEW.source_kind<>'purchase' THEN RETURN NEW;END IF;
 SELECT * INTO o FROM public.orders WHERE id=NEW.source_id FOR UPDATE;
 IF o.user_id IS DISTINCT FROM NEW.user_id OR o.payment_status<>'paid' OR o.order_status='cancelled' OR NOT ayuzee_learning.valid_entitlement(NEW) THEN RAISE EXCEPTION 'Verified digital fulfilment required' USING ERRCODE='42501';END IF;
 INSERT INTO ayuzee_learning.digital_deliveries(order_id,resource_id,entitlement_id) VALUES(o.id,NEW.resource_id,NEW.id);
 -- Mixed physical/digital orders retain the physical fulfilment state. Every
 -- line of a digital-only order must have its own verified delivered grant.
 IF o.order_status='confirmed' AND NOT EXISTS(
  SELECT 1 FROM jsonb_array_elements(o.items)line WHERE NOT EXISTS(
   SELECT 1 FROM ayuzee_learning.offers offer JOIN ayuzee_learning.digital_deliveries d ON d.resource_id=offer.resource_id AND d.order_id=o.id
   WHERE offer.product_id::text=line->>'product_id'
  )
 ) THEN UPDATE public.orders SET order_status='delivered' WHERE id=o.id;END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION ayuzee_learning.record_digital_delivery() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER learning_verified_digital_delivery AFTER INSERT ON ayuzee_learning.entitlements FOR EACH ROW EXECUTE FUNCTION ayuzee_learning.record_digital_delivery();
COMMIT;
