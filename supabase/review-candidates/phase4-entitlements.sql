-- LOCAL review candidate. No hosted digital sale, file or subscription is enabled.
-- Uses immutable verified captures; a browser cannot author an activation.
BEGIN;
CREATE TABLE ayuzee_learning.access_policy(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO ayuzee_learning.access_policy DEFAULT VALUES;
CREATE TABLE ayuzee_learning.resources(
 id uuid PRIMARY KEY,title text NOT NULL CHECK(length(title) BETWEEN 3 AND 160),kind text NOT NULL CHECK(kind IN('course','download','membership')),active boolean NOT NULL DEFAULT false,
 audiences text[] NOT NULL CHECK(cardinality(audiences) BETWEEN 1 AND 17),created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE ayuzee_learning.assets(
 resource_id uuid PRIMARY KEY REFERENCES ayuzee_learning.resources(id),object_path text UNIQUE NOT NULL,
 sha256 text NOT NULL CHECK(sha256~'^[a-f0-9]{64}$'),mime text NOT NULL CHECK(mime IN('application/pdf','image/png','image/jpeg')),bytes integer NOT NULL CHECK(bytes BETWEEN 1 AND 5242880)
);
CREATE TABLE ayuzee_learning.offers(
 product_id uuid PRIMARY KEY REFERENCES public.products(id),resource_id uuid UNIQUE NOT NULL REFERENCES ayuzee_learning.resources(id),valid_days integer NOT NULL CHECK(valid_days BETWEEN 1 AND 3650),created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE ayuzee_learning.entitlements(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,resource_id uuid NOT NULL REFERENCES ayuzee_learning.resources(id),
 source_kind text NOT NULL CHECK(source_kind IN('purchase','redemption')),source_id uuid NOT NULL,product_id uuid REFERENCES public.products(id),
 starts_at timestamptz NOT NULL,expires_at timestamptz NOT NULL,revoked_at timestamptz,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(expires_at>starts_at),CHECK((source_kind='purchase')=(product_id IS NOT NULL)),UNIQUE(source_kind,source_id,resource_id)
);
CREATE INDEX learning_entitlements_owner ON ayuzee_learning.entitlements(user_id,expires_at,resource_id);
CREATE TABLE ayuzee_learning.access_audit(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,resource_id uuid NOT NULL,kind text NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TABLE ayuzee_learning.entitlement_jobs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid NOT NULL,product_id uuid NOT NULL, state text NOT NULL DEFAULT 'queued' CHECK(state IN('queued','processing','done','review_required')),attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),lease_token uuid,lease_until timestamptz,last_code text,next_at timestamptz NOT NULL DEFAULT clock_timestamp(),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(order_id,product_id));
CREATE INDEX learning_entitlement_work ON ayuzee_learning.entitlement_jobs(next_at,created_at) WHERE state IN('queued','processing');
CREATE FUNCTION ayuzee_learning.valid_entitlement(e ayuzee_learning.entitlements) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT e.user_id IS NOT NULL AND e.revoked_at IS NULL AND e.starts_at<=clock_timestamp() AND e.expires_at>clock_timestamp()
 AND EXISTS(SELECT 1 FROM ayuzee_learning.resources r WHERE r.id=e.resource_id AND r.active)
 AND CASE WHEN e.source_kind='purchase' THEN EXISTS(
  SELECT 1 FROM public.orders o JOIN ayuzee_commerce.payment_attempts a ON a.order_id=o.id AND a.user_id=o.user_id AND a.state='verified'
  JOIN ayuzee_commerce.payment_receipts r ON r.attempt_id=a.id AND r.disposition='confirmed'
  WHERE o.id=e.source_id AND o.user_id=e.user_id AND o.payment_status='paid' AND o.order_status<>'cancelled'
  AND NOT EXISTS(SELECT 1 FROM ayuzee_commerce.refunds x WHERE x.order_id=o.id AND x.state<>'failed')
 ) ELSE false END
$$;
CREATE FUNCTION ayuzee_learning.has_access(p_user uuid,p_resource uuid,p_workspace text) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT COALESCE((SELECT enabled FROM ayuzee_learning.access_policy WHERE singleton),false)
 AND EXISTS(SELECT 1 FROM ayuzee_learning.resources r JOIN ayuzee_learning.entitlements e ON e.resource_id=r.id WHERE r.id=p_resource AND r.active AND p_workspace=ANY(r.audiences) AND e.user_id=p_user AND ayuzee_learning.valid_entitlement(e))
$$;
CREATE FUNCTION ayuzee_learning.library_api(p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;page integer:=COALESCE((p_payload->>'page')::integer,1);w text:=p_payload->>'workspace';
BEGIN
 IF NOT ayuzee_learning.actor(w) THEN RAISE EXCEPTION 'Library access denied' USING ERRCODE='42501';END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>1000 OR p_payload-ARRAY['workspace','page']<>'{}'::jsonb OR page NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Invalid library request' USING ERRCODE='22023';END IF;
 WITH selected AS(SELECT e.*,r.title,r.kind,r.active,r.audiences FROM ayuzee_learning.entitlements e JOIN ayuzee_learning.resources r ON r.id=e.resource_id WHERE e.user_id=auth.uid() AND w=ANY(r.audiences) ORDER BY e.created_at DESC,e.id DESC OFFSET(page-1)*20 LIMIT 21),numbered AS(SELECT *,row_number()OVER(ORDER BY created_at DESC,id DESC)rn FROM selected)
 SELECT jsonb_build_object('items',COALESCE(jsonb_agg(jsonb_build_object('id',id,'resource_id',resource_id,'title',title,'kind',kind,'expires_at',expires_at,'available',ayuzee_learning.has_access(auth.uid(),resource_id,w)) ORDER BY rn) FILTER(WHERE rn<=20),'[]'::jsonb),'hasMore',count(*)>20) INTO result FROM numbered;
 RETURN result;
END $$;
CREATE FUNCTION ayuzee_learning.library_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE r ayuzee_learning.resources;e ayuzee_learning.entitlements;asset ayuzee_learning.assets;offer ayuzee_learning.offers;o public.orders;receipt ayuzee_commerce.payment_receipts;u uuid;w text;session uuid;job ayuzee_learning.entitlement_jobs;v_token uuid;
BEGIN
 IF NOT ayuzee_private.rbac_server() THEN RAISE EXCEPTION 'Trusted content worker required' USING ERRCODE='42501';END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>4000 THEN RAISE EXCEPTION 'Invalid content command' USING ERRCODE='22023';END IF;
 IF p_action='resource' THEN
  IF p_payload-ARRAY['id','title','kind','audiences','active']<>'{}'::jsonb OR jsonb_typeof(p_payload->'active') IS DISTINCT FROM 'boolean' OR jsonb_typeof(p_payload->'audiences') IS DISTINCT FROM 'array' OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_payload->'audiences')x WHERE x NOT IN('patient','doctor','student','therapist','provider','venue_owner','manufacturer','admin','super_admin','product_admin','blog_admin','content_admin','orders_admin','accounts_admin','doctor_admin','ayush_admin','support_admin')) THEN RAISE EXCEPTION 'Invalid resource fields' USING ERRCODE='22023';END IF;
  INSERT INTO ayuzee_learning.resources(id,title,kind,audiences,active) VALUES((p_payload->>'id')::uuid,p_payload->>'title',p_payload->>'kind',ARRAY(SELECT jsonb_array_elements_text(p_payload->'audiences')),(p_payload->>'active')::boolean) ON CONFLICT(id) DO NOTHING RETURNING * INTO r;
  IF r.id IS NULL THEN SELECT * INTO r FROM ayuzee_learning.resources WHERE id=(p_payload->>'id')::uuid;IF r.kind IS DISTINCT FROM p_payload->>'kind' OR r.title IS DISTINCT FROM p_payload->>'title' OR to_jsonb(r.audiences) IS DISTINCT FROM p_payload->'audiences' OR r.active IS DISTINCT FROM(p_payload->>'active')::boolean THEN RAISE EXCEPTION 'Resource identity is immutable; use a new revision' USING ERRCODE='P5802';END IF;END IF;
  RETURN jsonb_build_object('id',r.id);
 ELSIF p_action='retire' THEN
  IF p_payload-ARRAY['id','reason']<>'{}'::jsonb OR p_payload->>'reason' IS NULL OR length(trim(p_payload->>'reason')) NOT BETWEEN 10 AND 500 THEN RAISE EXCEPTION 'Retirement reason required' USING ERRCODE='22023';END IF;
  UPDATE ayuzee_learning.resources SET active=false WHERE id=(p_payload->>'id')::uuid AND active RETURNING * INTO r;
  IF FOUND THEN INSERT INTO ayuzee_learning.access_audit(resource_id,kind) VALUES(r.id,'resource_retired');END IF;
  RETURN jsonb_build_object('retired',true);
 ELSIF p_action='offer' THEN
  IF p_payload-ARRAY['product_id','resource_id','valid_days']<>'{}'::jsonb OR jsonb_typeof(p_payload->'valid_days') IS DISTINCT FROM 'number' OR(p_payload->>'valid_days')!~'^[1-9][0-9]{0,3}$' THEN RAISE EXCEPTION 'Invalid offer fields' USING ERRCODE='22023';END IF;
  INSERT INTO ayuzee_learning.offers(product_id,resource_id,valid_days) VALUES((p_payload->>'product_id')::uuid,(p_payload->>'resource_id')::uuid,(p_payload->>'valid_days')::integer) ON CONFLICT(product_id) DO NOTHING RETURNING * INTO offer;
  IF offer.product_id IS NULL THEN SELECT * INTO offer FROM ayuzee_learning.offers WHERE product_id=(p_payload->>'product_id')::uuid;IF offer.resource_id IS DISTINCT FROM(p_payload->>'resource_id')::uuid OR offer.valid_days IS DISTINCT FROM(p_payload->>'valid_days')::integer THEN RAISE EXCEPTION 'Offer mapping is immutable; create a new SKU' USING ERRCODE='P5802';END IF;END IF;
  RETURN jsonb_build_object('saved',true);
 ELSIF p_action='asset' THEN
  IF p_payload-ARRAY['resource_id','object_path','sha256','mime','bytes']<>'{}'::jsonb OR p_payload->>'object_path' IS NULL OR(p_payload->>'object_path')!~'^learning/[a-f0-9-]{36}$' OR jsonb_typeof(p_payload->'bytes') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Invalid private asset' USING ERRCODE='22023';END IF;
  IF NOT EXISTS(SELECT 1 FROM ayuzee_learning.resources WHERE id=(p_payload->>'resource_id')::uuid AND kind='download') THEN RAISE EXCEPTION 'Download resource required' USING ERRCODE='22023';END IF;
  INSERT INTO ayuzee_learning.assets(resource_id,object_path,sha256,mime,bytes) VALUES((p_payload->>'resource_id')::uuid,p_payload->>'object_path',p_payload->>'sha256',p_payload->>'mime',(p_payload->>'bytes')::integer);
  RETURN jsonb_build_object('saved',true);
 ELSIF p_action='activate_purchase' THEN
  IF p_payload-ARRAY['order_id','product_id']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid purchase fields' USING ERRCODE='22023';END IF;
  SELECT * INTO o FROM public.orders WHERE id=(p_payload->>'order_id')::uuid FOR UPDATE;
  SELECT * INTO offer FROM ayuzee_learning.offers WHERE product_id=(p_payload->>'product_id')::uuid;
  SELECT * INTO r FROM ayuzee_learning.resources WHERE id=offer.resource_id;
  IF o.id IS NULL OR o.user_id IS NULL OR offer.product_id IS NULL OR NOT r.active OR o.created_at<offer.created_at OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(o.items)x WHERE x->>'product_id'=offer.product_id::text) THEN RAISE EXCEPTION 'Verified offered purchase required' USING ERRCODE='42501';END IF;
  SELECT pr.* INTO receipt FROM ayuzee_commerce.payment_receipts pr JOIN ayuzee_commerce.payment_attempts pa ON pa.id=pr.attempt_id WHERE pa.order_id=o.id AND pa.user_id=o.user_id AND pa.state='verified' AND pr.disposition='confirmed' ORDER BY pr.created_at LIMIT 1;
  IF receipt.attempt_id IS NULL OR o.payment_status<>'paid' OR o.order_status='cancelled' OR EXISTS(SELECT 1 FROM ayuzee_commerce.refunds WHERE order_id=o.id AND state<>'failed') THEN RAISE EXCEPTION 'Confirmed capture without an unresolved refund required' USING ERRCODE='42501';END IF;
  IF NOT(SELECT enabled FROM ayuzee_learning.access_policy WHERE singleton FOR SHARE) THEN RAISE EXCEPTION 'Entitlements unavailable' USING ERRCODE='P5800';END IF;
  INSERT INTO ayuzee_learning.entitlements(user_id,resource_id,source_kind,source_id,product_id,starts_at,expires_at) VALUES(o.user_id,r.id,'purchase',o.id,offer.product_id,receipt.created_at,receipt.created_at+offer.valid_days*interval '1 day') ON CONFLICT(source_kind,source_id,resource_id) DO NOTHING;
  SELECT * INTO e FROM ayuzee_learning.entitlements WHERE source_kind='purchase' AND source_id=o.id AND resource_id=r.id;
  RETURN jsonb_build_object('id',e.id,'expires_at',e.expires_at);
 ELSIF p_action='jobs' THEN
  IF p_payload<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid queue fields' USING ERRCODE='22023';END IF;
  RETURN jsonb_build_object('jobs',COALESCE((SELECT jsonb_agg(x.id ORDER BY x.created_at,x.id) FROM(SELECT id,created_at FROM ayuzee_learning.entitlement_jobs WHERE next_at<=clock_timestamp() AND attempts<5 AND(state='queued' OR(state='processing' AND lease_until<clock_timestamp())) ORDER BY created_at,id LIMIT 20)x),'[]'::jsonb));
 ELSIF p_action='claim_job' THEN
  IF p_payload-ARRAY['id']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid job fields' USING ERRCODE='22023';END IF;
  IF NOT(SELECT enabled FROM ayuzee_learning.access_policy WHERE singleton FOR SHARE) THEN RAISE EXCEPTION 'Access worker paused' USING ERRCODE='P5800';END IF;
  SELECT * INTO job FROM ayuzee_learning.entitlement_jobs WHERE id=(p_payload->>'id')::uuid FOR UPDATE;
  IF job.id IS NULL OR job.attempts>=5 OR job.next_at>clock_timestamp() OR job.state NOT IN('queued','processing') OR(job.state='processing' AND job.lease_until>=clock_timestamp()) THEN RAISE EXCEPTION 'Job unavailable or already claimed' USING ERRCODE='P5803';END IF;
  v_token:=gen_random_uuid();UPDATE ayuzee_learning.entitlement_jobs SET state='processing',attempts=attempts+1,lease_token=v_token,lease_until=clock_timestamp()+interval '30 seconds' WHERE id=job.id;
  RETURN jsonb_build_object('id',job.id,'lease_token',v_token);
 ELSIF p_action='complete_job' THEN
  IF p_payload-ARRAY['id','lease_token']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid job fields' USING ERRCODE='22023';END IF;
  SELECT * INTO job FROM ayuzee_learning.entitlement_jobs WHERE id=(p_payload->>'id')::uuid FOR UPDATE;
  IF job.id IS NULL OR job.state<>'processing' OR job.lease_token IS DISTINCT FROM(p_payload->>'lease_token')::uuid OR job.lease_until<clock_timestamp() THEN RAISE EXCEPTION 'Current job lease required' USING ERRCODE='P5803';END IF;
  BEGIN
   PERFORM ayuzee_learning.library_worker('activate_purchase',jsonb_build_object('order_id',job.order_id,'product_id',job.product_id));
   UPDATE ayuzee_learning.entitlement_jobs SET state='done',lease_token=NULL,lease_until=NULL,last_code=NULL WHERE id=job.id;
   RETURN jsonb_build_object('state','done');
  EXCEPTION WHEN OTHERS THEN
   UPDATE ayuzee_learning.entitlement_jobs SET state=CASE WHEN SQLSTATE='42501' OR attempts>=5 THEN 'review_required' ELSE 'queued' END,lease_token=NULL,lease_until=NULL,last_code=SQLSTATE,next_at=clock_timestamp()+interval '1 minute' WHERE id=job.id;
   RETURN jsonb_build_object('state',CASE WHEN SQLSTATE='42501' OR job.attempts>=5 THEN 'review_required' ELSE 'queued' END);
  END;
 ELSIF p_action='authorize_download' THEN
  IF p_payload-ARRAY['id','user_id','session_id','workspace','aal']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid download identity' USING ERRCODE='22023';END IF;
  u:=(p_payload->>'user_id')::uuid;session:=(p_payload->>'session_id')::uuid;w:=p_payload->>'workspace';
  IF NOT EXISTS(SELECT 1 FROM auth.users a JOIN auth.sessions s ON s.user_id=a.id JOIN public.user_roles ur ON ur.user_id=a.id AND ur.role::text=w WHERE a.id=u AND a.deleted_at IS NULL AND a.email_confirmed_at IS NOT NULL AND s.id=session AND(s.not_after IS NULL OR s.not_after>clock_timestamp())) OR EXISTS(SELECT 1 FROM ayuzee_identity.applications a WHERE a.user_id=u AND a.category=w AND a.status<>'approved') OR(w='doctor' AND NOT ayuzee_authority.credential_valid(u,'branch_doctor')) OR NOT ayuzee_learning.has_access(u,(p_payload->>'id')::uuid,w) THEN RAISE EXCEPTION 'Download unavailable' USING ERRCODE='42501';END IF;
  SELECT * INTO asset FROM ayuzee_learning.assets WHERE resource_id=(p_payload->>'id')::uuid;
  IF asset.resource_id IS NULL THEN RAISE EXCEPTION 'Download unavailable' USING ERRCODE='42501';END IF;
  INSERT INTO ayuzee_learning.access_audit(user_id,resource_id,kind) VALUES(u,asset.resource_id,'authorized_download');
  RETURN jsonb_build_object('object_path',asset.object_path,'sha256',asset.sha256,'mime',asset.mime,'bytes',asset.bytes);
 ELSE RAISE EXCEPTION 'Unsupported content command' USING ERRCODE='22023';END IF;
