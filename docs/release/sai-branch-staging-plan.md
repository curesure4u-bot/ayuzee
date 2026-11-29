# Ayuzee staging plan for Sai-Branch

Prepare `Sai-Branch` for a team-protected Netlify preview backed by the existing isolated Supabase project. Sai confirmed on 28 November that core HMS and ecommerce belong in scope, alongside the other core Ayuzee services. The first protected build is an engineering checkpoint. A staging handoff for core HMS and ecommerce requires the connected workflows below. External provider calls remain on hold.

Optional integrations appear under Coming Soon. That includes chatbot, voice, optional messaging, AI assistants, government connectors, connected devices, developer tools, and other optional external integrations. Core checkout, payment, order handling, fulfilment, and refunds remain part of ecommerce. Exercise these with isolated test adapters while provider access is on hold. Actual provider acceptance remains an explicit later gate.

## Pending inventory

The original ledger records 9/36 hosted checks passed. Of the 27 open, 16 are in Phases 1–3, five are in Phase 0 and six are in Phase 4. The 14 partial work packages in the expanded local plan overlap these checks and should not be added to that total.

| Pending work | How it relates to staging |
| --- | --- |
| Phase 0, five gates | Verify environment and publishing authority, compare the hosted schema and migration history, check deployed containment, prove CI gates the deploy, and confirm error delivery and operational ownership. These give every hosted check a trustworthy environment. Full production publishing and operational sign-off carry forward. |
| P1.5 ×2, P2.1 | Reconcile role assignments and scopes. Verify backend and private storage isolation. Exercise professional submission, independent review, approval and suspension. All three share the same role grants, document handlers and synthetic accounts. |
| P2.2 and P2.7 | Verify doctor discovery and community in the hosted browser, including deep links, failures, mobile use and crawler controls. Both depend on a protected preview using real staging routes. Discovery also depends on known eligibility states. |
| P3.1 and P3.2 | Reconcile catalog grants and legacy writers. Verify approved pricing and quotes. Catalog ownership and approved publication come before checkout. Staging can use labeled synthetic pricing until the business rules are approved. |
| P2.8 and P3.8 | Measure community and commerce capacity. Both depend on confirmed staging limits, working flows, observable errors and cleanup. The workloads and success measures differ. |
| P1.2, P1.4, P1.6 | Verify delivered signup and recovery emails and hosted abuse controls. Email stays on hold. Rate limits can be reviewed independently where they require no provider. |
| P3.4–P3.7 | Verify test-mode payment, reconciliation, delivery and refunds. These follow unpaid reservation and remain on provider hold. |
| P4.1–P4.6 | Hosted wallet, rewards, payouts, memberships and digital access, quiz, and courses. These share finance or entitlement foundations. Evidence from the sample UI cannot close their hosted gates. |
| R4 and R5 | Core booking, clinical, and hospital workflows need staged acceptance. Production migration, privacy, support, resilience, rollout and handover remain separate launch gates. |

The [expanded local ledger](local-readiness.json) lists the 14 partial packages. For the staging milestone, group them by what they block:

- **Branch and access safety** · R1.3 release E2E, lint and dynamic API review, R1.4 privileged handlers, R1.5 account recovery and deletion, R1.8 role freshness and scope, R1.9 abuse and privileged recovery, and R1.10 private files and redacted logs. Check the enabled routes and handlers first and record the wider debt in the ledger.
- **Public and community behavior** · R2.1 links and copy, R2.4 post retries/revisions/draft recovery, R2.5 comment retry identity, R2.7 outgoing events, R2.8 accessibility and indexing, and R2.9 HTTP/Auth capacity. Outgoing providers remain off.
- **Finance** · R3.4 legacy funds reconciliation and R3.10 finance capacity, exception handling and provider origins. These gate enabling applicable finance workflows. Synthetic unpaid checkout can be verified independently.

## Proposed execution order

