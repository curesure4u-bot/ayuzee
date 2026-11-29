# Ayuzee phase progress

Updated 2026-11-29 · branch `Sai-Branch`.

## Latest verified checkpoint

The expanded local plan has **15 of 29 work packages verified**. R1 is **4/10**, R2 is **3/9** and R3 is **8/10**. The original local checklist is **44/44**.

The combined database baseline replayed twice with matching schema, constraints, indexes, policies and functions. The rollback rehearsal preserved synthetic records when an incompatible relation blocked the forward change. Native Auth tests covered all 17 account roles and 12 hospital roles. Community replies, moderation reports and notifications now support pages beyond the first 50 records.

Workspace navigation now checks the signed-in account’s current effective roles. Older backend guards still need to apply the same expiry and suspension rules. Lint fell from 1,304 to **1,084 errors** after removing 220 annotations where TypeScript could infer a concrete type. The detailed checklist below lists the remaining work.

Hosted acceptance is **9/36**, including seven checks passed in Ayuzee Staging. Core HMS and ecommerce are in the staging plan. Reception booking passes isolated database checks and the staging UI works with sample data. The production build target is 15 December 2026. The remaining local and hosted gates are open.

[Local verification results](../../docs/release/local-checks-2026-11-12.json) · [Native community tests](../../docs/release/community-native-result.json) · [Combined baseline replay](../../scripts/r1-r3-baseline.test.mjs) · [Netlify and Supabase hosting verification](../../docs/release/hosting-checkpoint-2026-11-13.md) · [Hosted staging verification](../../docs/release/hosted-staging-2026-11-14.md) · [Staging implementation plan](../../docs/release/sai-branch-staging-plan.md) · [Isolated HMS appointment checks](../../scripts/hms-appointments.test.mjs)

## Original implementation checklist

Counts are equally counted checklist criteria, not effort estimates or a claim of production readiness. Local source/fixture verification and hosted acceptance are counted separately. A phase closes only when every criterion and its exit condition is verified.

**A phase remains open until its exit checks pass.** The original production access and onboarding repairs are verified. The Netlify site is a CLI deploy without a linked Git repository or source commit. The isolated Free Supabase project Ayuzee Staging now has the account, community, catalog and checkout candidates. Staging account isolation, sessions, community isolation, interactions, moderation, in-app notifications and unpaid orders passed hosted checks. Provider acceptance and the hosted browser release remain open.

| Phase | Local checklist complete | Hosted checklist complete | Exit accepted |
| --- | --- | --- | --- |
| 0 — Safe release process | 9/9 | 0/5 | No |
| 1 — Login, accounts and permissions | 13/13 | 4/9 | No |
| 2 — Core community portal | 8/8 | 4/8 | No |
| 3 — Ecommerce | 8/8 | 1/8 | No |
| 4 — Wallets, rewards, memberships and learning | 6/6 | 0/6 | No |

Local counts describe the explicit list below; they are not percentages of the whole codebase or forecasts of engineering time.

Production roadmap: [five release phases R1–R5](../../PRODUCTION_PLAN.md), mapped to the original Phase 0–8 execution sequence. R1–R3 local completion is in progress; account/permission, professional profile and wallet increments now have local evidence. Hosted checks are unchanged.

Earlier checkpoints: [CI repair and explicit feature previews](ci-repair-2026-11-05.md), including the [keep/remove decision list](../review/FEATURES_FOR_DECISION.md). Phase 0 local criteria are 9/9; hosted exit remains open. [Phase 4.1 local wallet/read/containment closeout](../domains/wallet-ledger.md), following the pushed [Phase 3 local closeout, 8/8](../domains/commerce-closeout.md), including [delivery](../domains/commerce-fulfilment.md) and [payment verification/recovery](../domains/commerce-payments.md), extending [checkout](../domains/commerce-checkout.md) and the [catalog](../domains/commerce-catalog.md), following the [community portal](../domains/community-portal.md) and [scoped live access repair](scoped-access-2026-11-04.md). Phase 3 source work was explicitly authorized while earlier hosted acceptance remains open. Source: [machine-readable ledger](phase-progress.json). The production roadmap groups the original Phase 0–8 sequence; original task IDs and evidence remain preserved. Local staging replaces hosted staging at Sai’s explicit request; this is a changed constraint, not evidence of hosted validation.

## Phase 0 — Safe release process

### P0.1 — Environment

