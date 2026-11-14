-- LOCAL ONLY. Fictional policy v1; COIN is never money or a payout balance.
BEGIN;
CREATE TABLE ayuzee_learning.redemption_policy(version integer PRIMARY KEY CHECK(version>0),enabled boolean NOT NULL DEFAULT false);
INSERT INTO ayuzee_learning.redemption_policy VALUES(1,false);
CREATE TABLE ayuzee_learning.reward_items(
 id uuid PRIMARY KEY,title text NOT NULL CHECK(length(title) BETWEEN 3 AND 160),resource_id uuid NOT NULL REFERENCES ayuzee_learning.resources(id),
 price_coins integer NOT NULL CHECK(price_coins BETWEEN 1 AND 1000000000),stock integer NOT NULL CHECK(stock BETWEEN 0 AND 1000000),
 valid_days integer NOT NULL CHECK(valid_days BETWEEN 1 AND 3650),active boolean NOT NULL DEFAULT false,policy_version integer NOT NULL REFERENCES ayuzee_learning.redemption_policy(version)
);
CREATE TABLE ayuzee_learning.redemptions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,workspace text NOT NULL,
 request_key uuid NOT NULL,item_id uuid NOT NULL REFERENCES ayuzee_learning.reward_items(id),resource_id uuid NOT NULL REFERENCES ayuzee_learning.resources(id),
 price_coins integer NOT NULL CHECK(price_coins>0),policy_version integer NOT NULL REFERENCES ayuzee_learning.redemption_policy(version),
 event_id uuid UNIQUE NOT NULL REFERENCES ayuzee_finance.events(id),state text NOT NULL CHECK(state IN('completed','reversed')),
 reversal_event_id uuid UNIQUE REFERENCES ayuzee_finance.events(id),reason text,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),reversed_at timestamptz,
 UNIQUE(user_id,request_key),CHECK((state='completed' AND reversal_event_id IS NULL AND reversed_at IS NULL) OR(state='reversed' AND reversal_event_id IS NOT NULL AND reversed_at IS NOT NULL AND length(reason) BETWEEN 10 AND 500))
);
CREATE INDEX learning_redemption_owner ON ayuzee_learning.redemptions(user_id,created_at DESC,id);
CREATE FUNCTION ayuzee_learning.redemption_projection(r ayuzee_learning.redemptions) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('id',r.id,'title',(SELECT title FROM ayuzee_learning.reward_items WHERE id=r.item_id),'item_id',r.item_id,'resource_id',r.resource_id,'coins',r.price_coins,'state',r.state,'created_at',r.created_at)
$$;
CREATE FUNCTION ayuzee_learning.redemption_api(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE w text:=p_payload->>'workspace';u uuid:=auth.uid();item ayuzee_learning.reward_items;r ayuzee_learning.redemptions;v_id uuid:=gen_random_uuid();event uuid;result jsonb;page integer;
BEGIN
 IF NOT ayuzee_learning.actor(w) THEN RAISE EXCEPTION 'Reward access denied' USING ERRCODE='42501';END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>1500 THEN RAISE EXCEPTION 'Invalid reward request' USING ERRCODE='22023';END IF;
 IF p_action IN('items','history') THEN
  IF p_payload-ARRAY['workspace','page']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid reward fields' USING ERRCODE='22023';END IF;
  page:=COALESCE((p_payload->>'page')::integer,1);IF page NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Invalid reward page' USING ERRCODE='22023';END IF;
  IF p_action='items' THEN
   IF NOT EXISTS(SELECT 1 FROM ayuzee_learning.redemption_policy WHERE version=1 AND enabled) OR NOT EXISTS(SELECT 1 FROM ayuzee_learning.access_policy WHERE singleton AND enabled) THEN RAISE EXCEPTION 'Rewards unavailable' USING ERRCODE='P5900';END IF;
   WITH selected AS(SELECT i.* FROM ayuzee_learning.reward_items i JOIN ayuzee_learning.resources x ON x.id=i.resource_id WHERE i.active AND i.stock>0 AND x.active AND w=ANY(x.audiences) ORDER BY i.title,i.id OFFSET(page-1)*20 LIMIT 21),numbered AS(SELECT *,row_number()OVER(ORDER BY title,id)rn FROM selected)
   SELECT jsonb_build_object('items',COALESCE(jsonb_agg(jsonb_build_object('id',id,'title',title,'coins',price_coins,'stock',stock,'valid_days',valid_days) ORDER BY rn)FILTER(WHERE rn<=20),'[]'::jsonb),'hasMore',count(*)>20) INTO result FROM numbered;
  ELSE
   WITH selected AS(SELECT x.* FROM ayuzee_learning.redemptions x WHERE x.user_id=u ORDER BY x.created_at DESC,x.id DESC OFFSET(page-1)*20 LIMIT 21),numbered AS(SELECT *,row_number()OVER(ORDER BY created_at DESC,id DESC)rn FROM selected)
   SELECT jsonb_build_object('items',COALESCE(jsonb_agg(ayuzee_learning.redemption_projection(x) ORDER BY x.created_at DESC,x.id DESC)FILTER(WHERE n.rn<=20),'[]'::jsonb),'hasMore',count(*)>20) INTO result FROM numbered n JOIN ayuzee_learning.redemptions x ON x.id=n.id;
  END IF;RETURN result;
 ELSIF p_action='redeem' THEN
  IF p_payload-ARRAY['workspace','item_id','request_key']<>'{}'::jsonb OR(p_payload->>'request_key')::uuid IS NULL THEN RAISE EXCEPTION 'Invalid redemption fields' USING ERRCODE='22023';END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('redeem:'||u||':'||(p_payload->>'request_key'),0));
  SELECT * INTO r FROM ayuzee_learning.redemptions WHERE user_id=u AND request_key=(p_payload->>'request_key')::uuid;
  IF FOUND THEN IF r.item_id IS DISTINCT FROM(p_payload->>'item_id')::uuid OR r.workspace<>w THEN RAISE EXCEPTION 'Redemption retry changed' USING ERRCODE='P5902';END IF;IF NOT ayuzee_learning.actor(w) THEN RAISE EXCEPTION 'Reward access revoked' USING ERRCODE='42501';END IF;RETURN jsonb_build_object('redemption',ayuzee_learning.redemption_projection(r));END IF;
  SELECT * INTO item FROM ayuzee_learning.reward_items WHERE id=(p_payload->>'item_id')::uuid FOR UPDATE;
  IF item.id IS NULL OR NOT item.active OR item.stock<1 OR NOT EXISTS(SELECT 1 FROM ayuzee_learning.resources x WHERE x.id=item.resource_id AND x.active AND w=ANY(x.audiences)) THEN RAISE EXCEPTION 'Reward unavailable' USING ERRCODE='P5900';END IF;
  IF NOT(SELECT enabled FROM ayuzee_learning.redemption_policy WHERE version=item.policy_version FOR SHARE) OR NOT(SELECT enabled FROM ayuzee_learning.access_policy WHERE singleton FOR SHARE) THEN RAISE EXCEPTION 'Reward policy paused' USING ERRCODE='P5900';END IF;
  IF NOT ayuzee_learning.actor(w) THEN RAISE EXCEPTION 'Reward access revoked' USING ERRCODE='42501';END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('reward-access:'||u||':'||item.resource_id,0));
  IF ayuzee_learning.has_access(u,item.resource_id,w) THEN RAISE EXCEPTION 'Current access already exists; check your library and redemption history' USING ERRCODE='P5901';END IF;
  IF NOT ayuzee_learning.actor(w) THEN RAISE EXCEPTION 'Reward access revoked' USING ERRCODE='42501';END IF;
  event:=ayuzee_finance.program_delta(u,'COIN',-item.price_coins::bigint,'fixture_coin_redemption',v_id);
  INSERT INTO ayuzee_learning.redemptions(id,user_id,workspace,request_key,item_id,resource_id,price_coins,policy_version,event_id,state) VALUES(v_id,u,w,(p_payload->>'request_key')::uuid,item.id,item.resource_id,item.price_coins,item.policy_version,event,'completed') RETURNING * INTO r;
  INSERT INTO ayuzee_learning.entitlements(user_id,resource_id,source_kind,source_id,starts_at,expires_at) VALUES(u,item.resource_id,'redemption',r.id,r.created_at,r.created_at+item.valid_days*interval '1 day');
  UPDATE ayuzee_learning.reward_items SET stock=stock-1 WHERE id=item.id;
  RETURN jsonb_build_object('redemption',ayuzee_learning.redemption_projection(r));
 ELSE RAISE EXCEPTION 'Unsupported reward action' USING ERRCODE='22023';END IF;
