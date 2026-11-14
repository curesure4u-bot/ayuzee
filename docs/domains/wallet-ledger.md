# Phase 4.1 — wallet ledger foundation, 5 November 2026

First local increment only. **Phase 4 is in progress, not complete.**
The original six workstreams remain wallet accounting, rewards/redemptions,
payouts, memberships/digital access, quiz scoring and courses/content. Wallet UI
integration, old writers and trusted real event adapters remain unfinished; P4.1's
local checklist is intentionally still open.

## Implemented boundary

`supabase/review-candidates/phase4-wallet-ledger.sql` adds an unexposed private
`ayuzee_finance` schema. It is a local candidate, not a hosted migration. Event
registration/posting starts disabled and accepts only fictional `fixture_` event
sources. There is no payout, payment, conversion, top-up, reward approval or
provider transport. Old unverified balances are not copied or treated as opening
balances. No real financial event was generated.

Customer accounts are separate for INR integer paise and coins. There is no
writable balance field: balances are derived from committed, append-only journal
entries. Each event produces exactly one customer entry and one opposite clearing
entry in the same unit. Deferred constraints enforce a balanced two-entry journal;
failed entry/audit persistence rolls back the entire posting. Negative customer
balances and the declared upper limit are denied under sorted account row locks.
The clearing entry is accounting evidence, not proof of real funds in a bank.

Only a service-role worker can register/post a candidate event. The database binds
integration/reference, account, unit, signed amount and purpose. Identical event
and posting retries return the original event/journal; changed retries fail.
Browser users, including administrators, have no registration/posting permission,
no direct private-table privileges and no arbitrary balance override. Real event
eligibility must be supplied by separately verified source adapters before any
non-fixture implementation can be considered.

`wallet_ledger_status` validates a confirmed live Auth session and a currently
assigned workspace, then derives only that actor's own account. Admins have no
implicit read-all path. It returns at most 20 public history entries, without
owner/account IDs, private source references or the clearing balance. An absent
new ledger account returns uninitialized/null, not a fabricated zero or a claim
that legacy funds do not exist. Signed-out/removed/unconfirmed/deleted actors fail
closed. Financial history survives Auth deletion while account ownership becomes
NULL; pending new posts for a missing owner require review.

`src/features/wallet/model.ts` and `gateway.ts` provide a strict, read-only browser
contract. Large integer values remain decimal strings so precision is preserved.
Coin/money substitution, private response fields and unsupported pages are denied.
There is deliberately no public credit/debit method. These modules have not yet
replaced patient/doctor wallet pages or enabled any functional route.

## Verification

- **20 isolated tests**: 15 PostgreSQL/authority/transaction scenarios and five
  browser-contract scenarios. They cover disabled mutations, balanced entries,
  exact retries, changed owner/unit/amount rejection, unit separation,
  insufficient funds, denied browser/admin/worker table access, own-only status,
  revoked identity, deferred invariant failure, rollback, bounded history and
  Auth deletion/retention. Strict wallet types and lint pass.
- **Six native local Auth/PostgREST/Postgres scenarios** pass. Ten simultaneous
  duplicate registrations/posts produce one balanced credit. Five concurrent
  300-paise debits against 1000 paise permit exactly three, leaving 100 paise.
  Coins cannot cover money debits; foreign accounts/forged grants/workers deny
  access; a signed-out token cannot read the ledger. See
  [native evidence](../release/wallet-local-result.json).
- The native run exposed a deferred-trigger context issue: the checker runs
  after the API's security-definer context ends. The narrow private invariant
  checker now executes with fixed-path owner reads, without granting callers
  table access or public execute permission. This was applied as a body/hash-
  verified forward adjustment to an empty local fixture, not a reset or replay.
- The existing seven-container local stack was restarted. No cloud resource,
  upgrade, provider request, real money movement or hosted database change was
  used. Test identities/entries were cleaned and finance policy disabled.

The candidate has a `local_verification.wallet_install` fingerprint. Do not edit
installed SQL/replay it or reset staging; future changes need verified forward
updates. This candidate depends on the existing account/session foundation, not
on commerce settlement. Isolated tests reuse the shared synthetic foundation
fixture for convenience; this does not establish complete live-schema replay.

## Remaining work

Connect shared-session read-only wallet screens and all-role route tests; reconcile
legacy wallet/transaction tables, policies, SECURITY DEFINER RPCs, signup and
settlement triggers and alternate writers before replacing or fencing them.
Balances/units, migration of prior funds, reconciliation, retention and operational
ownership need reviewed business rules. S03/S04 and hosted wallet security remain
open. Later Phase 4 work must derive rewards, redemptions, payouts and entitlements
from verified server events rather than adding browser-controlled balances.

## 5 November local UI and legacy-entrypoint closeout

The new shared-session wallet panel now replaces the three account/legacy wallet entry routes. It supports all 17 account roles, explicit multi-role context, exact decimal-string paise/coin formatting, bounded history, cancellation and stale/failed refresh denial. Missing ledger initialization remains null/unavailable, not a fabricated zero or assertion about old funds. There is no browser credit, withdrawal or redemption method.