- [x] **local** · Declared source/deployment configuration inventoried; environment validation rejects unsafe browser keys. [Evidence](../../scripts/netlify-build.test.mjs)
- [ ] **hosted** · Netlify project access, the current production deploy and the live Supabase project are verified. Netlify is unlinked from Git and auto publishing is on. The production deploy has no commit reference, and Lovable publishing remains unverified. [Evidence](../../docs/release/hosting-checkpoint-2026-11-13.md)

### P0.2 — Isolated staging

- [x] **local** · Separate local account, directory and role-workspace fixtures use synthetic identities/data. [Evidence](../../tests/browser/access/main.tsx)
- [x] **local** · Free isolated loopback-only Supabase stack is running; synthetic scoped-access schema and 70 integration checks (69 HTTP plus relational cleanup) pass. This is targeted staging, not a complete 429-table replay. [Evidence](../../docs/release/scoped-access-local-result.json)

### P0.3 — Truthful checks

- [x] **local** · Application/config checks are explicit; scoped checks do not replace the full application job. [Evidence](../../.github/workflows/phase0-checks.yml)
- [x] **local** · Full active application typecheck passes. Unreleased implementations are retained as user-approved explicit previews with integrity checks; live schema provenance is unchanged. [Evidence](../../docs/release/ci-repair-2026-11-05.json)

### P0.4 — Database source of truth

- [x] **local** · Migration/manual-SQL conflicts are recorded and a catalog inspection query is prepared. [Evidence](../../supabase/inspection/phase0-2-catalog.sql)
- [ ] **hosted** · Compare effective schema and migration history; prove reproducible isolated replay.

### P0.5 — Preview containment

- [x] **local** · Functional routes stay behind the preview boundary; designated privileged handlers deny execution in source tests. [Evidence](../../scripts/phase0-functions.test.mjs)
- [ ] **hosted** · Verify actual hosted APIs/functions/policies cannot mutate unready financial or clinical state.

### P0.6 — Deployment checks and monitoring

- [x] **local** · Source build gate stops at failed checks; role policy checks and ledger consistency are included. [Evidence](../../scripts/netlify-build.mjs)
- [x] **local** · Reviewed toolchain and validation upgrades, scoped transitive overrides and a clean lockfile install pass. Existing npm audit --audit-level=high reports zero total vulnerabilities. [Evidence](../../docs/release/ci-repair-2026-11-05.json)
- [ ] **hosted** · The signed-in Netlify dashboard confirms an unlinked, CLI-deployed project with auto publishing on. Verify Lovable publishing controls and actual CI gating on a commit-traceable staging deploy.
- [ ] **hosted** · Verify actual error delivery, privacy configuration and operational ownership.

## Phase 1 — Login, accounts and permissions

### P1.1 — Secure account permissions

- [x] **local** · Original account/role candidates have isolated PostgreSQL tests. The role boundary is now included in the applied scoped repair; onboarding/public-profile candidates remain separate. [Evidence](../../scripts/account-permissions.test.mjs)
- [x] **hosted** · Hosted staging denied anonymous account and professional RPC access, cross-account profile reads, patient review access and unrelated writes to a synthetic doctor record. [Evidence](../../docs/release/hosted-staging-2026-11-14.md)
- [x] **hosted** · Applied scoped repair to 21 views, 17 supporting-table policy fences, six authority guards and role writes; live advisor ERRORs 23→0 and read-only acceptance passed. Other APIs/storage remain open. [Evidence](../../docs/release/scoped-access-2026-11-04.md)
- [x] **hosted** · Applied additive onboarding RPC/table and patient-only Auth bootstrap; read-only live ACL/unknown-identity assertions pass. Existing 36 role rows and 15 profiles remain; no existing account auto-completed. [Evidence](../../docs/release/onboarding-integration-2026-11-04.md)

### P1.2 — Signup and verification

- [x] **local** · Signup, email return and resumable onboarding are tested locally; requested role never grants access. [Evidence](../../src/features/accounts/AccountUI.test.tsx)
- [ ] **hosted** · The 4 November dashboard review found custom SMTP and email confirmation disabled. Verify current Auth settings before acceptance. Site URL/redirect origin match ayuzee.com. Existing company SMTP sender plus coordinated real confirmation/recovery delivery are required; local Mailpit passes do not close this check. [Evidence](../../docs/release/auth-dashboard-2026-11-04.json)
- [x] **local** · Seven real local Auth/Mailpit/PKCE/API scenarios pass: signup confirmation, persisted onboarding, own data/role denial, refresh/logout, password recovery and used-link rejection. Hosted SMTP/delivery remains unverified. [Evidence](../../docs/release/onboarding-local-result.json)