END $$;
CREATE FUNCTION ayuzee_learning.queue_entitlements() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.disposition='confirmed' THEN
  INSERT INTO ayuzee_learning.entitlement_jobs(order_id,product_id)
  SELECT pa.order_id,offer.product_id FROM ayuzee_commerce.payment_attempts pa JOIN public.orders ord ON ord.id=pa.order_id CROSS JOIN LATERAL jsonb_array_elements(ord.items)line JOIN ayuzee_learning.offers offer ON offer.product_id::text=line->>'product_id' WHERE pa.id=NEW.attempt_id AND offer.created_at<=ord.created_at
  ON CONFLICT(order_id,product_id) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION ayuzee_learning.queue_entitlements() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER learning_capture_entitlements AFTER INSERT ON ayuzee_commerce.payment_receipts FOR EACH ROW EXECUTE FUNCTION ayuzee_learning.queue_entitlements();
CREATE FUNCTION public.learning_library(p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ayuzee_learning.library_api(p_payload)$$;
CREATE FUNCTION public.learning_library_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ayuzee_learning.library_worker(p_action,p_payload)$$;
DO $$DECLARE t text;BEGIN FOREACH t IN ARRAY ARRAY['access_policy','resources','assets','offers','entitlements','access_audit','entitlement_jobs'] LOOP EXECUTE format('ALTER TABLE ayuzee_learning.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('REVOKE ALL ON ayuzee_learning.%I FROM PUBLIC,anon,authenticated,service_role',t);END LOOP;END $$;
REVOKE ALL ON FUNCTION ayuzee_learning.valid_entitlement(ayuzee_learning.entitlements),ayuzee_learning.has_access(uuid,uuid,text),ayuzee_learning.library_api(jsonb),ayuzee_learning.library_worker(text,jsonb),public.learning_library(jsonb),public.learning_library_worker(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ayuzee_learning.library_api(jsonb),public.learning_library(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION ayuzee_learning.library_worker(text,jsonb),public.learning_library_worker(text,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
