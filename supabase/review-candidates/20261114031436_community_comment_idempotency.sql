-- Apply after the community pagination candidate.
BEGIN;

CREATE TABLE ayuzee_private.community_reply_receipts (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_key uuid NOT NULL,
  post_id uuid NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  body_hash bytea NOT NULL,
  PRIMARY KEY (user_id, request_key)
);
ALTER TABLE ayuzee_private.community_reply_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ayuzee_private.community_reply_receipts FROM PUBLIC, anon, authenticated, service_role;

DO $patch$
DECLARE
  predecessor text;
  updated text;
BEGIN
  SELECT prosrc INTO predecessor
  FROM pg_proc WHERE oid = 'ayuzee_private.community_portal(text,jsonb)'::regprocedure;
  IF md5(predecessor) IS DISTINCT FROM '42b87973e2a30643382394d7fd16cf24' THEN
    RAISE EXCEPTION 'Community pagination predecessor changed';
  END IF;

  updated := replace(predecessor, 'cursor_id uuid;',
    'cursor_id uuid; reply_key uuid; reply_hash bytea;');
  updated := replace(updated, $old$  INSERT INTO public.feed_comments(post_id,user_id,author_name,body) VALUES(target,u,v->>'name',v_body);$old$, $new$
  reply_key := (p_payload->>'request_key')::uuid;
  IF reply_key IS NOT NULL THEN
    reply_hash := sha256(convert_to(v_body, 'UTF8'));
    INSERT INTO ayuzee_private.community_reply_receipts(user_id, request_key, post_id, body_hash)
    VALUES (u, reply_key, target, reply_hash)
    ON CONFLICT (user_id, request_key) DO NOTHING;
    IF NOT FOUND THEN
      IF NOT EXISTS (
        SELECT 1 FROM ayuzee_private.community_reply_receipts r
        WHERE r.user_id = u AND r.request_key = reply_key AND r.post_id = target AND r.body_hash = reply_hash
      ) THEN
        RAISE EXCEPTION 'Reply request has changed' USING ERRCODE = '22023';
      END IF;
      RETURN '{}'::jsonb;
    END IF;
  END IF;
  INSERT INTO public.feed_comments(post_id,user_id,author_name,body) VALUES(target,u,v->>'name',v_body);$new$);
  IF position('INSERT INTO ayuzee_private.community_reply_receipts' IN updated) = 0 THEN
    RAISE EXCEPTION 'Community reply transformation incomplete';
  END IF;
  EXECUTE format($ddl$
    CREATE OR REPLACE FUNCTION ayuzee_private.community_portal(p_action text,p_payload jsonb)
    RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='5s'
    AS %L
  $ddl$, updated);
END
$patch$;
COMMIT;