### P1.3 — Login and sessions

- [x] **local** · Single account observer rejects stale identity/role results and clears private query state. [Evidence](../../src/features/accounts/sessionStore.test.ts)
- [x] **hosted** · Hosted staging verified password sign-in, refresh, logout, old-token denial and the removal of a role within the same active session. [Evidence](../../docs/release/hosted-staging-2026-11-14.md)

### P1.4 — Password recovery

- [x] **local** · Expired/invalid links, recovery transport, identity changes and sign-out failure paths have local tests. [Evidence](../../src/features/accounts/actions.test.ts)
- [ ] **hosted** · Prove real delivered recovery email through reset and successful re-entry.

### P1.5 — All-role RBAC and workspaces

- [x] **local** · All 17 source account/admin roles have explicit portal/read mappings; unknown roles fail closed. [Evidence](../../src/features/access/policy.test.ts)
- [x] **local** · Role-specific navigation/cards, account destinations and explicit multi-role switching are implemented and tested. [Evidence](../../src/features/access/Workspace.test.tsx)
- [x] **local** · New workspace direct routes reject cross-role/unknown access before protected children mount and clear scoped queries on context changes. [Evidence](../../src/features/access/Workspace.test.tsx)
- [x] **local** · All 12 hospital roles now use current authoritative membership/module/credential/expiry contracts, with case assignment and explicit branch selection; no global administrator bypass. [Evidence](../../src/features/access/policy.test.ts)
- [x] **local** · Global guard inventories all 1,168 registered route patterns and denies unknown/cross-role entry before private children mount. Shared search/navigation/notifications follow explicit workspace policy; unready R4 screens remain contained. [Evidence](../../src/features/access/routePolicy.test.ts)
- [x] **local** · Authoritative scoped memberships, case/module/credential/MFA checks and transactional assertions cover write/approve/export/sign/dispense/settle contracts. Real local Auth/Storage/PostgREST tests pass; owning later clinical commands remain separate. [Evidence](../../docs/domains/professional-access.md)
- [ ] **hosted** · Reconcile deployed roles, custom templates, assignments, professional approval/suspension and membership scope. MCP project/schema access is now verified; the policy/membership audit remains to be completed. [Evidence](../../docs/release/supabase-access-2026-11-04.json)
- [ ] **hosted** · Prove backend/database/storage isolation and freshness/revocation independently of UI for every released role/scope/operation.
- [x] **local** · Shared app navigation and opt-in app footer use the role/workspace policy across all 17 roles. Multiple grants require workspace selection; account/error/loading states hide private tools; public previews still make no account calls. [Evidence](../../src/features/access/PortalNav.test.tsx)

### P1.6 — Abuse controls and accessibility

- [x] **local** · Account/portal render tests cover readable states, focus and keyboard controls; desktop/mobile workspace browser review recorded in local handover. [Evidence](../../docs/domains/access-foundation-2026-11-03.md)
- [ ] **hosted** · Read-only dashboard: new signups allowed, anonymous sign-ins off, email confirmation off. Verify enforced throttling and complete production Auth journeys after SMTP is arranged. [Evidence](../../docs/release/auth-dashboard-2026-11-04.json)

## Phase 2 — Core community portal

### P2.1 — Profiles and professional verification

- [x] **local** · Own profile editing, six-category applications, private upload/download, delegated MFA reviewer UI, pending activation and public-field projection are implemented. Isolated, native local and mobile UI checks pass. [Evidence](../../docs/domains/professional-access.md)
- [ ] **hosted** · Verify professional approval/suspension, public opt-in and private-field isolation end to end.

### P2.2 — Doctor discovery

- [x] **local** · Bounded URL-driven directory search/filter/sort/pagination, runtime projection validation and accessible state tests are implemented; candidate view is absent live and the route remains a preview. [Evidence](../../src/features/professionals/directory.test.ts)
- [ ] **hosted** · Create and verify the approved-only, opt-in public directory contract and real search/pagination/empty/error journeys.

### P2.3 — Posts and audience controls

