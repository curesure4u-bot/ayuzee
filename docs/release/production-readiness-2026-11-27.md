# Ayuzee production readiness

27 November 2026 · Sai-Branch · committed baseline `0677aef`

**Production release is open.** The original checklist records 44/44 local criteria and 9/36 hosted criteria. The expanded roadmap records 15/29 local work packages across R1–R3 (4/10, 3/9, 8/10). These counts measure different sets of checks. The production roadmap has no accepted release phase. The scope of booking, clinical operations and optional modules still needs to be fixed before the remaining effort can be estimated. See the [phase ledger](phase-progress.md), [local work ledger](local-readiness.json) and [production plan](../../PRODUCTION_PLAN.md).

## Completed in this pass

- Replaced the separate localhost fixture links with one [local staging app](http://127.0.0.1:4186/). It uses fictional data and shared navigation. The browser walkthrough covered account onboarding and workspace navigation, directory detail and return, product through checkout, and entry to community, learning and wallet. This pass verified that a patient sample workspace survives a page reload and that sign-out persists after reload. Removed an incorrect account-admin link to the finance review screen.
- Verified the original homepage and navigation files are tracked and untouched and ran the retention contract for the 351 archived modules. The staging app uses its own layout. The original files and the 310 preview screen decisions are recorded in the [feature inventory](../review/FEATURES_FOR_DECISION.md).
- Passed full application/config typecheck, 769 application tests, 27 Phase 0 contracts, six hosting build contracts, ledger consistency and whitespace checks. Scoped fixture lint reported zero errors and ten Fast Refresh warnings. The local source checks used the working tree, and no new GitHub run or deployed browser acceptance is claimed for these edits.

## Nine open hosted checks without new provider credentials

| Check | Evidence in hand | Remaining work and dependency |
| --- | --- | --- |
| P1.5 Role migration | The previous production snapshot recorded 36 grants across 17 roles. Staging has the new role and scope contracts. | Account/operations owners map live grants, custom roles, branches and expiry. Rehearse the mapping, validate active-session revocation, then verify after authorized promotion. |
| P1.5 Backend and storage | Direct staging browser uploads were denied. Session and role revocation passed. | Deploy the reviewed private handlers and exercise owner/reviewer positive access and foreign, expired and revoked denial across the released scope and operation matrix. |
| P2.1 Professional approval | Directory API excludes pending and suspended synthetic profiles. | In staging, complete private credential upload, independent MFA review, trusted approval, public opt-in, retry and suspension. Verify private fields stay private. Depends on the document handlers and scoped reviewers. |
| P2.2 Doctor discovery | Hosted API search, filters, projection and pagination passed. Local navigation reaches directory and detail. | Wire the real staging API into a protected Netlify draft, then verify desktop/mobile, filtering, pagination, empty and failed requests, retry and deep-link refresh. |
| P2.7 Community release | Hosted API permissions and interactions passed. The local community UI is reachable. | In a commit-traceable protected draft, enable the reviewed routes and test feed, replies, moderation, keyboard/mobile use, deep links, error recovery and crawler controls. |
| P2.8 Community capacity | Local SQL workload passed; small hosted functional checks passed. | Confirm rates, data volume, duration, latency/error targets and staging quota. Run bounded hosted HTTP/Auth reads, writes and reconnects, record percentiles and clean up. |
| P3.1 Catalog release | Hosted staging passed seller submission, independent approval and approved-only visibility. | Inventory and reconcile production grants, policies, RPCs and legacy writers. Rehearse compatible migration and verify seller, reviewer and anonymous flows on the release candidate. |
| P3.2 Actual prices | Staging rejected client-supplied totals and calculated synthetic tax and shipping. | Commerce/finance owners supply approved tax inclusion, rounding, delivery coverage, shipping, coupons and conditions for free shipping. Run fixture examples and stale-quote checks through the staging API. |
| P3.8 Commerce capacity | Hosted last-item race and exact retry passed. | Agree the hosted workload and quota, then verify representative catalog, quote, reserve, retry and hold-expiry traffic. Record latency, errors and inventory consistency. |

The hosted browser checks need an authenticated deployment path with verified team protection and an entry point wired to the hosted staging contracts. The [last verified Netlify checkpoint](hosting-checkpoint-2026-11-13.md) describes an unlinked CLI production deploy without a source commit. In this pass, the Netlify connector repeatedly returned to authentication and did not return project metadata, so current draft protection remains unverified. The [staging evidence](hosted-staging-2026-11-14.md) and [hosting handoff](hosting-checks-handoff.md) give acceptance steps for each row.

## Seven hosted checks on provider hold

| Check | What must be proven |
| --- | --- |
| P1.2 and P1.4 · two email checks | Company SMTP sender and redirect settings, actual delivery of signup confirmation and recovery emails, expired/used-link behavior and successful re-entry. |
| P1.6 · Auth abuse controls | Confirm enforced throttling and run the complete hosted Auth journeys once SMTP is configured. |
| P3.4 and P3.5 · two payment checks | Test-mode capture verification, delayed/duplicate events, uncertain or failed attempts and reconciliation. |
| P3.6 · fulfilment | Courier sandbox booking, tracking, failure/retry and uncertain-create recovery. |
| P3.7 · refund | Provider test-mode refund and authoritative reconciliation against the original capture. |

Phases 1–3 therefore stand at **9/25 hosted**. Of their 16 provider-independent checks, **7/16 passed**. Across the original checklist, another five hosted gates in Phase 0 and six in Phase 4 are open. The table above covers the seven Phase 1–3 checks held for external services. Optional integrations depend on approved scope.

## Remaining release backlog

| Area | Work before release | Acceptance owner |
| --- | --- | --- |
| R1 · Foundation | Finish exact-commit CI and release E2E, full lint debt (1,084 errors at the last full run), review 53 dynamic API references, classify remaining scheduled/privileged endpoints and verify deployed containment. Close account recovery/deletion, apply current grants and scope to remaining backends, and verify privileged MFA/recovery, abuse controls, private-file retention and log redaction. Rehearse hosted database promotion and data-preserving recovery. | Engineering, hosting, security and operations |
| R2 · Public site and community | Approve retained public routes, original-design treatment, help/legal copy and support destinations. Complete durable create/comment request identity, revision and draft recovery, retained outgoing events, accessibility, indexing and real hosted/performance acceptance. | Product, engineering and hosting |
| R3 · Commerce, wallet and learning | Confirm business rules and provider scope. Accept catalog, checkout, payment, courier and refund lifecycles. Approve immutable legacy balance/liability snapshot and rehearse opening-journal migration and compensating recovery. Verify released wallet, payout, reward/redemption, private digital access, quiz and course flows in staging. Exercise combined finance capacity and exception queues, and review retained webhook origins and CSP. | Commerce, finance and engineering |
| R4 · Booking, clinical and selected tools | Implement and accept booking/consultation and settlement, organization/branch/staff access, patient consent/records, OPD/prescriptions, billing/stock, admission/lab, specialty/therapy workflows, private medical files and staff operations. Decide retained integrations, recruitment, charitable care, wellness and reference/master data. Obtain clinical/operations sign-off and independent tenant/case isolation evidence for every enabled workflow. | Product, clinical and operations |
| R5 · Rollout and operations | Approve the release feature list, close or explicitly defer defects, run exact-release CI and browser/domain acceptance, measure mixed traffic and worker recovery, restore a backup in isolation, rehearse migration/rollback, verify Netlify/Lovable/DNS/TLS/headers/caching, approve legal/privacy and support, verify alerts and on-call, then run limited rollout, production smoke tests, stabilization and handover. | Release owner and named domain owners |

The [expanded local ledger](local-readiness.json) identifies 14 partially verified work packages with specific engineering tasks. The [production plan](../../PRODUCTION_PLAN.md) carries the full 56-task list and acceptance conditions. The [original phase ledger](phase-progress.md) records the five Phase 0 hosted gates and six Phase 4 hosted gates individually.

## Release order

1. Confirm the first release scope and owners. Map each retained workflow to its UI, data, permission and acceptance checks.
2. Establish commit-traceable, team-protected Netlify staging against the isolated Supabase project. Finish the foundational role/storage checks, directory and community browser acceptance, and the applicable capacity tests.
3. Close provider-dependent, commerce, finance and learning gates for any included functionality. Complete and sign off the booking and clinical workflows if the first release includes them.
4. Rehearse restore and rollback, run required checks on the exact release commit, validate operations and support, then obtain the release decision before opening the approved scope to users.
