-- LOCAL review candidate. Fictional programme policy; disabled by default.
-- Depends on the fingerprinted account, wallet and scoped authority contracts.
BEGIN;
CREATE SCHEMA ayuzee_learning;
REVOKE ALL ON SCHEMA ayuzee_learning FROM PUBLIC;
GRANT USAGE ON SCHEMA ayuzee_learning TO authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA ayuzee_learning REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
CREATE TABLE ayuzee_learning.quiz_policy(
 version integer PRIMARY KEY CHECK(version>0),enabled boolean NOT NULL DEFAULT false,
 question_count integer NOT NULL CHECK(question_count BETWEEN 1 AND 10),coin_per_correct integer NOT NULL CHECK(coin_per_correct BETWEEN 0 AND 1000),
 timezone text NOT NULL CHECK(timezone IN('UTC','Asia/Kolkata')),active boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX learning_current_policy ON ayuzee_learning.quiz_policy(active) WHERE active;
INSERT INTO ayuzee_learning.quiz_policy VALUES(1,false,3,5,'Asia/Kolkata',true);
CREATE TABLE ayuzee_learning.questions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),prompt text NOT NULL CHECK(length(prompt) BETWEEN 5 AND 1000),
 choices jsonb NOT NULL CHECK(jsonb_typeof(choices)='array' AND jsonb_array_length(choices) BETWEEN 2 AND 6),answer integer NOT NULL CHECK(answer BETWEEN 0 AND 5),
 audiences text[] NOT NULL CHECK(cardinality(audiences) BETWEEN 1 AND 17),active boolean NOT NULL DEFAULT false,
 CHECK(answer<jsonb_array_length(choices))
);
CREATE TABLE ayuzee_learning.quiz_attempts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,workspace text NOT NULL,
 day date NOT NULL,policy_version integer NOT NULL REFERENCES ayuzee_learning.quiz_policy(version),questions jsonb NOT NULL,
 expires_at timestamptz NOT NULL,answers jsonb,correct integer,coins integer,scored_at timestamptz,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(user_id,day),CHECK((answers IS NULL AND scored_at IS NULL AND correct IS NULL AND coins IS NULL) OR(answers IS NOT NULL AND scored_at IS NOT NULL AND correct>=0 AND coins>=0))
);
CREATE INDEX learning_attempt_history ON ayuzee_learning.quiz_attempts(user_id,created_at DESC,id);
CREATE TABLE ayuzee_learning.progress(
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,last_day date,streak integer NOT NULL DEFAULT 0 CHECK(streak>=0),best_streak integer NOT NULL DEFAULT 0 CHECK(best_streak>=streak),
 completed integer NOT NULL DEFAULT 0 CHECK(completed>=0),correct integer NOT NULL DEFAULT 0 CHECK(correct>=0),answered integer NOT NULL DEFAULT 0 CHECK(answered>=correct)
);
CREATE FUNCTION ayuzee_learning.actor(p_workspace text) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT ayuzee_identity.live_actor() AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.role::text=p_workspace)
 AND NOT EXISTS(SELECT 1 FROM ayuzee_identity.applications a WHERE a.user_id=auth.uid() AND a.category=p_workspace AND a.status<>'approved')
 AND(p_workspace<>'doctor' OR ayuzee_authority.credential_valid(auth.uid(),'branch_doctor'))