- [x] **local** · Modular post composer and owned edit/delete flows, workspace-specific audiences, bounded URL search/type/sort/pagination, validation and failed-draft retention are locally tested. The shared candidate API is PostgreSQL-tested; hosted migration and route release remain pending. [Evidence](../../src/features/community/community.test.tsx)
- [x] **hosted** · Hosted staging verified audience and post ownership boundaries against direct Auth and PostgREST requests. [Evidence](../../docs/release/hosted-staging-2026-11-14.md)

### P2.4 — Comments and likes

- [x] **local** · Comment creation/own deletion and idempotent likes refresh persisted state; UI failure handling and PostgreSQL ownership, parent-audience fences, counters and transaction rollback pass locally. [Evidence](../../scripts/community-permissions.test.mjs)
- [x] **hosted** · Hosted staging verified duplicate likes and replies persist once, changed reply retries fail, and unauthorized comment/like mutations are denied. [Evidence](../../docs/release/hosted-staging-2026-11-14.md)

### P2.5 — Polls and moderation

- [x] **local** · Poll votes persist one choice per account with expiry/choice validation. Reports deduplicate and authorized hide/dismiss decisions require a reason and persist an immutable moderation record in the local PostgreSQL candidate. [Evidence](../../scripts/community-permissions.test.mjs)
- [x] **hosted** · Hosted staging verified one poll choice per account, report ownership and deduplication, actual TOTP, scoped moderation and one persisted audit record. [Evidence](../../docs/release/hosted-staging-2026-11-14.md)

### P2.6 — Notifications

- [x] **local** · Removed fabricated global alerts. Community notifications use recipient-scoped records, durable read/dismiss actions and UUID-derived internal links; local tests prove immutable payloads, trusted delivery ACLs and transaction rollback. No hosted delivery is claimed. [Evidence](../../src/features/community/notifications.test.tsx)
- [x] **hosted** · Hosted staging verified persisted in-app delivery, recipient-only read and dismiss, and browser denial of privileged delivery routes. [Evidence](../../docs/release/hosted-staging-2026-11-14.md)

### P2.7 — Mobile, accessibility and search visibility

- [x] **local** · 390px production-bundle feed/editor, role navigation, failure/retry and Escape/focus reviewed; four local FCP/LCP samples 80–184ms. Zero axe violations; instrumentation-only incomplete contrast manually verified at 21:1. Metadata/crawler source tests pass. Workstation evidence does not imply device/network/hosted acceptance. [Evidence](../../docs/release/community-ui-local-result.json)
- [ ] **hosted** · Verify the actual released community pages and metadata after an explicitly authorized deployment.

### P2.8 — Community capacity checkpoint

- [x] **local** · 10,000 synthetic accounts/100,000 posts; one hour at 1,000 scheduled virtual users and 50 SQL actions/sec: 180,001 requests, zero failures, read p95 6ms/write p95 4ms. Corrected pacing ramps repeated and verified. SQL-only evidence does not establish native HTTP/Auth or production concurrency. [Evidence](../../docs/release/community-local-capacity.json)
- [ ] **hosted** · Agree and verify the deployed capacity claim within existing free limits and explicit load-test authorization.

## Phase 3 — Ecommerce

### P3.1 — Catalog and product management

- [x] **local** · Approved-only public projection, URL search/category/system/stock filters, sort/pagination and detail states; canonical manufacturer submissions and reviewer approval/rejection/withdrawal, owned editing and feedback are locally tested. [Evidence](../../docs/domains/commerce-catalog.md)
- [ ] **hosted** · Reconcile all deployed grants and alternate RPC consumers, run native local REST/Auth tests, then separately deploy and verify catalog ownership/publication with real roles.

### P3.2 — Cart and authoritative pricing

- [x] **local** · Server-only integer-paise pricing, strict ID/quantity cart, configurable tax-inclusive delivery/coupon rules and expiring quotes; responsive UI validates totals, invalidates changed input and fails closed when rules/storage are missing. Local PostgreSQL/native/browser verification passes; production business rules remain unapproved. [Evidence](../../docs/domains/commerce-checkout.md)
- [ ] **hosted** · Verify real pricing rules and tampered browser requests against the released API; no paid resources or real charge is authorized.

### P3.3 — Order creation and stock reservation

- [x] **local** · Owned pending unpaid orders, persisted request-key recovery/history, exact retries, atomic stock/coupon holds, logical expiry, trusted cleanup and unpaid release pass local tests. Real concurrent REST requests for the last item yield exactly one reservation; coupon expiry and role revocation during lock waits are denied. [Evidence](../../docs/release/checkout-local-result.json)
- [x] **hosted** · Hosted staging verified competing requests for the last item create one unpaid order, exact retries recover it, foreign access is denied and owner release works. [Evidence](../../docs/release/hosted-staging-2026-11-14.md)

