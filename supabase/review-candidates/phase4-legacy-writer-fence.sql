-- LOCAL-ONLY forward containment. No balance import or historical data rewrite.
-- All legacy funds writes stop, including older privileged SECURITY DEFINER RPCs.
BEGIN;
CREATE FUNCTION ayuzee_finance.guard_legacy_writer() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF session_user IN('postgres','supabase_admin') AND current_user IN('postgres','supabase_admin') THEN
  IF TG_OP='TRUNCATE' THEN RETURN NULL;ELSIF TG_OP='DELETE' THEN RETURN OLD;ELSE RETURN NEW;END IF;
 END IF;
 RAISE EXCEPTION 'Legacy funds are read only pending reconciliation' USING ERRCODE='42501';
END $$;
REVOKE ALL ON FUNCTION ayuzee_finance.guard_legacy_writer() FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE ayuzee_finance.legacy_fences(relation_name text PRIMARY KEY,installed_at timestamptz NOT NULL DEFAULT clock_timestamp());
ALTER TABLE ayuzee_finance.legacy_fences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ayuzee_finance.legacy_fences FROM PUBLIC,anon,authenticated,service_role;
DO $$DECLARE name text;relation regclass;BEGIN
 FOREACH name IN ARRAY ARRAY['user_coins','user_wallets','wallets','wallet_transactions','ayuzee_wallets','ayuzee_wallet_transactions','payout_requests','referral_commissions','doctor_earnings','therapy_settlements','user_points','ayuzee_transactions','coin_transactions','student_quiz_progress','student_coin_transactions','coin_redemptions','beyond_user_coins','beyond_coin_transactions','beyond_user_xp','beyond_xp_transactions','user_badges','user_streaks','beyond_streaks','beyond_user_badges'] LOOP
  relation:=to_regclass('public.'||name);
  IF relation IS NULL THEN CONTINUE;END IF;
  IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=relation AND relkind IN('r','p')) THEN RAISE EXCEPTION 'Expected legacy funds table; inspect schema first';END IF;
  EXECUTE format('REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON TABLE %s FROM PUBLIC,anon,authenticated,service_role',relation);
  EXECUTE format('CREATE TRIGGER finance_legacy_frozen BEFORE INSERT OR UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION ayuzee_finance.guard_legacy_writer()',relation);
  EXECUTE format('CREATE TRIGGER finance_legacy_truncate_frozen BEFORE TRUNCATE ON %s FOR EACH STATEMENT EXECUTE FUNCTION ayuzee_finance.guard_legacy_writer()',relation);
  INSERT INTO ayuzee_finance.legacy_fences(relation_name) VALUES(name);
 END LOOP;
END $$;
COMMIT;