$$;
-- Only trusted owning-domain functions can call this private journal adapter.
-- No browser or service execute privilege is granted to this arbitrary delta helper.
CREATE FUNCTION ayuzee_finance.program_delta(p_user uuid,p_unit text,p_amount bigint,p_integration text,p_reference uuid) RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE a ayuzee_finance.accounts;c ayuzee_finance.accounts;e ayuzee_finance.events;balance numeric;purpose text:=CASE WHEN p_amount>0 THEN 'fixture_credit' ELSE 'fixture_debit' END;
BEGIN
 IF p_amount IS NULL OR abs(p_amount)>1000000000 OR p_amount=0 OR p_unit NOT IN('COIN','INR_PAISE') OR p_integration NOT IN('fixture_quiz_reward','fixture_coin_redemption','fixture_reward_reversal','fixture_payout_hold','fixture_payout_return') OR p_reference IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=p_user AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Invalid programme journal' USING ERRCODE='22023';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_integration||':'||p_reference,0));
 INSERT INTO ayuzee_finance.accounts(owner_id,kind,unit) VALUES(p_user,'customer',p_unit) ON CONFLICT(owner_id,unit) WHERE kind='customer' DO NOTHING;
 SELECT * INTO a FROM ayuzee_finance.accounts WHERE owner_id=p_user AND unit=p_unit AND kind='customer';
 SELECT * INTO c FROM ayuzee_finance.accounts WHERE unit=p_unit AND kind='clearing';
 PERFORM id FROM ayuzee_finance.accounts WHERE id IN(a.id,c.id) ORDER BY id FOR UPDATE;
 SELECT * INTO e FROM ayuzee_finance.events WHERE integration=p_integration AND reference=p_reference;
 IF FOUND THEN IF e.account_id<>a.id OR e.amount<>p_amount OR e.purpose<>purpose OR NOT EXISTS(SELECT 1 FROM ayuzee_finance.journals WHERE event_id=e.id) THEN RAISE EXCEPTION 'Programme journal replay changed' USING ERRCODE='P5502';END IF;RETURN e.id;END IF;
 IF NOT(SELECT enabled FROM ayuzee_finance.policy WHERE singleton FOR SHARE) THEN RAISE EXCEPTION 'Programme ledger disabled' USING ERRCODE='P5500';END IF;
 SELECT COALESCE(sum(amount),0) INTO balance FROM ayuzee_finance.entries WHERE account_id=a.id;
 IF balance+p_amount<0 OR balance+p_amount>9000000000000000 THEN RAISE EXCEPTION 'Programme funds unavailable' USING ERRCODE='P5501';END IF;
 INSERT INTO ayuzee_finance.events(account_id,integration,reference,amount,purpose) VALUES(a.id,p_integration,p_reference,p_amount,purpose) RETURNING * INTO e;
 INSERT INTO ayuzee_finance.journals(event_id) VALUES(e.id);
 INSERT INTO ayuzee_finance.entries(event_id,account_id,amount) VALUES(e.id,a.id,p_amount),(e.id,c.id,-p_amount);
 RETURN e.id;