### P3.4 — Payment verification

- [x] **local** · Test-only payment attempt binds real customer/order, stored provider order ID, receipt, INR amount and verified capture; exact retries, cross-purchase replay denial and atomic stock commit pass isolated and native local tests. No live provider call or hosted release is claimed. [Evidence](../../docs/domains/commerce-payments.md)
- [ ] **hosted** · Verify the existing provider test-mode integration and trusted boundary without making real charges.

### P3.5 — Payment recovery and reconciliation

- [x] **local** · Signed raw-body event inbox, duplicate/body-conflict handling, leased retries/dead letters, closed-browser reconciliation and lost-create recovery without duplicate POST are locally verified. Minimal payment identity survives Auth deletion; late/additional captures enter review without false fulfilment. Owned read-only status UI passes local checks. [Evidence](../../docs/release/payments-local-result.json)
- [ ] **hosted** · Verify delayed/repeated provider test events, failed payments and reconciliation; do not invoke paid provider operations.

### P3.6 — Fulfilment and delivery

- [x] **local** · Private persisted packing/booking/tracking, explicit order operations roles, one claim, uncertain-create recovery, event deduplication and owned delivery UI pass 74 source cases and 10 native local scenarios. Legacy courier source entrypoints fail closed; no live provider call or deployment. [Evidence](../../docs/domains/commerce-fulfilment.md)
- [ ] **hosted** · Verify authorized courier test-mode outcomes, failure and retry, within existing no-cost access.

### P3.7 — Cancellation and refunds

- [x] **local** · Owned pre-booking cancellation, stock restoration once, bound integer-paise partial/full refunds, durable retry keys and original-reference recovery pass 81 source cases and nine native Auth/REST scenarios, including actual concurrent balance/permission races. No real refund or provider request. [Evidence](../../docs/domains/commerce-closeout.md)
- [ ] **hosted** · Verify provider test-mode refund reconciliation; no real refund or financial transaction is authorized.

### P3.8 — Commerce capacity checkpoint

- [x] **local** · Bounded native local workload passes five scenarios: 550 catalog products, 240 anonymous filtered requests at concurrency 8, 24 independent reservations, 20 final-item contenders, 16 same-key retries and 40 ownership denials. Measured latency is workstation-only, not a production SLA. [Evidence](../../docs/release/commerce-capacity-result.json)
- [ ] **hosted** · Agree and verify the deployed capacity claim within existing free limits and explicit load-test authorization.

## Phase 4 — Wallets, rewards, memberships and learning

### P4.1 — Wallet ledger and balances

- [x] **local** · All-role own-wallet UI, exact units/paise, stale/failed request denial, native gateway bridge and legacy financial writer/handler containment pass local checks. Prior balances are preserved and not imported; finance policy disabled after cleanup. [Evidence](../../docs/domains/wallet-ledger.md)
- [ ] **hosted** · Reconcile the effective live schema and verified provider/entitlement boundaries, then obtain separately authorized hosted acceptance without paid resources or real financial operations.

### P4.2 — Rewards and redemptions

- [x] **local** · Server-priced COIN redemption, current eligibility, atomic stock/journal/access changes, exact retries, active-access duplication denial and compensating reversals pass isolated/UI tests and six native local scenarios. All policies disabled after synthetic cleanup; final browser acceptance remains separate. [Evidence](../../docs/domains/learning.md)
- [ ] **hosted** · Reconcile the effective live schema and verified provider/entitlement boundaries, then obtain separately authorized hosted acceptance without paid resources or real financial operations.

### P4.3 — Payout processing and recovery

- [x] **local** · Exact-money reservation, masked verified destinations, scoped independent MFA review, durable leases, provider-bound outcomes, cancellation, compensating returns and uncertain-response reconciliation pass 22 isolated/UI/processor checks and eight native local scenarios. Fictional provider only; final browser acceptance remains separate. [Evidence](../../docs/domains/wallet-ledger.md)
- [ ] **hosted** · Reconcile the effective live schema and verified provider/entitlement boundaries, then obtain separately authorized hosted acceptance without paid resources or real financial operations.

### P4.4 — Memberships and digital purchases