| Step | Work | Evidence required |
| --- | --- | --- |
| 1. Review the candidate and confirm hosting access | Review the uncommitted preview code and keep scratch data out of the branch. Confirm authenticated Netlify access, team-only draft protection, staging credentials by deploy context, and the existing Supabase target. Verify the deployment path before pushing. Start scoped CI and schema preflight while checking access. | Reviewed candidate diff, green required checks on that commit, and an agreed draft path that leaves production publishing untouched. |
| 2. Prove isolation with one hosted route | Wire the real doctor discovery route to staging as the first test. Keep the local fixture preview for offline review. Deploy a team-protected draft and confirm checkout or other held actions remain disabled. | Deploy ID, source commit and staging migration revision recorded. Anonymous visitor denied at the hosting boundary. A team user can open and reload a directory link, with network traffic targeting staging. This early test can proceed while role mapping, pricing and load discussions are underway. |
| 3. Validate identity, roles and files | Apply reviewed staging migrations as needed. Run account transitions, role and scope tests, revoked-session checks and private document access. Exercise the full professional application and review path when retained. | Positive owner and reviewer tests, denials for foreign, expired and revoked access, and approved versus suspended listing behavior. Record any production-only reconciliation separately. |
| 4. Connect reception and clinical care | Start with an authoritative branch, practitioner availability, and scoped patient registration. Connect receptionist bookings and check-in to OPD, visits, consent, prescriptions, records, and follow-ups. Add consultation and therapy sessions, including Panchakarma. | The correct staff member can carry one synthetic patient through the journey. Foreign branches and unassigned clinical staff are denied. Retries and competing bookings preserve one intended effect. |
| 5. Complete the rest of core HMS | Build nursing, admissions, beds, discharge, lab and radiology around the same encounter. Connect pharmacy, stock and purchasing, billing, insurance and settlements, staff/HR/payroll, and scoped operational reporting. Keep blood bank, ambulance, and other retained hospital operations in the domain inventory with owners and acceptance checks. | Invariants hold for transfers, lab results, dispensing, receipts and billing. Authorized roles recover from failure without duplication. Each core HMS workflow has an assigned owner and a staging walkthrough with actual persistence. |
| 6. Connect core ecommerce | Run independently of HMS once shared isolation and account access are ready. Connect seller onboarding, catalogue and approval, search, cart, pricing, stock reservations, payment and recovery, packing/delivery, and cancellation/refund. Test provider transitions with isolated adapters and document the sandbox gaps. | Approved-only listings, correct server quotes, one reservation under contention, and reconciled payment, shipment and refund state under delayed or repeated test outcomes. Review when HMS inventory or pharmacy may share records with commerce. |
| 7. Verify and hand off | Complete the retained account, directory, and community journeys. Verify mobile, keyboard use, empty/error states and refresh. Run agreed bounded HMS, community and ecommerce workloads once the flows stabilize. | Team-only URL, tested commit, schema revision, CI, browser and isolation results, synthetic data cleanup, and an open-check list. Workloads without agreed targets and real provider acceptance remain open. |

## Staging acceptance

A reviewer can start at one protected URL, move between the retained journeys, refresh a deep link and see the same staged data and permissions. The running deployment maps to a green branch commit and the intended isolated database. Disabled actions have clear states. Test evidence distinguishes completed checks, the provider hold, and production-only work. Any critical defect in an enabled path blocks the staging handoff.

## First implementation increment

- **Local UI verified.** The static Coming Soon page is available from public and local staging navigation. The browser test followed the link and refreshed the page. Existing legacy feature routes remain behind the preview boundary.
- **Isolated database tests pass.** The [appointment review candidate](../../supabase/review-candidates/phase5-hms-appointments.sql) lets a receptionist with the current branch assignment book, check in, and cancel seeded slots. It uses fixed 30-minute slots for the first test, denies foreign patients and branches, and records each successful transition once. The candidate has no browser entry point and has only run in isolated PostgreSQL. [Appointment test](../../scripts/hms-appointments.test.mjs)
- **Commerce route gates verified in source tests.** The catalog management, order fulfilment, and refund operations routes require their assigned workspaces before mounting. Customer reservations and resolution require an account. The existing ecommerce API still makes its own authorization checks. [Route policy test](../../src/features/access/routePolicy.test.ts)
- Next, wire the reviewed booking contract to a staff-facing staging screen with explicit branch selection and synthetic records. Use multiple native Auth/PostgREST sessions to test competing bookings, restart and retries. Review slot provisioning, patient lookup, scheduling rules, and old booking compatibility before hosted acceptance. Pursue the existing catalogue and reservation integration after verifying the same account and environment boundaries.

Sources: [original phase ledger](phase-progress.md), [hosted check handoff](hosting-checks-handoff.md), [production readiness report](production-readiness-2026-11-27.md), and [production roadmap](../../PRODUCTION_PLAN.md).
