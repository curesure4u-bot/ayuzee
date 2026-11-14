-- LOCAL ONLY. Versioned learning, not clinical accreditation. Disabled by default.
BEGIN;
CREATE TABLE ayuzee_learning.course_policy(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false,certificates_enabled boolean NOT NULL DEFAULT false,attempt_limit integer NOT NULL DEFAULT 3 CHECK(attempt_limit BETWEEN 1 AND 10));
INSERT INTO ayuzee_learning.course_policy DEFAULT VALUES;
CREATE TABLE ayuzee_learning.courses(id uuid PRIMARY KEY REFERENCES ayuzee_learning.resources(id),author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,request_key uuid NOT NULL,create_payload jsonb NOT NULL,active_version uuid,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(author_id,request_key));
CREATE TABLE ayuzee_learning.course_versions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),course_id uuid NOT NULL REFERENCES ayuzee_learning.courses(id),request_key uuid NOT NULL,version integer NOT NULL CHECK(version>0),revision integer NOT NULL DEFAULT 1 CHECK(revision>0),document jsonb NOT NULL,state text NOT NULL CHECK(state IN('draft','review','rejected','published','retired')),mode text CHECK(mode IN('free','entitled')),certificate_enabled boolean NOT NULL DEFAULT false,attempt_limit integer NOT NULL DEFAULT 3 CHECK(attempt_limit BETWEEN 1 AND 10),published_at timestamptz,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(course_id,version),UNIQUE(course_id,request_key));
CREATE UNIQUE INDEX learning_one_course_draft ON ayuzee_learning.course_versions(course_id) WHERE state IN('draft','review');
ALTER TABLE ayuzee_learning.courses ADD FOREIGN KEY(active_version) REFERENCES ayuzee_learning.course_versions(id);
CREATE TABLE ayuzee_learning.course_reviewers(user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,active boolean NOT NULL DEFAULT false,expires_at timestamptz NOT NULL);
CREATE TABLE ayuzee_learning.course_decisions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),version_id uuid NOT NULL REFERENCES ayuzee_learning.course_versions(id),reviewer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,outcome text NOT NULL CHECK(outcome IN('approve','reject')),reason text NOT NULL CHECK(length(reason) BETWEEN 10 AND 500),created_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TABLE ayuzee_learning.enrolments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,version_id uuid NOT NULL REFERENCES ayuzee_learning.course_versions(id),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(user_id,version_id));
CREATE TABLE ayuzee_learning.lesson_progress(enrolment_id uuid NOT NULL REFERENCES ayuzee_learning.enrolments(id),lesson_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(enrolment_id,lesson_id));
CREATE TABLE ayuzee_learning.course_attempts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),enrolment_id uuid NOT NULL REFERENCES ayuzee_learning.enrolments(id),request_key uuid NOT NULL,answers jsonb NOT NULL,correct integer NOT NULL,passed boolean NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(enrolment_id,request_key));
CREATE TABLE ayuzee_learning.certificates(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),enrolment_id uuid UNIQUE NOT NULL REFERENCES ayuzee_learning.enrolments(id),attempt_id uuid UNIQUE NOT NULL REFERENCES ayuzee_learning.course_attempts(id),issued_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE INDEX learning_enrolment_owner ON ayuzee_learning.enrolments(user_id,created_at DESC,id);
CREATE FUNCTION ayuzee_learning.course_document_valid(d jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE v_part jsonb;
BEGIN
 IF d IS NULL OR jsonb_typeof(d)<>'object' OR d-ARRAY['title','summary','lessons','assessment','passmark']<>'{}'::jsonb OR jsonb_typeof(d->'title') IS DISTINCT FROM 'string' OR length(trim(d->>'title')) NOT BETWEEN 3 AND 160 OR jsonb_typeof(d->'summary') IS DISTINCT FROM 'string' OR length(trim(d->>'summary')) NOT BETWEEN 10 AND 1000 OR jsonb_typeof(d->'lessons') IS DISTINCT FROM 'array' OR jsonb_array_length(d->'lessons') NOT BETWEEN 1 AND 50 OR jsonb_typeof(d->'assessment') IS DISTINCT FROM 'array' OR jsonb_array_length(d->'assessment')>10 OR jsonb_typeof(d->'passmark') IS DISTINCT FROM 'number' OR COALESCE(d->>'passmark','')!~'^[0-9]{1,2}$' THEN RETURN false;END IF;
 IF(d->>'passmark')::integer>jsonb_array_length(d->'assessment') OR((d->>'passmark')::integer=0)<>(jsonb_array_length(d->'assessment')=0) THEN RETURN false;END IF;
 FOR v_part IN SELECT value FROM jsonb_array_elements(d->'lessons') LOOP
  IF jsonb_typeof(v_part)<>'object' OR v_part-ARRAY['id','title','body']<>'{}'::jsonb OR COALESCE(v_part->>'id','')!~'^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$' OR jsonb_typeof(v_part->'title') IS DISTINCT FROM 'string' OR length(trim(v_part->>'title')) NOT BETWEEN 3 AND 160 OR jsonb_typeof(v_part->'body') IS DISTINCT FROM 'string' OR length(trim(v_part->>'body')) NOT BETWEEN 10 AND 10000 THEN RETURN false;END IF;
 END LOOP;
 IF(SELECT count(DISTINCT lesson_value->>'id') FROM jsonb_array_elements(d->'lessons')lesson_value)<>jsonb_array_length(d->'lessons') THEN RETURN false;END IF;
 FOR v_part IN SELECT value FROM jsonb_array_elements(d->'assessment') LOOP
  IF jsonb_typeof(v_part)<>'object' OR v_part-ARRAY['prompt','choices','answer']<>'{}'::jsonb OR jsonb_typeof(v_part->'prompt') IS DISTINCT FROM 'string' OR length(trim(v_part->>'prompt')) NOT BETWEEN 5 AND 1000 OR jsonb_typeof(v_part->'choices') IS DISTINCT FROM 'array' OR jsonb_array_length(v_part->'choices') NOT BETWEEN 2 AND 6 OR EXISTS(SELECT 1 FROM jsonb_array_elements(v_part->'choices')v WHERE jsonb_typeof(v)<>'string' OR length(trim(v#>>'{}')) NOT BETWEEN 1 AND 200) OR jsonb_typeof(v_part->'answer') IS DISTINCT FROM 'number' OR COALESCE(v_part->>'answer','')!~'^[0-5]$' OR(v_part->>'answer')::integer>=jsonb_array_length(v_part->'choices') THEN RETURN false;END IF;
 END LOOP;RETURN true;
END $$;
CREATE FUNCTION ayuzee_learning.course_editor(w text) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$SELECT ayuzee_learning.actor(w) AND w IN('doctor','content_admin')$$;
CREATE FUNCTION ayuzee_learning.course_reviewer(w text) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT ayuzee_learning.actor(w) AND w='content_admin' AND COALESCE(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'aal','aal1')='aal2' AND ayuzee_identity.second_factor(auth.uid(),(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid) AND EXISTS(SELECT 1 FROM ayuzee_learning.course_reviewers g WHERE g.user_id=auth.uid() AND g.active AND g.expires_at>clock_timestamp())
$$;
CREATE FUNCTION ayuzee_learning.course_access(u uuid,v ayuzee_learning.course_versions,w text) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM ayuzee_learning.course_policy WHERE singleton AND enabled) AND v.state='published' AND EXISTS(SELECT 1 FROM ayuzee_learning.resources r WHERE r.id=v.course_id AND r.active AND w=ANY(r.audiences)) AND(v.mode='free' OR ayuzee_learning.has_access(u,v.course_id,w))
$$;
CREATE FUNCTION ayuzee_learning.course_version_public(v ayuzee_learning.course_versions) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('id',v.id,'course_id',v.course_id,'version',v.version,'revision',v.revision,'title',v.document->>'title','summary',v.document->>'summary','state',v.state,'mode',v.mode,'certificate_enabled',v.certificate_enabled)
$$;
-- Lock access sources in the same order as purchase activation/refunds. An
-- access revocation that wins the lock must be visible before progression.
CREATE FUNCTION ayuzee_learning.assert_course_access(u uuid,v ayuzee_learning.course_versions,w text) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM ayuzee_learning.course_policy WHERE singleton FOR SHARE;
 PERFORM 1 FROM ayuzee_learning.resources WHERE id=v.course_id FOR SHARE;
 PERFORM 1 FROM public.orders o WHERE o.id IN(SELECT source_id FROM ayuzee_learning.entitlements WHERE user_id=u AND resource_id=v.course_id AND source_kind='purchase') ORDER BY o.id FOR SHARE;
 PERFORM 1 FROM ayuzee_learning.entitlements WHERE user_id=u AND resource_id=v.course_id ORDER BY id FOR SHARE;
 IF NOT ayuzee_learning.actor(w) OR NOT ayuzee_learning.course_access(u,v,w) THEN RAISE EXCEPTION 'Current eligible learning access required' USING ERRCODE='42501';END IF;
END $$;
CREATE FUNCTION ayuzee_learning.course_api(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE u uuid:=auth.uid();w text:=p_payload->>'workspace';v ayuzee_learning.course_versions;c ayuzee_learning.courses;e ayuzee_learning.enrolments;a ayuzee_learning.course_attempts;cert ayuzee_learning.certificates;result jsonb;page integer;score integer;n integer;new_id uuid:=gen_random_uuid();lesson uuid;v_key uuid;v_answers jsonb;
BEGIN
 IF NOT ayuzee_learning.actor(w) THEN RAISE EXCEPTION 'Learning access denied' USING ERRCODE='42501';END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>200000 THEN RAISE EXCEPTION 'Invalid course request' USING ERRCODE='22023';END IF;
 IF p_action IN('catalogue','own','review_queue','enrolments') THEN
  IF p_payload-ARRAY['workspace','page']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid course fields' USING ERRCODE='22023';END IF;
  page:=COALESCE((p_payload->>'page')::integer,1);IF page NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Invalid course page' USING ERRCODE='22023';END IF;
  IF p_action='catalogue' AND NOT EXISTS(SELECT 1 FROM ayuzee_learning.course_policy WHERE singleton AND enabled) THEN RAISE EXCEPTION 'Courses unavailable' USING ERRCODE='P6100';END IF;
  IF p_action='own' AND NOT ayuzee_learning.course_editor(w) OR p_action='review_queue' AND NOT ayuzee_learning.course_reviewer(w) THEN RAISE EXCEPTION 'Content responsibility required' USING ERRCODE='42501';END IF;
  IF p_action='enrolments' THEN
   WITH selected AS(SELECT x.*,row_number()OVER(ORDER BY x.created_at DESC,x.id DESC)rn FROM ayuzee_learning.enrolments x WHERE x.user_id=u ORDER BY x.created_at DESC,x.id DESC OFFSET(page-1)*20 LIMIT 21)
   SELECT jsonb_build_object('items',COALESCE(jsonb_agg(jsonb_build_object('id',x.id,'version_id',x.version_id,'course_id',cv.course_id,'title',cv.document->>'title','available',ayuzee_learning.course_access(u,cv,w)) ORDER BY x.created_at DESC,x.id DESC)FILTER(WHERE x.rn<=(page-1)*20+20),'[]'::jsonb),'hasMore',count(*)>20) INTO result FROM selected x JOIN ayuzee_learning.course_versions cv ON cv.id=x.version_id;RETURN result;
  END IF;
  WITH selected AS(SELECT cv.* FROM ayuzee_learning.course_versions cv JOIN ayuzee_learning.courses cc ON cc.id=cv.course_id JOIN ayuzee_learning.resources r ON r.id=cc.id WHERE(p_action='catalogue' AND cc.active_version=cv.id AND cv.state='published' AND r.active AND w=ANY(r.audiences))OR(p_action='own' AND cc.author_id=u)OR(p_action='review_queue' AND cv.state='review' AND cc.author_id IS DISTINCT FROM u) ORDER BY cv.created_at DESC,cv.id DESC OFFSET(page-1)*20 LIMIT 21),numbered AS(SELECT id,row_number()OVER(ORDER BY created_at DESC,id DESC)rn FROM selected)
  SELECT jsonb_build_object('items',COALESCE(jsonb_agg(ayuzee_learning.course_version_public(cv) ORDER BY cv.created_at DESC,cv.id DESC)FILTER(WHERE n.rn<=20),'[]'::jsonb),'hasMore',count(*)>20) INTO result FROM numbered n JOIN ayuzee_learning.course_versions cv ON cv.id=n.id;RETURN result;
 ELSIF p_action='create' THEN
  IF NOT ayuzee_learning.course_editor(w) THEN RAISE EXCEPTION 'Course author required' USING ERRCODE='42501';END IF;
  IF p_payload-ARRAY['workspace','request_key','document','audiences']<>'{}'::jsonb OR NOT ayuzee_learning.course_document_valid(p_payload->'document') OR jsonb_typeof(p_payload->'audiences') IS DISTINCT FROM 'array' OR jsonb_array_length(p_payload->'audiences') NOT BETWEEN 1 AND 17 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_payload->'audiences')x WHERE x NOT IN('patient','doctor','student','therapist','provider','venue_owner','manufacturer','admin','super_admin','product_admin','blog_admin','content_admin','orders_admin','accounts_admin','doctor_admin','ayush_admin','support_admin')) THEN RAISE EXCEPTION 'Invalid course document or audiences' USING ERRCODE='22023';END IF;
  v_key:=(p_payload->>'request_key')::uuid;IF v_key IS NULL THEN RAISE EXCEPTION 'Course request key required' USING ERRCODE='22023';END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('course-create:'||u||':'||v_key,0));SELECT * INTO c FROM ayuzee_learning.courses WHERE author_id=u AND request_key=v_key;
  IF FOUND THEN IF c.create_payload IS DISTINCT FROM p_payload-ARRAY['workspace','request_key'] THEN RAISE EXCEPTION 'Course retry changed' USING ERRCODE='P6102';END IF;SELECT * INTO v FROM ayuzee_learning.course_versions WHERE course_id=c.id AND version=1;RETURN jsonb_build_object('version',ayuzee_learning.course_version_public(v));END IF;
  IF NOT ayuzee_learning.course_editor(w) THEN RAISE EXCEPTION 'Course author revoked' USING ERRCODE='42501';END IF;
  INSERT INTO ayuzee_learning.resources(id,title,kind,audiences,active)VALUES(new_id,p_payload->'document'->>'title','course',ARRAY(SELECT jsonb_array_elements_text(p_payload->'audiences')),false);
  INSERT INTO ayuzee_learning.courses(id,author_id,request_key,create_payload)VALUES(new_id,u,v_key,p_payload-ARRAY['workspace','request_key']);
  INSERT INTO ayuzee_learning.course_versions(course_id,request_key,version,document,state)VALUES(new_id,v_key,1,p_payload->'document','draft')RETURNING * INTO v;
  RETURN jsonb_build_object('version',ayuzee_learning.course_version_public(v));
 ELSIF p_action IN('draft','save','submit','fork','decide') THEN
  SELECT course_id INTO new_id FROM ayuzee_learning.course_versions WHERE id=(p_payload->>'id')::uuid;SELECT * INTO c FROM ayuzee_learning.courses WHERE id=new_id FOR UPDATE;SELECT * INTO v FROM ayuzee_learning.course_versions WHERE id=(p_payload->>'id')::uuid FOR UPDATE;
  IF v.id IS NULL THEN RAISE EXCEPTION 'Course unavailable' USING ERRCODE='42501';END IF;
  IF p_action='draft' THEN
   IF p_payload-ARRAY['workspace','id']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid draft fields' USING ERRCODE='22023';END IF;
   IF NOT(c.author_id=u AND ayuzee_learning.course_editor(w) OR ayuzee_learning.course_reviewer(w) AND c.author_id IS DISTINCT FROM u AND(v.state='review' OR EXISTS(SELECT 1 FROM ayuzee_learning.course_decisions WHERE version_id=v.id AND reviewer_id=u))) THEN RAISE EXCEPTION 'Draft access denied' USING ERRCODE='42501';END IF;
   RETURN jsonb_build_object('version',ayuzee_learning.course_version_public(v),'document',v.document);
  END IF;
  IF p_action='decide' THEN
   IF p_payload-ARRAY['workspace','id','revision','outcome','reason','mode','certificate_enabled']<>'{}'::jsonb OR NOT ayuzee_learning.course_reviewer(w) OR c.author_id IS NOT DISTINCT FROM u THEN RAISE EXCEPTION 'Independent assigned content reviewer required' USING ERRCODE='42501';END IF;
   IF length(trim(COALESCE(p_payload->>'reason',''))) NOT BETWEEN 10 AND 500 OR p_payload->>'outcome' IS NULL OR p_payload->>'outcome' NOT IN('approve','reject') OR p_payload->>'mode' IS NULL OR p_payload->>'mode' NOT IN('free','entitled') OR jsonb_typeof(p_payload->'certificate_enabled') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Review outcome and reason required' USING ERRCODE='22023';END IF;
   IF v.state<>'review' OR v.revision IS DISTINCT FROM(p_payload->>'revision')::integer THEN RAISE EXCEPTION 'Course changed; refresh before deciding' USING ERRCODE='P6103';END IF;
   IF(p_payload->>'certificate_enabled')::boolean AND(jsonb_array_length(v.document->'assessment')=0 OR NOT EXISTS(SELECT 1 FROM ayuzee_learning.course_policy WHERE singleton AND certificates_enabled)) THEN RAISE EXCEPTION 'Approved assessment and certificate policy required' USING ERRCODE='P6100';END IF;
   UPDATE ayuzee_learning.course_versions SET state=CASE WHEN p_payload->>'outcome'='approve' THEN 'published' ELSE 'rejected' END,mode=p_payload->>'mode',certificate_enabled=(p_payload->>'certificate_enabled')::boolean,attempt_limit=(SELECT attempt_limit FROM ayuzee_learning.course_policy WHERE singleton),revision=revision+1,published_at=CASE WHEN p_payload->>'outcome'='approve' THEN clock_timestamp() END WHERE id=v.id RETURNING * INTO v;
   INSERT INTO ayuzee_learning.course_decisions(version_id,reviewer_id,outcome,reason)VALUES(v.id,u,p_payload->>'outcome',trim(p_payload->>'reason'));
   IF v.state='published' THEN UPDATE ayuzee_learning.courses SET active_version=v.id WHERE id=c.id;UPDATE ayuzee_learning.resources SET active=true,title=v.document->>'title' WHERE id=c.id;END IF;
  ELSE
   IF c.author_id IS DISTINCT FROM u OR NOT ayuzee_learning.course_editor(w) THEN RAISE EXCEPTION 'Owned course author required' USING ERRCODE='42501';END IF;
   IF p_action='fork' THEN
    IF p_payload-ARRAY['workspace','id','request_key']<>'{}'::jsonb OR(p_payload->>'request_key')::uuid IS NULL THEN RAISE EXCEPTION 'Invalid version request' USING ERRCODE='22023';END IF;
    SELECT * INTO v FROM ayuzee_learning.course_versions WHERE course_id=c.id AND request_key=(p_payload->>'request_key')::uuid;
    IF NOT FOUND THEN
     SELECT * INTO v FROM ayuzee_learning.course_versions WHERE id=(p_payload->>'id')::uuid;
     IF v.state NOT IN('published','rejected','retired') THEN RAISE EXCEPTION 'Resume the existing draft' USING ERRCODE='P6103';END IF;
     INSERT INTO ayuzee_learning.course_versions(course_id,request_key,version,document,state)SELECT c.id,(p_payload->>'request_key')::uuid,max(version)+1,v.document,'draft' FROM ayuzee_learning.course_versions WHERE course_id=c.id RETURNING * INTO v;
    END IF;
   ELSE
    IF p_payload-ARRAY['workspace','id','revision','document']<>'{}'::jsonb OR(p_action='submit' AND p_payload?'document') THEN RAISE EXCEPTION 'Invalid course edit fields' USING ERRCODE='22023';END IF;
    IF v.state<>'draft' OR v.revision IS DISTINCT FROM(p_payload->>'revision')::integer THEN RAISE EXCEPTION 'Draft changed; refresh before editing' USING ERRCODE='P6103';END IF;
    IF p_action='save' THEN
     IF NOT ayuzee_learning.course_document_valid(p_payload->'document') THEN RAISE EXCEPTION 'Invalid course document' USING ERRCODE='22023';END IF;
     UPDATE ayuzee_learning.course_versions SET document=p_payload->'document',revision=revision+1 WHERE id=v.id RETURNING * INTO v;
    ELSE UPDATE ayuzee_learning.course_versions SET state='review',revision=revision+1 WHERE id=v.id RETURNING * INTO v;END IF;
   END IF;
  END IF;
  RETURN jsonb_build_object('version',ayuzee_learning.course_version_public(v));
 ELSIF p_action='enrol' THEN
  IF p_payload-ARRAY['workspace','course_id','version_id']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid enrolment fields' USING ERRCODE='22023';END IF;
  SELECT * INTO c FROM ayuzee_learning.courses WHERE id=(p_payload->>'course_id')::uuid FOR SHARE;SELECT * INTO v FROM ayuzee_learning.course_versions WHERE id=(p_payload->>'version_id')::uuid AND course_id=c.id FOR SHARE;
  IF v.id IS NOT NULL AND v.id IS DISTINCT FROM c.active_version AND NOT EXISTS(SELECT 1 FROM ayuzee_learning.enrolments WHERE user_id=u AND version_id=v.id) THEN RAISE EXCEPTION 'Published version changed; refresh before enrolling' USING ERRCODE='P6103';END IF;
  IF v.id IS NULL OR NOT ayuzee_learning.actor(w) OR NOT ayuzee_learning.course_access(u,v,w) THEN RAISE EXCEPTION 'Current eligible course access required' USING ERRCODE='42501';END IF;
  PERFORM ayuzee_learning.assert_course_access(u,v,w);
  INSERT INTO ayuzee_learning.enrolments(user_id,version_id)VALUES(u,v.id)ON CONFLICT(user_id,version_id)DO NOTHING;SELECT * INTO e FROM ayuzee_learning.enrolments WHERE user_id=u AND version_id=v.id;RETURN jsonb_build_object('id',e.id);
 ELSIF p_action IN('read','complete_lesson','assess','issue') THEN
  IF p_payload-ARRAY['workspace','id','lesson_id','answers','request_key']<>'{}'::jsonb OR(p_action<>'complete_lesson' AND p_payload?'lesson_id') OR(p_action<>'assess' AND(p_payload?'answers' OR p_payload?'request_key')) THEN RAISE EXCEPTION 'Invalid progression fields' USING ERRCODE='22023';END IF;
  SELECT * INTO e FROM ayuzee_learning.enrolments WHERE id=(p_payload->>'id')::uuid AND user_id=u FOR UPDATE;SELECT * INTO v FROM ayuzee_learning.course_versions WHERE id=e.version_id FOR SHARE;
  IF e.id IS NULL OR NOT ayuzee_learning.course_access(u,v,w) OR NOT ayuzee_learning.actor(w) THEN RAISE EXCEPTION 'Owned eligible enrolment required' USING ERRCODE='42501';END IF;
  PERFORM ayuzee_learning.assert_course_access(u,v,w);
  IF p_action='complete_lesson' THEN
   lesson:=(p_payload->>'lesson_id')::uuid;IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v.document->'lessons')x WHERE x->>'id'=lesson::text) THEN RAISE EXCEPTION 'Published lesson required' USING ERRCODE='42501';END IF;
   INSERT INTO ayuzee_learning.lesson_progress(enrolment_id,lesson_id)VALUES(e.id,lesson)ON CONFLICT DO NOTHING;
  ELSIF p_action='assess' THEN
   v_key:=(p_payload->>'request_key')::uuid;v_answers:=p_payload->'answers';n:=jsonb_array_length(v.document->'assessment');
   IF v_key IS NULL OR n=0 OR jsonb_typeof(v_answers) IS DISTINCT FROM 'array' OR jsonb_array_length(v_answers)<>n OR EXISTS(SELECT 1 FROM jsonb_array_elements(v_answers)WITH ORDINALITY x WHERE jsonb_typeof(x.value)<>'number' OR(x.value#>>'{}')!~'^[0-5]$' OR(x.value#>>'{}')::integer>=jsonb_array_length(v.document->'assessment'->(x.ordinality-1)::integer->'choices')) THEN RAISE EXCEPTION 'Answer each published assessment question' USING ERRCODE='22023';END IF;
   SELECT * INTO a FROM ayuzee_learning.course_attempts WHERE enrolment_id=e.id AND request_key=v_key;
   IF FOUND THEN IF a.answers IS DISTINCT FROM v_answers THEN RAISE EXCEPTION 'Assessment retry changed' USING ERRCODE='P6102';END IF;
   ELSE
    IF(SELECT count(*) FROM ayuzee_learning.course_attempts WHERE enrolment_id=e.id)>=v.attempt_limit THEN RAISE EXCEPTION 'Assessment attempt limit reached; contact support' USING ERRCODE='P6104';END IF;
    SELECT count(*) INTO score FROM jsonb_array_elements(v_answers)WITH ORDINALITY x WHERE(x.value#>>'{}')::integer=(v.document->'assessment'->(x.ordinality-1)::integer->>'answer')::integer;
    INSERT INTO ayuzee_learning.course_attempts(enrolment_id,request_key,answers,correct,passed)VALUES(e.id,v_key,v_answers,score,score>=(v.document->>'passmark')::integer)RETURNING * INTO a;
   END IF;
   RETURN jsonb_build_object('correct',a.correct,'total',n,'passed',a.passed);
  ELSIF p_action='issue' THEN
   IF NOT v.certificate_enabled OR NOT(SELECT certificates_enabled FROM ayuzee_learning.course_policy WHERE singleton FOR SHARE) OR(SELECT count(*) FROM ayuzee_learning.lesson_progress WHERE enrolment_id=e.id)<>jsonb_array_length(v.document->'lessons') THEN RAISE EXCEPTION 'Verified learning completion required' USING ERRCODE='P6105';END IF;
   SELECT * INTO a FROM ayuzee_learning.course_attempts WHERE enrolment_id=e.id AND passed ORDER BY created_at,id LIMIT 1;
   IF a.id IS NULL THEN RAISE EXCEPTION 'Passed version-specific assessment required' USING ERRCODE='P6105';END IF;
   INSERT INTO ayuzee_learning.certificates(enrolment_id,attempt_id)VALUES(e.id,a.id)ON CONFLICT(enrolment_id)DO NOTHING;SELECT * INTO cert FROM ayuzee_learning.certificates WHERE enrolment_id=e.id;RETURN jsonb_build_object('id',cert.id,'issued_at',cert.issued_at,'course_title',v.document->>'title','version',v.version);
  END IF;
  SELECT jsonb_build_object('id',e.id,'version',ayuzee_learning.course_version_public(v),'lessons',v.document->'lessons','assessment',COALESCE((SELECT jsonb_agg(jsonb_build_object('prompt',x->>'prompt','choices',x->'choices'))FROM jsonb_array_elements(v.document->'assessment')x),'[]'::jsonb),'completed',COALESCE((SELECT jsonb_agg(lesson_id ORDER BY lesson_id)FROM ayuzee_learning.lesson_progress WHERE enrolment_id=e.id),'[]'::jsonb),'passmark',(v.document->>'passmark')::integer,'attempt_limit',v.attempt_limit,'attempts',(SELECT count(*)FROM ayuzee_learning.course_attempts WHERE enrolment_id=e.id),'passed',EXISTS(SELECT 1 FROM ayuzee_learning.course_attempts WHERE enrolment_id=e.id AND passed),'last_result',(SELECT jsonb_build_object('correct',correct,'total',jsonb_array_length(v.document->'assessment'),'passed',passed)FROM ayuzee_learning.course_attempts WHERE enrolment_id=e.id ORDER BY created_at DESC,id DESC LIMIT 1),'certificate',CASE WHEN cf.id IS NULL THEN NULL ELSE jsonb_build_object('id',cf.id,'issued_at',cf.issued_at,'course_title',v.document->>'title','version',v.version)END) INTO result FROM(SELECT true)s LEFT JOIN ayuzee_learning.certificates cf ON cf.enrolment_id=e.id;RETURN result;
 ELSE RAISE EXCEPTION 'Unsupported course action' USING ERRCODE='22023';END IF;
END $$;
CREATE FUNCTION ayuzee_learning.course_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT ayuzee_private.rbac_server() THEN RAISE EXCEPTION 'Trusted content operator required' USING ERRCODE='42501';END IF;
 IF p_action<>'reviewer' OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR p_payload-ARRAY['user_id','active','expires_at','reason']<>'{}'::jsonb OR jsonb_typeof(p_payload->'active') IS DISTINCT FROM 'boolean' OR length(trim(COALESCE(p_payload->>'reason',''))) NOT BETWEEN 10 AND 500 OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(p_payload->>'user_id')::uuid AND role::text='content_admin') THEN RAISE EXCEPTION 'Explicit content review delegation required' USING ERRCODE='22023';END IF;
 INSERT INTO ayuzee_learning.course_reviewers(user_id,active,expires_at)VALUES((p_payload->>'user_id')::uuid,(p_payload->>'active')::boolean,(p_payload->>'expires_at')::timestamptz)ON CONFLICT(user_id)DO UPDATE SET active=EXCLUDED.active,expires_at=EXCLUDED.expires_at;
 INSERT INTO ayuzee_authority.audit(action,target_id,reason)VALUES('course_reviewer',(p_payload->>'user_id')::uuid,trim(p_payload->>'reason'));RETURN jsonb_build_object('saved',true);
END $$;
CREATE FUNCTION public.learning_courses(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ayuzee_learning.course_api(p_action,p_payload)$$;
CREATE FUNCTION public.learning_courses_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ayuzee_learning.course_worker(p_action,p_payload)$$;
DO $$DECLARE t text;BEGIN FOREACH t IN ARRAY ARRAY['course_policy','courses','course_versions','course_reviewers','course_decisions','enrolments','lesson_progress','course_attempts','certificates'] LOOP EXECUTE format('ALTER TABLE ayuzee_learning.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('REVOKE ALL ON ayuzee_learning.%I FROM PUBLIC,anon,authenticated,service_role',t);END LOOP;END $$;
REVOKE ALL ON FUNCTION ayuzee_learning.course_document_valid(jsonb),ayuzee_learning.course_editor(text),ayuzee_learning.course_reviewer(text),ayuzee_learning.course_access(uuid,ayuzee_learning.course_versions,text),ayuzee_learning.assert_course_access(uuid,ayuzee_learning.course_versions,text),ayuzee_learning.course_version_public(ayuzee_learning.course_versions),ayuzee_learning.course_api(text,jsonb),ayuzee_learning.course_worker(text,jsonb),public.learning_courses(text,jsonb),public.learning_courses_worker(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ayuzee_learning.course_api(text,jsonb),public.learning_courses(text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION ayuzee_learning.course_worker(text,jsonb),public.learning_courses_worker(text,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
