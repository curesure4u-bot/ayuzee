// Offline review only: no database SDK, environment variables or provider transport.
import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { reconcileLegacyFunds } from '../src/features/wallet/legacyReconciliation.ts';
const path = process.argv[2];
if (!path || process.argv.length !== 3) {
 console.error('Usage: npm run reconcile:legacy:dry-run -- /absolute/path/to/reviewed-snapshot.json');
 process.exitCode = 2;
} else {
 try {
  const file = resolve(path);
  if ((await stat(file)).size > 32 * 1024 * 1024) throw Error('Snapshot exceeds local review limit');
  const bytes = await readFile(file);
  const result = reconcileLegacyFunds(JSON.parse(bytes.toString('utf8')));
  console.log(JSON.stringify({mode:'offline-dry-run',snapshotSha256:createHash('sha256').update(bytes).digest('hex'),evidenceReferencesAreUnverifiedClaims:true,...result},null,2));
  if (result.status === 'blocked') process.exitCode = 2;
 } catch {
  console.error('Snapshot could not be read or validated. No data was changed.');
  process.exitCode = 2;
 }
}