The wallet suite has 65 UI/contract/ledger checks plus six legacy-containment checks. Eight native local scenarios now include the actual browser gateway/native RPC bridge and legacy-write denial. Synthetic ledger records/accounts were cleaned and the finance policy disabled afterward. Mobile review at 390px found zero automated accessibility violations/incomplete checks and no overflow, including a large exact balance and separate coins.

`phase4-legacy-writer-fence.sql` preserves existing balances and stops older browser/service/definer writes to the inspected legacy financial/reward tables. It is pinned by `local_verification.legacy_finance_fence_install`; do not edit/replay the installed candidate. Five historical browser callers now fail before issuing legacy financial requests, use the shared session, and retain their originals with hashes. Three historical financial Edge entrypoints return FEATURE_PREVIEW before reading input/credentials: credit-referral, process-payout and settle-therapy-session. Their original implementations and the five callers are preserved in `docs/release/legacy-finance-containment.json`.

This closes the local wallet/read/containment increment; it does **not** migrate old funds, establish approved reward rates, implement payout/redemption workflows or prove hosted containment. Those remain separate R3 tasks and hosted gates. There has been no live financial change, provider request or real money movement.

## Payout source increment — 7 November 2026

`phase4-payouts.sql` is installed only in the existing local stack, pinned by `local_verification.payout_install`. Do not edit/replay the installed source. It starts disabled. Verified destinations contain opaque fictional provider references and masked labels; no bank credentials are exposed to the browser. Eligible professionals reserve exact INR paise once. Only a distinct accounts_admin with an explicit current finance scope and actual MFA can approve. An administrator title alone does not authorize payout access.

The processor persists a lease and submission authorization before its fictional provider call. Once submission may have happened, recovery looks up the original reference and cannot create another transfer. Exact amount/currency/fee/beneficiary/reference bindings are checked. Unknown, partial or mismatched evidence retains the hold under review. Definitive failure/rejection or owner cancellation before submission posts a single compensating return, preserving both journals. Revoked approval/beneficiary prevents a new submission; already attempted transfers can still be reconciled read-only to a genuine outcome. Bounded attempts and explicitly authorized recovery prevent infinite retry loops.

Own-history/request and scoped reviewer interfaces use the shared account context, strict DTOs, bounded pages, stale-data hiding and truthful statuses. Pending payout inputs/request keys are persisted in account/workspace-scoped session storage before mutation; unavailable persistence blocks the request. An uncertain response retries the original payload. Patients may read their own historical payouts/cancel an unsent request without being offered professional payout creation. No UI verifies bank ownership itself.

Nine isolated SQL, six processor and seven payout UI/contract tests pass, plus eight native Auth/PostgREST/PostgreSQL/TOTP scenarios. Evidence: `docs/release/payouts-local-result.json`. Ten request retries reserve once; ten workers submit once; lost provider responses reconcile without another create; failed/mismatched/revoked cases behave as specified. All provider calls are in-memory fictional operations, with zero external provider requests. Synthetic users/financial rows are cleaned and policies disabled. The last combined source run passed 702 tests in 57 files; later course work requires a new combined gate. Final browser review remains blocked by an unresolved browser approval service usage limit. Hosted/provider adoption, fees/rules, legacy-balance reconciliation, real payout acceptance and operational ownership remain open.


## Legacy funds offline review — 8 November 2026

`npm run reconcile:legacy:dry-run -- /absolute/path/to/reviewed-snapshot.json` reads one local JSON snapshot and emits a SHA-256-bound review report. It accepts only explicit INR major-unit, INR-paise or integer COIN declarations; exact BigInt arithmetic avoids rounding. Unknown units, malformed/negative values, unresolved holds, overlapping customer balances, duplicate sources/accounts, unverified fence/ownership references, oversized opening events or control-total mismatches block the whole proposal. It never converts coins to money or splits large credits automatically.

Sixteen unit scenarios and two synthetic CLI runs pass. The command takes no database or provider transport and performs no writes. Even a clean report says `review-required`, `executable:false`, and marks evidence references as unverified claims. This is not an importer, proof of real balances, approved financial policy or permission to move funds. Evidence: `docs/release/legacy-reconciliation-local-result.json`. R3.4 remains open for approved source reconciliation, opening-journal import and compensating rollback rehearsal. Current ledger registration remains fixture-only.

The previous browser usage-limit block is resolved; course and community browser work now has current evidence. Payout request/reviewer browser closeout remains a separate expanded checklist item. Hosted/provider and operational acceptance remain unchanged.


Payout browser closeout is now complete for the local component criterion: a fictional27.50 INR request displayed pending approval, multiple finance scopes required an explicit choice, missing reasons blocked decisions and a reasoned fictional approval displayed approved without claiming paid. Request/result and scoped decision screens had zero axe violations/incomplete findings and no overflow at390×844. `docs/release/payouts-ui-local-result.json` records this. No native policies, providers or balances were changed by browser review.
