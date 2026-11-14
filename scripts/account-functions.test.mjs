import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const names = ['check-badges','job-fraud-detect','panchakarma-seed','panchakarma-check-conflicts','create-delhivery-shipment','delhivery-track','razorpay-refund','credit-referral','process-payout','settle-therapy-session'];
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString('base64');
test('all audited unfinished privileged function entrypoints deny execution', async () => {
  const shared = moduleUrl(await read('../supabase/functions/_shared/preview.ts'));
  const priorDeno = globalThis.Deno, priorFetch = globalThis.fetch;
  let handler;
  globalThis.Deno = { serve: value => { handler = value; }, env: { get: () => { throw new Error('Unexpected credential access'); } } };
  globalThis.fetch = () => { throw new Error('Unexpected provider request'); };
  try {
    for (const name of names) {
      handler = null;
      const source = await read('../supabase/functions/' + name + '/index.ts');
      assert.deepEqual([...source.matchAll(/from\s+["']([^"']+)/g)].map(match => match[1]), ['../_shared/preview.ts']);
      await import(moduleUrl(source.replace('../_shared/preview.ts', shared) + '\n// ' + name));
      assert.equal(typeof handler, 'function', name);
      for (const method of ['GET','POST','DELETE']) {
        const response = handler(new Request('https://fixture.invalid/functions/v1/' + name, { method,
          ...(method === 'POST' ? { body: JSON.stringify({ user_id: 'another-account', role: 'admin', token: 'synthetic-sensitive-value' }) } : {}) }));
        assert.equal(response.status, 503, name);
        const text = await response.text();
        assert.equal(JSON.parse(text).success, false); assert.equal(JSON.parse(text).code, 'FEATURE_PREVIEW');
        assert.ok(!text.includes('synthetic-sensitive-value'));
      }
      assert.equal(handler(new Request('https://fixture.invalid', { method: 'OPTIONS' })).status, 204);
    }
  } finally { globalThis.Deno = priorDeno; globalThis.fetch = priorFetch; }
});

test('retained financial implementations match their recovery hashes and are not active imports', async () => {
  const { createHash } = await import('node:crypto');
  const manifest=JSON.parse(await read('../docs/release/legacy-finance-containment.json'));
  for(const item of [...manifest.retained,...manifest.browserCallers])assert.equal(createHash('sha256').update(await read('../'+item.retainedSource)).digest('hex'),item.sha256);
  for(const item of manifest.browserCallers){const source=await read('../'+item.source);assert.ok(source.includes('@/features/wallet/legacyFinance'));assert.ok(!source.includes('@/integrations/supabase/client'));}
});
