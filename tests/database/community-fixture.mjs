import { readFile } from 'node:fs/promises';
import { scopedFixture, localRepair } from './scoped-fixture.mjs';
const read = p => readFile(new URL('../../' + p, import.meta.url), 'utf8');
export async function communityFixture(db) {
  const f = await scopedFixture(); await db.exec(f.sql);
  await db.exec(await localRepair(db, f.metadata, 'supabase/migrations/20261103193309_phase0_2_scoped_access.sql'));
  await db.exec(await read('supabase/migrations/20261103195736_auth_lifecycle_permissions.sql'));
  await db.exec('DROP TRIGGER fixture_signup ON auth.users; DROP FUNCTION public.fixture_signup()');
  await db.exec(await read('supabase/migrations/20261104040057_account_onboarding_contract.sql'));
  await communityTablesFixture(db);
}
export async function communityTablesFixture(db){
  await db.exec(await read('scripts/create_feed_posts_table.sql'));
  await db.exec((await read('scripts/create_community_engagement_tables.sql')).split('-- ┌─────────────────────────────────────────────────────────────────────────────┐\n-- │ 2.')[0]);
  const notifications = await read('scripts/create_unified_notifications.sql');
  await db.exec(notifications.split('-- HELPER FUNCTION')[0]);
  const fn = notifications.match(/CREATE OR REPLACE FUNCTION create_notification\([\s\S]*?LANGUAGE plpgsql SECURITY DEFINER;/);
  if (!fn) throw Error('Notification fixture contract changed');
  await db.exec(fn[0]);
  await db.exec('GRANT ALL ON public.feed_posts,public.feed_comments,public.feed_likes,public.feed_poll_votes,public.unified_notifications TO anon,authenticated,service_role');
  await db.exec(await read('supabase/review-candidates/phase2-community-portal.sql'));
}
