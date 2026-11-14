import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { coursesFixture } from '../tests/database/courses-fixture.mjs';
import { communityTablesFixture } from '../tests/database/community-fixture.mjs';
import { accountRoles } from '../src/features/access/roles.ts';

const read = name => readFile(new URL('../supabase/review-candidates/' + name, import.meta.url), 'utf8');
const remaining = ['phase4-redemption.sql', 'phase4-payouts.sql', 'phase4-legacy-writer-fence.sql'];
const roleCandidates = ['phase1-role-vocabulary.sql', 'phase1-effective-account.sql'];
const installedFunctions = ['account_effective_roles', 'account_accept_staff', 'account_staff_worker', 'community_portal', 'professional_portal', 'commerce_checkout', 'commerce_payment', 'commerce_fulfilment', 'commerce_resolution', 'wallet_ledger_status', 'finance_payouts'];

async function replay(db) {
  await coursesFixture(db);
  for (const candidate of remaining) await db.exec(await read(candidate));
  await communityTablesFixture(db);
  await db.exec(await read('phase2-community-lifecycle.sql'));
  for (const candidate of roleCandidates) await db.exec(await read(candidate));
  await db.exec(await read('phase2-community-pagination.sql'));
}

async function schemaFingerprint(db) {
  const { rows } = await db.query(`
    SELECT n.nspname AS schema, p.proname AS object, pg_get_function_identity_arguments(p.oid) AS arguments,
      md5(pg_get_functiondef(p.oid)) AS definition, p.proacl::text AS acl
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname LIKE 'ayuzee_%' OR n.nspname='public'
    ORDER BY n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)
  `);
  const policies = await db.query(`SELECT schemaname, tablename, policyname, roles::text, cmd, qual, with_check
    FROM pg_policies WHERE schemaname LIKE 'ayuzee_%' OR schemaname='public'
    ORDER BY schemaname, tablename, policyname`);
  const relations = await db.query(`SELECT n.nspname, c.relname, c.relkind, c.relrowsecurity, c.relacl::text
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE (n.nspname LIKE 'ayuzee_%' OR n.nspname='public') AND c.relkind IN ('r','p','v','m')
    ORDER BY n.nspname,c.relname`);
  const constraints = await db.query(`SELECT n.nspname, c.relname, x.conname, pg_get_constraintdef(x.oid) AS definition
    FROM pg_constraint x JOIN pg_class c ON c.oid=x.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname LIKE 'ayuzee_%' OR n.nspname='public' ORDER BY n.nspname,c.relname,x.conname`);
  const indexes = await db.query(`SELECT schemaname,tablename,indexname,indexdef FROM pg_indexes
    WHERE schemaname LIKE 'ayuzee_%' OR schemaname='public' ORDER BY schemaname,tablename,indexname`);
  return { functions: rows, policies: policies.rows, relations: relations.rows, constraints: constraints.rows, indexes: indexes.rows };
}

test('the supported local R1–R3 schema replays deterministically with the expected role and RPC contracts', async () => {
  const first = new PGlite();
  let expected;
  try {
    await replay(first);
    expected = await schemaFingerprint(first);
    const rpcNames = new Set(expected.functions.filter(row => row.schema === 'public').map(row => row.object));
    for (const name of installedFunctions) assert.ok(rpcNames.has(name), `Missing ${name}`);
    const enumRows = await first.query("SELECT enumlabel FROM pg_enum WHERE enumtypid='public.app_role'::regtype");
    for (const role of accountRoles) assert.ok(enumRows.rows.some(row => row.enumlabel === role), `Missing ${role}`);
    const insecure = await first.query(`SELECT n.nspname, c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname IN ('ayuzee_identity','ayuzee_authority','ayuzee_finance','ayuzee_learning','ayuzee_commerce')
      AND c.relkind IN ('r','p') AND (has_table_privilege('anon',c.oid,'INSERT') OR has_table_privilege('authenticated',c.oid,'UPDATE') OR has_table_privilege('authenticated',c.oid,'DELETE'))`);
    assert.deepEqual(insecure.rows, []);
  } finally { await first.close(); }
  const second = new PGlite();
  try {
    await replay(second);
    assert.deepEqual(await schemaFingerprint(second), expected);
  } finally { await second.close(); }
});

test('legacy writer fence rejects incompatible catalog shape and rolls back its forward changes', async () => {
  const db = new PGlite();
  try {
    await coursesFixture(db);
    await db.exec('CREATE VIEW public.user_wallets AS SELECT 42 AS synthetic_balance');
    const initial = await schemaFingerprint(db);
    await assert.rejects(db.exec(await read('phase4-legacy-writer-fence.sql')), /Expected legacy funds table/);
    await db.exec('ROLLBACK');
    assert.deepEqual(await schemaFingerprint(db), initial);
    assert.equal((await db.query('SELECT synthetic_balance FROM public.user_wallets')).rows[0].synthetic_balance, 42);
    await db.exec('DROP VIEW public.user_wallets; CREATE TABLE public.user_wallets(balance integer); INSERT INTO public.user_wallets VALUES(42)');
    await db.exec(await read('phase4-legacy-writer-fence.sql'));
    assert.equal((await db.query('SELECT balance FROM public.user_wallets')).rows[0].balance, 42);
    assert.equal((await db.query("SELECT count(*)::int n FROM ayuzee_finance.legacy_fences WHERE relation_name='user_wallets'")).rows[0].n, 1);
  } finally { await db.close(); }
});
