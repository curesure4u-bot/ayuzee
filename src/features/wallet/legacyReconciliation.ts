import { z } from 'zod';

const amountText = z.string().min(1).max(32);
const sourceUnit = z.enum(['INR_MAJOR', 'INR_PAISE', 'COIN', 'UNKNOWN']);
const snapshotSchema = z.object({
 snapshotId: z.string().uuid(),
 capturedAt: z.string().datetime(),
 // References identify reviewed evidence, never credentials or the evidence itself.
 writerFenceEvidence: z.string().trim().min(1).max(200).nullable(),
 ownershipEvidence: z.string().trim().min(1).max(200).nullable(),
 sources: z.array(z.object({
  name: z.string().regex(/^[a-z][a-z0-9_]{0,62}$/),
  unit: sourceUnit,
  expectedAvailable: amountText,
  expectedHeld: amountText,
  accounts: z.array(z.object({
   sourceAccountId: z.string().min(1).max(120),
   ownerId: z.string().uuid(),
   available: amountText,
   held: amountText,
  }).strict()).max(100000),
 }).strict()).min(1).max(100),
}).strict();
export type LegacySnapshot = z.infer<typeof snapshotSchema>;
export type ReconciliationIssue = { code: string; source?: string; account?: string };
type Unit = 'INR_PAISE' | 'COIN';
export type OpeningProposal = { source: string; sourceAccountId: string; ownerId: string; unit: Unit; amount: string };

/** Exact, nonnegative amounts only. Unknown units and rounding require an owner decision. */
function minorAmount(value: string, unit: LegacySnapshot['sources'][number]['unit']): bigint {
 if (unit === 'UNKNOWN') throw Error('UNKNOWN_UNIT');
 if (unit === 'INR_MAJOR') {
  if (!/^(0|[1-9]\d{0,15})(\.\d{1,2})?$/.test(value)) throw Error('INVALID_AMOUNT');
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
 }
 if (!/^(0|[1-9]\d{0,17})$/.test(value)) throw Error('INVALID_AMOUNT');
 return BigInt(value);
}

/** No database, provider, import command or write transport is accepted by this planner. */
export function reconcileLegacyFunds(input: unknown) {
 const parsed = snapshotSchema.safeParse(input);
 if (!parsed.success) return { status: 'blocked' as const, issues: [{ code: 'INVALID_SNAPSHOT' }] as ReconciliationIssue[], proposals: [] as OpeningProposal[], totals: [] as Array<{source:string;unit:Unit;available:string;held:string}>, executable: false as const };
 const snapshot = parsed.data;
 const issues: ReconciliationIssue[] = [];
 const proposals: OpeningProposal[] = [];
 const totals: Array<{source:string;unit:Unit;available:string;held:string}> = [];
 if (!snapshot.writerFenceEvidence) issues.push({ code: 'WRITER_FENCE_UNVERIFIED' });
 if (!snapshot.ownershipEvidence) issues.push({ code: 'OWNERSHIP_UNVERIFIED' });
 const names = new Set<string>();
 const customerUnits = new Set<string>();
 for (const source of snapshot.sources) {
  if (names.has(source.name)) issues.push({ code: 'DUPLICATE_SOURCE', source: source.name });
  names.add(source.name);
  if (source.unit === 'UNKNOWN') { issues.push({ code: 'UNKNOWN_UNIT', source: source.name }); continue; }
  const unit: Unit = source.unit === 'COIN' ? 'COIN' : 'INR_PAISE';
  const accounts = new Set<string>();
  let available = 0n, held = 0n;
  for (const account of source.accounts) {
   const location = { source: source.name, account: account.sourceAccountId };
   if (accounts.has(account.sourceAccountId)) issues.push({ code: 'DUPLICATE_ACCOUNT', ...location });
   accounts.add(account.sourceAccountId);
   const customerUnit = account.ownerId.toLowerCase() + ':' + unit;
   // Multiple old accounts may overlap: do not assume their balances can be added.
   if (customerUnits.has(customerUnit)) issues.push({ code: 'OVERLAPPING_OWNER_BALANCE', ...location });
   customerUnits.add(customerUnit);
   try {
    const funds = minorAmount(account.available, source.unit), reserved = minorAmount(account.held, source.unit);
    available += funds; held += reserved;
    if (reserved !== 0n) issues.push({ code: 'OUTSTANDING_HOLD_REQUIRES_DISPOSITION', ...location });
    // Bound to the installed ledger's per-event limit; never split a large balance automatically.
    if (funds > 1000000000n) issues.push({ code: 'OPENING_EVENT_LIMIT_EXCEEDED', ...location });
    if (funds > 0n) proposals.push({ source: source.name, sourceAccountId: account.sourceAccountId, ownerId: account.ownerId, unit, amount: funds.toString() });
   } catch { issues.push({ code: 'INVALID_AMOUNT', ...location }); }
  }
  try {
   if (available !== minorAmount(source.expectedAvailable, source.unit) || held !== minorAmount(source.expectedHeld, source.unit)) issues.push({ code: 'CONTROL_TOTAL_MISMATCH', source: source.name });
  } catch { issues.push({ code: 'INVALID_CONTROL_TOTAL', source: source.name }); }
  totals.push({ source: source.name, unit, available: available.toString(), held: held.toString() });
 }
 return {
  snapshotId: snapshot.snapshotId,
  status: issues.length ? 'blocked' as const : 'review-required' as const,
  issues,
  // All-or-nothing proposal: a clean subset must never hide unresolved liabilities elsewhere.
  proposals: issues.length ? [] : proposals.sort((a,b)=>a.source.localeCompare(b.source)||a.sourceAccountId.localeCompare(b.sourceAccountId)),
  totals,
  executable: false as const,
  requiredNextSteps: ['Finance owner verifies source evidence, balance semantics, liabilities and control totals', 'Implement and rehearse a separately reviewed opening-journal importer and compensating rollback', 'Recheck the frozen snapshot and writer fences at any future authorized import'],
 };
}