END $$;
CREATE FUNCTION ayuzee_learning.redemption_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE i ayuzee_learning.reward_items;r ayuzee_learning.redemptions;event uuid;
BEGIN
 IF NOT ayuzee_private.rbac_server() THEN RAISE EXCEPTION 'Trusted reward worker required' USING ERRCODE='42501';END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>3000 THEN RAISE EXCEPTION 'Invalid reward command' USING ERRCODE='22023';END IF;
 IF p_action='item' THEN
  IF p_payload-ARRAY['id','title','resource_id','price_coins','stock','valid_days','active']<>'{}'::jsonb OR jsonb_typeof(p_payload->'active') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid reward item' USING ERRCODE='22023';END IF;
  INSERT INTO ayuzee_learning.reward_items(id,title,resource_id,price_coins,stock,valid_days,active,policy_version) VALUES((p_payload->>'id')::uuid,p_payload->>'title',(p_payload->>'resource_id')::uuid,(p_payload->>'price_coins')::integer,(p_payload->>'stock')::integer,(p_payload->>'valid_days')::integer,(p_payload->>'active')::boolean,1) ON CONFLICT(id) DO NOTHING RETURNING * INTO i;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reward IDs are immutable; use a new revision' USING ERRCODE='P5902';END IF;
  RETURN jsonb_build_object('id',i.id);
 ELSIF p_action='retire' THEN
  IF p_payload-ARRAY['id','reason']<>'{}'::jsonb OR length(trim(COALESCE(p_payload->>'reason',''))) NOT BETWEEN 10 AND 500 THEN RAISE EXCEPTION 'Reason required' USING ERRCODE='22023';END IF;
  UPDATE ayuzee_learning.reward_items SET active=false WHERE id=(p_payload->>'id')::uuid;RETURN jsonb_build_object('retired',true);
 ELSIF p_action='reverse' THEN
  IF p_payload-ARRAY['id','reason']<>'{}'::jsonb OR length(trim(COALESCE(p_payload->>'reason',''))) NOT BETWEEN 10 AND 500 THEN RAISE EXCEPTION 'Reason required' USING ERRCODE='22023';END IF;
  -- Same item-first lock order as redeem; retained immutable compensating journal.
  SELECT item_id INTO i.id FROM ayuzee_learning.redemptions WHERE id=(p_payload->>'id')::uuid;
  PERFORM id FROM ayuzee_learning.reward_items WHERE id=i.id FOR UPDATE;
  SELECT * INTO r FROM ayuzee_learning.redemptions WHERE id=(p_payload->>'id')::uuid FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Redemption unavailable' USING ERRCODE='42501';END IF;
  IF r.state='reversed' THEN IF r.reason IS DISTINCT FROM trim(p_payload->>'reason') THEN RAISE EXCEPTION 'Reversal retry changed' USING ERRCODE='P5902';END IF;RETURN jsonb_build_object('reversed',true);END IF;
  event:=ayuzee_finance.program_delta(r.user_id,'COIN',r.price_coins,'fixture_reward_reversal',r.id);
  UPDATE ayuzee_learning.redemptions SET state='reversed',reason=trim(p_payload->>'reason'),reversed_at=clock_timestamp(),reversal_event_id=event WHERE id=r.id;
  UPDATE ayuzee_learning.entitlements SET revoked_at=clock_timestamp() WHERE source_kind='redemption' AND source_id=r.id;
  UPDATE ayuzee_learning.reward_items SET stock=stock+1 WHERE id=r.item_id;
  RETURN jsonb_build_object('reversed',true);
 ELSE RAISE EXCEPTION 'Unsupported reward command' USING ERRCODE='22023';END IF;