- [x] **local** · Verified-capture jobs activate fixed-expiry access once; digital-only delivery is recorded without a shipment. Owner-only library/private byte proxy, genuine pending refunds, expiry and revoked sessions pass 16 isolated/UI/processor checks and six native local scenarios. Hosted adoption and final browser acceptance remain separate. [Evidence](../../docs/domains/learning.md)
- [ ] **hosted** · Reconcile the effective live schema and verified provider/entitlement boundaries, then obtain separately authorized hosted acceptance without paid resources or real financial operations.

### P4.5 — Quiz scoring and progression

- [x] **local** · Server-owned daily selection, private answer keys, exact-retry scoring/reward journals, role-switch farming denial and streak rules pass 19 isolated/UI tests and five native Auth/PostgREST scenarios, including ten simultaneous starts/submissions. Mobile result accessibility passes; hosted release remains disabled. [Evidence](../../docs/domains/learning.md)
- [ ] **hosted** · Reconcile the effective live schema and verified provider/entitlement boundaries, then obtain separately authorized hosted acceptance without paid resources or real financial operations.

### P4.6 — Course and content workflows

- [x] **local** · Versioned course authoring, explicit independent MFA review, pinned free/paid enrolment, safe Markdown, saved acknowledgements, server assessment and bounded attempts, exact retry recovery and learning completion records pass 19 isolated/UI checks and six native scenarios, including purchase/capture/refund access. Final browser/hosted acceptance is separate. [Evidence](../../docs/domains/learning.md)
- [ ] **hosted** · Reconcile the effective live schema and verified provider/entitlement boundaries, then obtain separately authorized hosted acceptance without paid resources or real financial operations.

## Expanded production-plan local gates

A work package is verified only when localRemaining is empty and cited evidence exists. Counts are not effort estimates or production readiness. Original P0–P4 source criteria are narrower and counted separately.

Source: [local readiness ledger](local-readiness.json). Original criteria above are narrower; completing them does not close these expanded work packages. Hosted/provider/business acceptance remains separate.

| Release phase | Local work packages verified |
| --- | ---: |
| R1 | 4/10 |
| R2 | 3/9 |
| R3 | 8/10 |

### R1.1 — Environment and deployment authority

Local status: **verified**.


Evidence: [scripts/netlify-build.test.mjs](../../scripts/netlify-build.test.mjs).

External acceptance, excluded from local counts: Hosting account, deployed branch and publishing controls.

### R1.2 — Database baseline

Local status: **verified**.


Evidence: [docs/release/scoped-access-local-result.json](../../docs/release/scoped-access-local-result.json), [docs/release/local-checks-2026-11-12.json](../../docs/release/local-checks-2026-11-12.json), [scripts/r1-r3-baseline.test.mjs](../../scripts/r1-r3-baseline.test.mjs).

External acceptance, excluded from local counts: Effective hosted schema and migration history.

### R1.3 — Release checks

Local status: **partial**.

- [ ] Resolve the remaining 1,084 full-lint errors without suppressions
- [ ] Review 53 dynamic API references and refresh release E2E specifications

Evidence: [docs/release/ci-repair-2026-11-05.md](../../docs/release/ci-repair-2026-11-05.md), [docs/release/local-checks-2026-11-12.json](../../docs/release/local-checks-2026-11-12.json).

External acceptance, excluded from local counts: Required GitHub checks on the exact release commit.

### R1.4 — Actual backend containment

Local status: **partial**.

- [ ] Finish source classification and direct denial for remaining privileged handlers and scheduled jobs

Evidence: [docs/release/legacy-finance-containment.json](../../docs/release/legacy-finance-containment.json).

External acceptance, excluded from local counts: Deployed endpoints, grants, secrets and subscriptions.

### R1.5 — Patient accounts

Local status: **partial**.

- [ ] Finish local account deletion/recovery policy and journeys

Evidence: [docs/release/onboarding-local-result.json](../../docs/release/onboarding-local-result.json).

External acceptance, excluded from local counts: Real confirmation/reset delivery and redirect configuration.

### R1.6 — Professional applications

Local status: **verified**.


Evidence: [docs/release/professional-local-result.json](../../docs/release/professional-local-result.json).

External acceptance, excluded from local counts: Real credential verification and hosted private application acceptance.

### R1.7 — Roles and staff onboarding

Local status: **verified**.


Evidence: [docs/domains/role-based-access-control.md](../../docs/domains/role-based-access-control.md), [docs/release/local-checks-2026-11-12.json](../../docs/release/local-checks-2026-11-12.json), [tests/database/effective-account.native.test.ts](../../tests/database/effective-account.native.test.ts).

