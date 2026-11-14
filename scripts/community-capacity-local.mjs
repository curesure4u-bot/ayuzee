// Synthetic PostgreSQL workload only. No hosted project, network or provider.
// Use --sample for the short diagnostic; acceptance uses the complete hour.
import { PGlite } from '@electric-sql/pglite';
import { writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { communityFixture } from '../tests/database/community-fixture.mjs';
import { id } from '../tests/database/scoped-fixture.mjs';
const sample = process.argv.includes('--sample');
const rampOnly = process.argv.includes('--ramp-only');
const output = '/Users/sai/Codex/Ayuzee-Project-Handover/work/r1-r3-local-2026-11-05/community-capacity-' + (sample ? 'sample' : rampOnly ? 'ramp' : 'soak') + '.json';
const db = new PGlite();
const result = { date: new Date().toISOString(), engine: 'Isolated in-memory PostgreSQL/PGlite; delegated roles and real candidate RPCs', hosted: false, paidResources: false, providerRequests: 0, fixture: { accounts: 10000, posts: 100000 }, sample, measurements: [], errors: [], completed: false };
let interrupted = false; process.on('SIGINT', () => { interrupted = true; }); process.on('SIGTERM', () => { interrupted = true; });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function p95(values) { const copy = [...values].sort((a,b) => a-b); return copy[Math.max(0, Math.ceil(copy.length * .95) - 1)] ?? 0; }
let serial = 0;
async function rpc(user, action, payload) {
  await db.exec('SET SESSION AUTHORIZATION authenticator; SET ROLE authenticated');
  try { await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role','authenticated',false)", [id(user)]); const r = await db.query('SELECT public.community_portal($1,$2) value', [action, { workspace: 'patient', ...payload }]); return r.rows[0].value; }
  finally { await db.exec("SET SESSION AUTHORIZATION postgres;RESET ROLE;SELECT set_config('request.jwt.claim.sub','',false),set_config('request.jwt.claim.role','',false)"); }
}
try {
  console.log('Preparing 10,000 synthetic accounts and 100,000 posts; no hosted traffic.');
  await communityFixture(db);
  await db.exec("INSERT INTO auth.users(id,email) SELECT ('00000000-0000-4000-8000-'||lpad((10000+g)::text,12,'0'))::uuid,'capacity-'||g||'@example.invalid' FROM generate_series(1,10000)g;");
  await db.exec("INSERT INTO public.profiles(user_id,full_name) SELECT id,'Synthetic capacity member' FROM auth.users WHERE email LIKE 'capacity-%' ON CONFLICT(user_id) DO NOTHING");
  await db.exec("INSERT INTO public.user_roles(user_id,role) SELECT id,'patient' FROM auth.users WHERE email LIKE 'capacity-%' ON CONFLICT(user_id,role) DO NOTHING");
  await db.exec(`INSERT INTO public.feed_posts(id,author_user_id,author_name,title,body,visibility,post_type,created_at) SELECT ('60000000-0000-4000-8000-'||lpad(g::text,12,'0'))::uuid,'${id(1)}','Synthetic author','Synthetic community '||g,'Synthetic discussion for a controlled local capacity test only.',CASE WHEN g%10=0 THEN 'doctor' WHEN g%5=0 THEN 'patient' ELSE 'public' END,'public_post',clock_timestamp()-(g||' seconds')::interval FROM generate_series(1,100000)g;ANALYZE public.feed_posts;ANALYZE public.profiles;ANALYZE public.user_roles;`);
  result.schemaSha256 = createHash('sha256').update(await readFile('supabase/review-candidates/phase2-community-portal.sql')).digest('hex');
  const stages = sample ? [{ users: 1000, seconds: 0, requests: 30 }] : [{ users: 100, seconds: 30 }, { users: 250, seconds: 30 }, { users: 500, seconds: 30 }, ...(rampOnly ? [] : [{ users: 1000, seconds: 3600 }])];
  for (const stage of stages) {
    const start = performance.now(), reads = [], writes = []; let count = 0, failures = 0, backlog = 0;
    const interval = 20000 / stage.users; let next = start;
    console.log(JSON.stringify({ stage: stage.users, durationSeconds: stage.seconds, targetActionsPerSecond: stage.users / 20 }));
    let announced = 0;
    while (!interrupted && (sample ? count < stage.requests : performance.now() - start < stage.seconds * 1000)) {
      if (process.memoryUsage().rss > 1400 * 1024 * 1024) throw Error('Local memory safety budget exceeded');
      while (!sample && performance.now() < next) await sleep(Math.min(100, next - performance.now()));
      const begun = performance.now(), user = 10001 + serial % 1000, kind = serial % 10;
      try {
        let r;
        if (kind < 7) { r = await rpc(user, 'feed', { audience: 'public', kind: 'all', sort: 'recent', page: 1 + serial % 10, query: '' }); if (r.posts.some(p => p.audience !== 'public') || r.posts.length > 12) throw Error('Audience/page isolation violated'); }
        else if (kind < 9) { r = await rpc(user, 'like', { id: '60000000-0000-4000-8000-' + String(1 + serial % 9).padStart(12, '0'), liked: serial % 2 === 0 }); }
        else r = await rpc(user, 'notifications', {});
        if (!r) throw Error('Missing persisted RPC result');
      } catch (error) { failures++; if (result.errors.length < 12) result.errors.push({ code: error.code ?? 'ASSERTION', message: String(error.message).slice(0,200) }); }
      const elapsed = performance.now() - begun; (kind < 7 || kind === 9 ? reads : writes).push(elapsed); count++; serial++; next += interval;
      backlog = Math.max(backlog, performance.now() - next);
      const minute = Math.floor((performance.now() - start) / 60000);
      if (minute > announced) { announced = minute; console.log(JSON.stringify({ users: stage.users, minute, requests: count, failures, readP95: Math.round(p95(reads)), writeP95: Math.round(p95(writes)), scheduleLagMs: Math.round(backlog) })); }
    }
    const duration = performance.now() - start;
    result.measurements.push({ users: stage.users, targetDurationSeconds: stage.seconds, durationSeconds: Math.round(duration / 1000), requests: count, unexpectedFailures: failures, errorRate: count ? failures / count : 0, readP95Ms: Math.round(p95(reads)), writeP95Ms: Math.round(p95(writes)), achievedRequestsPerSecond: Math.round(count * 1000 / duration * 100) / 100, peakScheduleLagMs: Math.round(backlog) });
    console.log(JSON.stringify(result.measurements.at(-1)));
    if (failures || p95(reads) > 1000 || p95(writes) > 2000) throw Error('Capacity acceptance threshold failed');
    if (interrupted) break;
  }
  result.completed = !interrupted;
  result.rampOnly = rampOnly;
  result.accepted = !sample && !rampOnly && result.completed && result.measurements.at(-1)?.durationSeconds >= 3600 && result.measurements.at(-1)?.achievedRequestsPerSecond >= 49.5 && result.errors.length === 0;
  result.rampAccepted = rampOnly && result.completed && result.measurements.every(stage => stage.unexpectedFailures === 0 && stage.readP95Ms <= 1000 && stage.writeP95Ms <= 2000 && stage.achievedRequestsPerSecond >= stage.users / 20 * .99 && stage.achievedRequestsPerSecond <= stage.users / 20 * 1.02);
  result.limitations = 'This isolates candidate SQL and scope predicates on a developer workstation. It is not Supabase Auth/PostgREST/Netlify/provider or production capacity acceptance. One serial PostgreSQL session serves scheduled virtual users; request schedule/lag is explicit.';
} catch (error) { result.failure = error.message; process.exitCode = 1; }
finally { await db.close(); await writeFile(output, JSON.stringify(result, null, 2) + '\n'); console.log('Saved synthetic capacity evidence: ' + output); }