END $$;
-- A redemption grant must carry its own posted COIN debit, not a client flag.
CREATE OR REPLACE FUNCTION ayuzee_learning.valid_entitlement(e ayuzee_learning.entitlements) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT e.user_id IS NOT NULL AND e.revoked_at IS NULL AND e.starts_at<=clock_timestamp() AND e.expires_at>clock_timestamp()
 AND EXISTS(SELECT 1 FROM ayuzee_learning.resources r WHERE r.id=e.resource_id AND r.active)
 AND CASE WHEN e.source_kind='purchase' THEN EXISTS(
  SELECT 1 FROM public.orders o JOIN ayuzee_commerce.payment_attempts a ON a.order_id=o.id AND a.user_id=o.user_id AND a.state='verified' JOIN ayuzee_commerce.payment_receipts r ON r.attempt_id=a.id AND r.disposition='confirmed'
  WHERE o.id=e.source_id AND o.user_id=e.user_id AND o.payment_status='paid' AND o.order_status<>'cancelled' AND NOT EXISTS(SELECT 1 FROM ayuzee_commerce.refunds x WHERE x.order_id=o.id AND x.state<>'failed')
 ) WHEN e.source_kind='redemption' THEN EXISTS(
  SELECT 1 FROM ayuzee_learning.redemptions r JOIN ayuzee_finance.events v ON v.id=r.event_id JOIN ayuzee_finance.journals j ON j.event_id=v.id JOIN ayuzee_finance.accounts a ON a.id=v.account_id
  WHERE r.id=e.source_id AND r.user_id=e.user_id AND r.resource_id=e.resource_id AND r.state='completed' AND a.owner_id=e.user_id AND a.unit='COIN' AND v.integration='fixture_coin_redemption' AND v.reference=r.id AND v.amount=-r.price_coins
 ) ELSE false END
$$;
CREATE FUNCTION public.learning_rewards(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ayuzee_learning.redemption_api(p_action,p_payload)$$;
CREATE FUNCTION public.learning_rewards_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ayuzee_learning.redemption_worker(p_action,p_payload)$$;
DO $$DECLARE t text;BEGIN FOREACH t IN ARRAY ARRAY['redemption_policy','reward_items','redemptions'] LOOP EXECUTE format('ALTER TABLE ayuzee_learning.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('REVOKE ALL ON ayuzee_learning.%I FROM PUBLIC,anon,authenticated,service_role',t);END LOOP;END $$;
REVOKE ALL ON FUNCTION ayuzee_learning.redemption_projection(ayuzee_learning.redemptions),ayuzee_learning.redemption_api(text,jsonb),ayuzee_learning.redemption_worker(text,jsonb),public.learning_rewards(text,jsonb),public.learning_rewards_worker(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ayuzee_learning.redemption_api(text,jsonb),public.learning_rewards(text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION ayuzee_learning.redemption_worker(text,jsonb),public.learning_rewards_worker(text,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