External acceptance, excluded from local counts: Actual staff assignments and hosted role migration.

### R1.8 — Complete RBAC integration

Local status: **partial**.

- [ ] Apply effective assignment expiry and suspension checks to the remaining backend guards
- [ ] Finish shared operation adapters and cache/scope checks across retained entrypoints

Evidence: [docs/domains/role-based-access-control.md](../../docs/domains/role-based-access-control.md), [docs/release/local-checks-2026-11-12.json](../../docs/release/local-checks-2026-11-12.json), [src/features/accounts/effectiveRoles.test.ts](../../src/features/accounts/effectiveRoles.test.ts).

External acceptance, excluded from local counts: Deployed all-role and cross-tenant direct denial.

### R1.9 — Privileged sessions and abuse

Local status: **partial**.

- [ ] Implement and exercise server abuse limits, privileged recovery and suspicious-access handling

Evidence: [docs/domains/professional-access.md](../../docs/domains/professional-access.md).

External acceptance, excluded from local counts: Approved MFA/recovery policy and hosted Auth controls.

### R1.10 — Private data and support

Local status: **partial**.

- [ ] Implement policy-driven private-file orphan cleanup and retention/deletion dry run
- [ ] Review private projections and sensitive handler logs

Evidence: [docs/domains/professional-access.md](../../docs/domains/professional-access.md).

External acceptance, excluded from local counts: Approved retention, consent, support and hosted Storage enforcement.

### R2.1 — Site navigation and content

Local status: **partial**.

- [ ] Finish public/help/legal destination and copy review across retained release pages

Evidence: [docs/domains/community-portal.md](../../docs/domains/community-portal.md).

External acceptance, excluded from local counts: Content approval and deployed links.

### R2.2 — Profile and doctor approval

Local status: **verified**.


Evidence: [docs/release/professional-local-result.json](../../docs/release/professional-local-result.json), [docs/release/community-native-result.json](../../docs/release/community-native-result.json).

External acceptance, excluded from local counts: Hosted profile approval, suspension and public projection.

### R2.3 — Discovery

Local status: **verified**.


Evidence: [docs/domains/professional-access.md](../../docs/domains/professional-access.md).

External acceptance, excluded from local counts: Hosted anonymous discovery and eligibility changes.

### R2.4 — Posts and audiences

Local status: **partial**.

- [ ] Persist create identity across uncertain responses
- [ ] Add edit revision checks and scoped draft recovery across reload

Evidence: [docs/release/community-native-result.json](../../docs/release/community-native-result.json).

External acceptance, excluded from local counts: Hosted audience, ownership and content acceptance.

### R2.5 — Interactions

Local status: **partial**.

- [ ] Persist comment request identity against lost-response duplication

Evidence: [docs/release/community-native-result.json](../../docs/release/community-native-result.json), [docs/release/local-checks-2026-11-12.json](../../docs/release/local-checks-2026-11-12.json).

External acceptance, excluded from local counts: Hosted interaction concurrency and recipient acceptance.

### R2.6 — Moderation

Local status: **verified**.


Evidence: [docs/release/community-native-result.json](../../docs/release/community-native-result.json), [docs/release/local-checks-2026-11-12.json](../../docs/release/local-checks-2026-11-12.json), [docs/release/community-native-result.json](../../docs/release/community-native-result.json).

External acceptance, excluded from local counts: Approved moderation policy and hosted decisions/audit.

### R2.7 — Notifications

Local status: **partial**.

- [ ] Finish retained outgoing-event/webhook contracts with fictional transports

Evidence: [docs/domains/community-portal.md](../../docs/domains/community-portal.md), [docs/release/local-checks-2026-11-12.json](../../docs/release/local-checks-2026-11-12.json).

External acceptance, excluded from local counts: Decide optional channels; real transactional email remains required.

### R2.8 — Accessibility, search and loading

Local status: **partial**.

- [ ] Finish responsive/accessibility and public search checks across retained release pages

Evidence: [docs/release/community-ui-local-result.json](../../docs/release/community-ui-local-result.json), [scripts/seo-policy.test.mjs](../../scripts/seo-policy.test.mjs).

External acceptance, excluded from local counts: Actual device/network and deployed crawler acceptance.

### R2.9 — Community capacity

Local status: **partial**.