END $$;
REVOKE ALL ON FUNCTION ayuzee_finance.program_delta(uuid,text,bigint,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION ayuzee_learning.next_streak(p_previous date,p_today date,p_streak integer) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN p_previous>=p_today THEN p_streak WHEN p_previous=p_today-1 THEN p_streak+1 ELSE 1 END
$$;
CREATE FUNCTION ayuzee_learning.attempt_public(a ayuzee_learning.quiz_attempts) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('id',a.id,'day',a.day,'workspace',a.workspace,'expires_at',a.expires_at,'questions',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',q.value->>'id','prompt',q.value->>'prompt','choices',q.value->'choices') ORDER BY q.ordinality) FROM jsonb_array_elements(a.questions) WITH ORDINALITY q),'[]'::jsonb),'result',CASE WHEN a.scored_at IS NULL THEN NULL ELSE jsonb_build_object('correct',a.correct,'total',jsonb_array_length(a.questions),'coins',a.coins,'scored_at',a.scored_at) END)
$$;
CREATE FUNCTION ayuzee_learning.quiz_api(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE w text:=p_payload->>'workspace';u uuid:=auth.uid();cfg ayuzee_learning.quiz_policy;a ayuzee_learning.quiz_attempts;g ayuzee_learning.progress;today date;selected jsonb;score integer;reward integer;v_streak integer;result jsonb;
BEGIN
 IF NOT ayuzee_learning.actor(w) THEN RAISE EXCEPTION 'Learning access denied' USING ERRCODE='42501';END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>3000 THEN RAISE EXCEPTION 'Invalid quiz request' USING ERRCODE='22023';END IF;
 IF p_action='progress' THEN
  IF p_payload-ARRAY['workspace']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid progress fields' USING ERRCODE='22023';END IF;
  SELECT * INTO g FROM ayuzee_learning.progress WHERE user_id=u;
  RETURN jsonb_build_object('progress',CASE WHEN g.user_id IS NULL THEN NULL ELSE jsonb_build_object('last_day',g.last_day,'streak',g.streak,'best_streak',g.best_streak,'completed',g.completed,'correct',g.correct,'answered',g.answered) END);
 ELSIF p_action='begin' THEN
  IF p_payload-ARRAY['workspace']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid quiz fields' USING ERRCODE='22023';END IF;
  SELECT * INTO cfg FROM ayuzee_learning.quiz_policy WHERE active FOR SHARE;
  today:=(clock_timestamp() AT TIME ZONE cfg.timezone)::date;
  PERFORM pg_advisory_xact_lock(hashtextextended('daily-quiz:'||u||':'||today,0));
  SELECT * INTO a FROM ayuzee_learning.quiz_attempts WHERE user_id=u AND day=today;
  IF FOUND THEN IF a.workspace<>w THEN RAISE EXCEPTION 'Use the workspace where this quiz began' USING ERRCODE='P5703';END IF;RETURN jsonb_build_object('attempt',ayuzee_learning.attempt_public(a));END IF;
  IF cfg.version IS NULL OR NOT cfg.enabled THEN RAISE EXCEPTION 'Quiz is unavailable' USING ERRCODE='P5700';END IF;
  SELECT jsonb_agg(jsonb_build_object('id',q.id,'prompt',q.prompt,'choices',q.choices,'answer',q.answer) ORDER BY q.selection_order) INTO selected FROM(SELECT q.*,md5(today::text||':'||u||':'||q.id)selection_order FROM ayuzee_learning.questions q WHERE q.active AND w=ANY(q.audiences) ORDER BY selection_order LIMIT cfg.question_count)q;
  IF selected IS NULL OR jsonb_array_length(selected)<>cfg.question_count THEN RAISE EXCEPTION 'Published quiz questions unavailable' USING ERRCODE='P5700';END IF;
  INSERT INTO ayuzee_learning.quiz_attempts(user_id,workspace,day,policy_version,questions,expires_at) VALUES(u,w,today,cfg.version,selected,(today+1)::timestamp AT TIME ZONE cfg.timezone) RETURNING * INTO a;
 ELSIF p_action IN('attempt','submit') THEN
  IF p_payload-ARRAY['workspace','id','answers']<>'{}'::jsonb OR(p_action='attempt' AND p_payload?'answers') THEN RAISE EXCEPTION 'Invalid answer fields' USING ERRCODE='22023';END IF;
  SELECT * INTO a FROM ayuzee_learning.quiz_attempts WHERE id=(p_payload->>'id')::uuid AND user_id=u AND workspace=w FOR UPDATE;
  IF a.id IS NULL THEN RAISE EXCEPTION 'Quiz unavailable' USING ERRCODE='42501';END IF;
  IF p_action='submit' THEN
   IF jsonb_typeof(p_payload->'answers') IS DISTINCT FROM 'array' OR jsonb_array_length(p_payload->'answers')<>jsonb_array_length(a.questions) OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_payload->'answers') WITH ORDINALITY x WHERE jsonb_typeof(x.value)<>'number' OR(x.value#>>'{}')!~'^[0-5]$' OR(x.value#>>'{}')::integer>=jsonb_array_length(a.questions->(x.ordinality-1)::integer->'choices')) THEN RAISE EXCEPTION 'Answer each published question' USING ERRCODE='22023';END IF;
   IF a.scored_at IS NOT NULL THEN IF a.answers IS DISTINCT FROM p_payload->'answers' THEN RAISE EXCEPTION 'Submitted answers cannot be changed' USING ERRCODE='P5702';END IF;RETURN jsonb_build_object('attempt',ayuzee_learning.attempt_public(a));END IF;
   SELECT * INTO cfg FROM ayuzee_learning.quiz_policy WHERE version=a.policy_version FOR SHARE;
   IF NOT cfg.enabled OR a.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'Quiz expired or disabled' USING ERRCODE='P5700';END IF;
   SELECT count(*) INTO score FROM jsonb_array_elements(p_payload->'answers') WITH ORDINALITY x WHERE(x.value#>>'{}')::integer=(a.questions->(x.ordinality-1)::integer->>'answer')::integer;
   reward:=score*cfg.coin_per_correct;
   IF reward>0 THEN PERFORM ayuzee_finance.program_delta(u,'COIN',reward,'fixture_quiz_reward',a.id);END IF;
   UPDATE ayuzee_learning.quiz_attempts SET answers=p_payload->'answers',correct=score,coins=reward,scored_at=clock_timestamp() WHERE id=a.id RETURNING * INTO a;
   INSERT INTO ayuzee_learning.progress(user_id) VALUES(u) ON CONFLICT(user_id) DO NOTHING;
   SELECT * INTO g FROM ayuzee_learning.progress WHERE user_id=u FOR UPDATE;
   v_streak:=ayuzee_learning.next_streak(g.last_day,a.day,g.streak);
   UPDATE ayuzee_learning.progress SET last_day=GREATEST(last_day,a.day),streak=v_streak,best_streak=GREATEST(best_streak,v_streak),completed=completed+1,correct=correct+score,answered=answered+jsonb_array_length(a.questions) WHERE user_id=u;
  END IF;
 ELSE RAISE EXCEPTION 'Unsupported quiz action' USING ERRCODE='22023';END IF;
 RETURN jsonb_build_object('attempt',ayuzee_learning.attempt_public(a));
END $$;
CREATE FUNCTION ayuzee_learning.quiz_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE q ayuzee_learning.questions;
BEGIN
 IF NOT ayuzee_private.rbac_server() THEN RAISE EXCEPTION 'Trusted question editor required' USING ERRCODE='42501';END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>5000 OR p_action<>'question' OR p_payload-ARRAY['id','prompt','choices','answer','audiences','active']<>'{}'::jsonb OR jsonb_typeof(p_payload->'active') IS DISTINCT FROM 'boolean' OR jsonb_typeof(p_payload->'choices') IS DISTINCT FROM 'array' OR jsonb_array_length(p_payload->'choices') NOT BETWEEN 2 AND 6 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_payload->'choices')x WHERE jsonb_typeof(x)<>'string' OR length(x#>>'{}') NOT BETWEEN 1 AND 200) OR jsonb_typeof(p_payload->'audiences') IS DISTINCT FROM 'array' OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_payload->'audiences')x WHERE x NOT IN('patient','doctor','student','therapist','provider','venue_owner','manufacturer','admin','super_admin','product_admin','blog_admin','content_admin','orders_admin','accounts_admin','doctor_admin','ayush_admin','support_admin')) OR jsonb_typeof(p_payload->'answer') IS DISTINCT FROM 'number' OR COALESCE(p_payload->>'answer','')!~'^[0-5]$' THEN RAISE EXCEPTION 'Invalid published question' USING ERRCODE='22023';END IF;
 INSERT INTO ayuzee_learning.questions(id,prompt,choices,answer,audiences,active) VALUES((p_payload->>'id')::uuid,p_payload->>'prompt',p_payload->'choices',(p_payload->>'answer')::integer,ARRAY(SELECT jsonb_array_elements_text(p_payload->'audiences')),(p_payload->>'active')::boolean) ON CONFLICT(id) DO NOTHING RETURNING * INTO q;
 IF q.id IS NULL THEN SELECT * INTO q FROM ayuzee_learning.questions WHERE id=(p_payload->>'id')::uuid;IF q.prompt IS DISTINCT FROM p_payload->>'prompt' OR q.choices IS DISTINCT FROM p_payload->'choices' OR q.answer IS DISTINCT FROM(p_payload->>'answer')::integer OR to_jsonb(q.audiences) IS DISTINCT FROM p_payload->'audiences' OR q.active IS DISTINCT FROM(p_payload->>'active')::boolean THEN RAISE EXCEPTION 'Published questions are versioned; create a new ID' USING ERRCODE='P5702';END IF;END IF;
 RETURN jsonb_build_object('id',q.id);
END $$;
CREATE FUNCTION public.learning_quiz(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ayuzee_learning.quiz_api(p_action,p_payload)$$;
CREATE FUNCTION public.learning_quiz_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ayuzee_learning.quiz_worker(p_action,p_payload)$$;
DO $$DECLARE t text;BEGIN FOREACH t IN ARRAY ARRAY['quiz_policy','questions','quiz_attempts','progress'] LOOP EXECUTE format('ALTER TABLE ayuzee_learning.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('REVOKE ALL ON ayuzee_learning.%I FROM PUBLIC,anon,authenticated,service_role',t);END LOOP;END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ayuzee_learning FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.learning_quiz(text,jsonb),public.learning_quiz_worker(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.learning_quiz(text,jsonb),ayuzee_learning.quiz_api(text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.learning_quiz_worker(text,jsonb),ayuzee_learning.quiz_worker(text,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