- [ ] Run bounded native Auth/HTTP reconnect and sustained workload on the new lifecycle candidate

Evidence: [docs/release/community-local-capacity.json](../../docs/release/community-local-capacity.json).

External acceptance, excluded from local counts: Agreed target and hosted capacity within no-spend constraints.

### R3.1 — Product catalogue

Local status: **verified**.


Evidence: [docs/release/catalog-local-result.json](../../docs/release/catalog-local-result.json).

External acceptance, excluded from local counts: Approved real catalogue rules and hosted APIs.

### R3.2 — Purchase lifecycle

Local status: **verified**.


Evidence: [docs/release/checkout-local-result.json](../../docs/release/checkout-local-result.json), [docs/release/payments-local-result.json](../../docs/release/payments-local-result.json), [docs/release/fulfilment-local-result.json](../../docs/release/fulfilment-local-result.json), [docs/release/refunds-local-result.json](../../docs/release/refunds-local-result.json).

External acceptance, excluded from local counts: Tax/coupon/shipping/refund policy and hosted providers.

### R3.3 — Wallet ledger and UI

Local status: **verified**.


Evidence: [docs/release/wallet-local-result.json](../../docs/release/wallet-local-result.json).

External acceptance, excluded from local counts: Every hosted legacy writer and own-wallet route.

### R3.4 — Legacy funds transition

Local status: **partial**.

- [ ] Rehearse a separately reviewed opening-journal importer and compensating rollback; current tool is offline planning only
- [ ] Reconcile old/new funds, liabilities and retention against an approved immutable snapshot

Evidence: [src/features/wallet/legacyReconciliation.test.ts](../../src/features/wallet/legacyReconciliation.test.ts).

External acceptance, excluded from local counts: Finance owner verifies units, balances and liabilities; no live import authorized.

### R3.5 — Rewards and redemption

Local status: **verified**.


Evidence: [docs/release/rewards-local-result.json](../../docs/release/rewards-local-result.json).

External acceptance, excluded from local counts: Approved earning/redemption policy and hosted reversals/stock.

### R3.6 — Payouts

Local status: **verified**.


Evidence: [docs/release/payouts-local-result.json](../../docs/release/payouts-local-result.json), [docs/release/payouts-ui-local-result.json](../../docs/release/payouts-ui-local-result.json).

External acceptance, excluded from local counts: Approved beneficiaries/fees/ownership and provider sandbox.

### R3.7 — Membership and digital access

Local status: **verified**.


Evidence: [docs/release/library-local-result.json](../../docs/release/library-local-result.json).

External acceptance, excluded from local counts: Approved offers/expiry and hosted private downloads.

### R3.8 — Quizzes and progression

Local status: **verified**.


Evidence: [docs/release/learning-local-result.json](../../docs/release/learning-local-result.json).

External acceptance, excluded from local counts: Approved reward/attempt/timezone rules and hosted assessment.

### R3.9 — Learning/content

Local status: **verified**.


Evidence: [docs/release/courses-local-result.json](../../docs/release/courses-local-result.json), [docs/release/learning-ui-local-result.json](../../docs/release/learning-ui-local-result.json).

External acceptance, excluded from local counts: Content owner approval and hosted publishing/completion.

### R3.10 — Operational acceptance

Local status: **partial**.

- [ ] Rehearse reconciliation/exception queues and combined finance capacity
- [ ] Review CSP/origin requirements against retained provider contracts

Evidence: [docs/release/commerce-capacity-result.json](../../docs/release/commerce-capacity-result.json).

External acceptance, excluded from local counts: Provider sandbox, hosted jobs/origins and operations sign-off.

## Later phases

- **Phase 5 — Bookings and consultations:** Reception booking, check-in and cancellation pass the isolated database review. The reception UI exercises the same transitions with sample data. Native Auth/PostgREST, competing requests and hosted acceptance remain open.
- **Phase 6 — Hospital operations:** Pending; Phase 1 defines scoped role vocabulary, while actual operational adapters and hospital workflow acceptance belong here.
- **Phase 7 — Tools and integrations:** Optional integrations are listed on the local Coming Soon page. Provider and API acceptance remain open.
- **Phase 8 — Combined acceptance and capacity:** Pending; whole-system role and capacity acceptance is not inferred from local tests.

Regenerate with `npm run progress`; CI checks consistency with `npm run progress:check`. Update criterion status only after its stated evidence is obtained. No commit, push, deployment or hosted database change is implied by this ledger.
