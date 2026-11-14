# Ayuzee production delivery plan

Version 1 · 5 November 2026 · Sai-Branch · status: implementation in progress; public functional release not accepted.

## Outcome and scope

Deliver a working Ayuzee website at **https://ayuzee.com/** where real users can create accounts, confirm their email, sign in, receive only their approved role’s access, and complete every business workflow included in the approved release. The finish line includes the deployed application, database, private storage, background work, delivery providers, support and operational ownership.

This is the current **five-phase production roadmap**. It groups the original Phase 0–8 tasks rather than discarding or renumbering their implementation history. Existing `P0.x`–`P4.x` identifiers and evidence remain in [the execution ledger](docs/release/phase-progress.json). Use **R1–R5** for the five release phases below so “Phase 4 wallet work” cannot be confused with new release phase R4.

The [original phased repair plan](/Users/sai/Codex/Ayuzee-Project-Handover/outputs/Ayuzee_Phased_Repair_Plan.md) and [earlier modernization blueprint](/Users/sai/Codex/Ayuzee-Project-Handover/outputs/modernization-2026-11-02/Ayuzee_Modernization_Blueprint.md) remain preserved in the existing handover.

A preview, passing build, local fixture or successful GitHub check does not count as a working released feature. Every included feature needs an implemented backend, enforced authorization, failure/retry behavior, production acceptance and an owner. Newly discovered defects enter this plan under their owning task; an inventory cannot guarantee that every future defect is already known.

## Current evidence and remaining work

Last committed source checkpoint: `128fbe2`; documentation checkpoint: `ac40232`. Both were pushed to Sai-Branch; the final checkpoint’s [GitHub run](https://github.com/curesure4u-bot/ayuzee/actions/runs/41992016743) has eight successful jobs. Main was verified unchanged. Later local review and wallet-interface edits are uncommitted and do not inherit that remote CI result.

The accepted source baseline has 486 tests in 35 files, passing active-app compilation and a clean-install dependency audit with zero findings. The scoped hosted access repair reduced the previously reported 23 advisor errors to zero; this does not certify every hosted API, storage bucket or financial workflow. Account onboarding backend was applied separately. Hosting/publishing controls and real signup/reset email delivery are still unverified.

351 historical implementation modules are preserved as 310 explicit preview screens. Their original code and SQL plans remain available. [Business review inventory](docs/review/FEATURES_FOR_DECISION.md). They are not 310 completed features.

| Original implementation phase | Local criteria accepted | Hosted criteria accepted | Remaining scope |
| --- | ---: | ---: | --- |
| 0 — Release safety | 9/9 | 0/5 | Hosting/environment verification, schema baseline/replay, direct API containment, deployment gates and monitoring |
| 1 — Accounts and RBAC | 13/13 | 2/9 | Original local criteria accepted; real email/Auth journeys and complete hosted role/data/storage acceptance remain |
| 2 — Community | 8/8 | 0/8 | Original UI/loading criterion accepted; expanded retry recovery and native capacity and all hosted journeys remain |
| 3 — Ecommerce | 8/8 | 0/8 | Real approved provider configuration, compatible hosted migrations, provider/stock/order/refund reconciliation and operational acceptance |
| 4 — Wallets and learning | 6/6 | 0/6 | All six original source criteria accepted locally; expanded new-roadmap reconciliation/operational work, final browser and hosted acceptance remain |
| 5–8 | Not yet accepted | Not yet accepted | Booking, clinical/HMS workflows, selected tools, combined acceptance and launch |

Across the first five tracked implementation phases, **44/44 original local criteria and 2/36 hosted criteria** are accepted. All original local criteria are accepted; expanded new-roadmap local work and 34 hosted criteria remain, plus later phases. These equally counted criteria are **not an effort percentage, completion date or forecast for the whole project**. None of the original phase exits is accepted.

Latest local increment: the own-wallet UI/read/containment criterion P4.1 now passes, including 65 wallet tests, six legacy-containment checks, eight native scenarios and mobile review. Professional profile/application/review/private-document source P2.1 and P1.5 operation/route adapters also pass their local criteria. Community UX/loading P2.7 now passes its original local criterion; course source P4.6 now passes19 isolated/UI and six native scenarios; digital access, redemption and payouts now have isolated/UI/native source acceptance, while their final browser acceptance remains open; server quiz/streak source and the scoped SQL workload are now accepted locally. These carried-over criteria are narrower than the full new production tasks; no whole R1–R3 production exit or hosted completion is implied. No live wallet change, charge or provider request has occurred.

Expanded local engineering gates now have a separate [29-work-package ledger](docs/release/local-readiness.json), rendered in [phase progress](docs/release/phase-progress.md). It currently verifies R1 4/10, R2 3/9 and R3 8/10 work packages; every remaining local item and separate external dependency is listed. These counts are checklist coverage, not effort estimates. New R4 has not started. The latest type cleanup removed 649 unnecessary SDK casts with the canonical compiler passing; another 220 inferred annotations were removed. Full lint has 1,084 errors and remains an open gate.

## Mapping and delivery order

| New release phase | Original tasks carried forward | Usable outcome when accepted |
| --- | --- | --- |
| **R1 — Secure foundation and verified accounts** | Phases 0–1; professional-verification prerequisites from P2.1 | Reproducible release process, working accounts and trusted role assignment |
| **R2 — Public site and core community** | Phase 2 | First functional public community milestone after R1 and its production gates |
| **R3 — Commerce, wallets and learning** | Phases 3–4 | Accepted purchase lifecycle, traceable funds/entitlements and approved learning features |
| **R4 — Booking, care operations and selected tools** | Phases 5–7 | Accepted appointment, clinical/hospital and selected integration workflows |
| **R5 — Production verification, rollout and handover** | Phase 8 plus explicit deployment and launch tasks | Approved functionality running on ayuzee.com for real users, with recovery and support verified |

### Progress carried over from the original plan

Comparison updated 8 November 2026. These are the original evidence-backed criteria grouped under the new release phases, not completion percentages for the 56 new delivery tasks.

| New release phase | Original phase coverage | Existing local criteria accepted | Existing hosted criteria accepted | New production exit |
| --- | --- | ---: | ---: | --- |
| R1 — Foundation/accounts | 0–1 | 22/22 | 2/14 | Open: original local criteria accepted; expanded release/retention policy work and hosted Auth/storage/environment acceptance remain |
| R2 — Community | 2 | 8/8 | 0/8 | Open: expanded retry recovery and native capacity and hosted acceptance remain |
| R3 — Commerce/finance/learning | 3–4 | 14/14 | 0/14 | Open: All original criteria locally verified; broader new-roadmap local/reconciliation and hosted/provider acceptance remain |
| R4 — Booking/care/tools | 5–7 | No accepted execution criteria recorded | No accepted execution criteria recorded | Open: retained source exists, but rebuilt operational workflows have not been accepted |
| R5 — Production launch | 8 plus launch/handover | No final-release acceptance recorded | No final-release acceptance recorded | Open: combined verification, deployment, restore/rollback, monitoring and handover remain |

**Zero of the five release phases, and zero of the 56 complete delivery tasks, currently satisfy their full production acceptance.** Partial source, UI and scoped hosted work is carried forward as shown above; none has been discarded. A whole-project percentage would require sizing the remaining R4/R5 work and kept-feature scope. The 44/44 original local count describes only original Phases 0–4 and must not be presented as 75% of the new production plan.

Dependencies: scope decision and secure data foundation → R1 → R2 → R3 → R4 → R5. Read-only implementation can proceed independently where contracts are known, but no public action opens before its dependencies and release gates pass. A limited community launch after R2 is possible only after the relevant R5 gates; it does not imply R3/R4 or the full portal are complete.

## Scope decision before feature restoration

- [ ] **SCOPE-01:** Review the 310-screen inventory and grouped optional-feature review. Record Keep / Remove / Later / Need explanation with a business owner. Do not interpret silence as removal approval.
- [ ] **SCOPE-02:** Approve the initial release audience, supported medical systems, service regions, products, currencies, professional categories and organization model.
- [ ] **SCOPE-03:** Decide whether wallets, rewards, referral incentives, payouts, memberships, learning/certificates, recruitment, charitable-care programmes, wellness/productivity modules and task tracking belong in the product. These remain work until accepted or explicitly removed from scope.
- [ ] **SCOPE-04:** Decide separately on WhatsApp, Telegram, AI, voice, device/ABDM integrations, PDF generation and other exports. Removing marketing messages must not remove account recovery email; removing rewards must not remove ordinary payment/refund reconciliation.
- [ ] **SCOPE-05:** For any removal, map routes, shared libraries, tables/data, files, deployed functions, scheduled jobs, webhooks and provider subscriptions. Disable reachability first; preserve existing records unless separately authorized. Re-run schema/import/build/route tests before package cleanup.
- [ ] **SCOPE-06:** Approve release targets and a budget ceiling. Current execution remains **no additional spending**. If existing resources cannot satisfy a target, document the constraint and obtain a business decision; do not create paid resources or silently lower the claim.

A deferred feature is absent from released navigation/actions, with direct endpoints disabled. It is tracked as deferred, never reported as implemented. Full product completion requires all retained in-scope workflows accepted; unfinished preview pages cannot satisfy that requirement.

## Architecture and code organization

Keep the agreed React/TypeScript/Vite web application, Supabase PostgreSQL/Auth/private Storage, and existing Netlify hosting. Lovable’s editing/publishing relationship must be confirmed from the owning dashboard. Do not migrate to Flutter, introduce microservices or replace the database without a separate business/technical decision.

Use domain modules with explicit dependencies:

| Boundary | Responsibility | Must not do |
| --- | --- | --- |
| `src/features/accounts` | Auth lifecycle, confirmed identity, onboarding, professional requests and account state | Grant roles from signup choices or editable metadata |
| `src/features/access` | Capability vocabulary, granted workspaces, operation and organization/branch/case scope | Treat a menu, role label or administrator title as permission to every record |
| `professionals`, `community` | Approved public directory, profiles, audiences and moderation | Publish private professional documents or leak restricted posts through search/counts |
| `commerce` | Catalogue, quotes, reservation, payment, fulfilment and refund projections | Trust browser prices, payment outcomes or provider success without evidence |
| `wallet`, later rewards/entitlement/learning modules | Recorded funds, eligibility, access and learning progression | Expose direct balance/scoring/activation writes |
| Later booking and care modules | Scheduling, case workflows and assigned records | Recreate independent role/session systems or fabricate patient findings |
| Shared UI and query infrastructure | Accessible controls, safe rendering, scoped cache lifecycle and error states | Place business authority or private keys in the browser |
| SQL/RPC and server services | Transactions, independent authorization, immutable audit records and provider work | Assume frontend checks prevent direct API calls |

For each new domain, separate UI, runtime models, read/write gateway, server commands, database candidate and tests. Keep authoritative live schema types generated with provenance; planned APIs get narrow separate contracts. Promote a candidate only after effective-schema review and migration/recovery acceptance. Preserve the three already-applied access/onboarding migrations and the fingerprinted local commerce/finance installs; never replay them to bypass drift.

Use one shared account session, explicit multi-role workspace selection, bounded/paginated reads, cancellation of stale requests and private-cache clearing on identity/scope changes. Linked money, stock, slot, bed, dispensing and signed-record changes must be database transactions. External work uses durable intent/event records, exact idempotency, bounded retries and reconciliation. Choose the smallest existing server/queue mechanism that can prove those guarantees.

## R1 — Secure foundation and verified accounts

**Owners:** engineering; company hosting/Supabase administrator; professional credential reviewer. **Dependencies:** SCOPE-01/02 decisions for the initial audience. **Status:** source foundation largely implemented; production exit open.

| Task | Work to finish | Acceptance evidence |
| --- | --- | --- |
| R1.1 Environment and deployment authority | Identify actual Netlify site/team, Lovable link, Git branch/commit serving ayuzee.com, DNS/TLS, functions, regions, quotas, environment contexts and deployed configuration. Separate local/test/production values. | Operator-verified environment manifest without secret values; deployed commit traceable; review build cannot write production inadvertently |
| R1.2 Database baseline | Compare effective schema, migration history, manual SQL, role enums, views, functions, grants, policies, storage and trigger dependencies. Resolve duplicate migration versions through an approved compatible baseline. | Fresh isolated replay or verified baseline procedure; data-preserving forward migration, preflight and rollback rehearsed; no blind full-history replay |
| R1.3 Release checks | Preserve passing full active-app types, locked dependency install/audit, source contracts and build. Reconcile remaining full-lint/hook debt and 53 dynamic API references. Update manual E2E specifications and define which regressions block a release. | Required GitHub checks on the exact release commit; no ignored failures/no-check casts; explicit disposition of historical audit findings |
| R1.4 Actual backend containment | Inspect reachable hosted functions, API grants, subscriptions, webhooks and privileged secrets. Disable or correctly authorize unsupported clinical/financial actions independently of hidden UI. | Direct anonymous and ordinary-user requests fail without side effects; provider configurations are names/metadata only in evidence |
| R1.5 Patient accounts | Complete email/password signup, confirmation, incomplete onboarding, login, refresh, reset, used/expired links, resend, logout and account deletion/recovery policy. Keep normal patient signup simple. | Real delivered confirmation/reset journeys, correct redirect/PKCE state, no account enumeration, no privileged signup grant, stale token/caches denied |
| R1.6 Professional applications | Build submission, private-document upload and review for doctor/student/therapist/provider/venue/manufacturer categories retained in scope. Verify identity/qualifications against the appropriate authority; record approval, reviewer, reason and dates. | No automatic approval from a number, upload or selected login type; pending/rejected/suspended users cannot use professional tools |
| R1.7 Roles and staff onboarding | Reconcile all 17 account roles and 12 hospital role names. Admin/staff access is invitation/assignment only. Resolve custom templates, organizations, branches, expiry, suspension and professional status. | Role × feature × operation × scope matrix; all-role positive/negative API tests; unauthorized users cannot grant or enlarge access |
| R1.8 Complete RBAC integration | Migrate legacy headers, sidebars, dashboards, direct routes, assistants, search, notifications, exports and actions to shared policy. Add authoritative membership/operation adapters. | Patient cannot open doctor tools; specialized admins cannot exercise unrelated powers; foreign-user/org/branch/case operations deny even through direct requests |
| R1.9 Privileged sessions and abuse | Agree privileged MFA policy, secure recovery, credential lifecycle, enforced Auth rate controls and suspicious-access response. Email/OTP proves account possession, not professional credentials. | Backend-enforced privileged sessions, expiry/revocation and recovery tests; no self-service administrator signup |
| R1.10 Private data and support | Enforce private storage, signed/authorized downloads, file validation/limits, sensitive-field projection, redacted logs, consent/retention/deletion rules and support escalation. | Foreign account cannot fetch files or hidden fields; rejected uploads cannot become executable content; retention/deletion tested with an approved policy |

**Role onboarding policy to implement:** Patient → confirm email and basic profile; Doctor → relevant professional registration/qualifications plus approval; Student → enrolment proof for restricted benefits; Therapist → appropriate training/credentials and assignment; Provider/Venue/Manufacturer → appropriate business authority and applicable documents. Administrators and hospital staff are assigned by authorized operators. Registration requirements vary by profession/system; the reviewer validates the appropriate source rather than relying on one generic regex.

**R1 exit:** a real patient can finish the complete account lifecycle; a professional can apply and receive only reviewed grants; every released private action has independent backend authorization. Environment, migration, containment and recovery gates are proved. No in-scope account screen is merely a synthetic fixture.

## R2 — Public website and core community

**Owners:** engineering, design/accessibility, community moderator and professional reviewer. **Depends on:** accepted R1 contracts; hosted account/API acceptance before public opening.

| Task | Work to finish | Acceptance evidence |
| --- | --- | --- |
| R2.1 Site navigation and content | Design a coherent public home, account entry, role workspace navigation, mobile menu, contact/help and legal/support pages. Review claims, pricing, credentials and sample figures. Preserve the approved favicon/brand. | Accurate copy; no unverified clinical/operational claims or mock results; working links and clear public/private destinations |
| R2.2 Profile and doctor approval | Complete own-profile editing, credentials review, approval/suspension, public opt-in and explicit public-field DTOs. | Private documents/bank/contact details stay private; suspension removes public/professional eligibility consistently |
| R2.3 Discovery | Connect the approved public directory contract. Verify query filters, sorting, bounded pages, detail routes, eligibility changes, unknown fields and real empty/error states. | Anonymous discovery works for approved opted-in professionals; no access to their clinical dashboard or patient records |
| R2.4 Posts and audiences | Connect persisted create/edit/delete, draft recovery, safe rendering and approved public/member/professional audiences. | Direct list/detail/search/count/export requests enforce audience and ownership; no restricted-content flashes |
| R2.5 Interactions | Verify comments, likes, persisted votes, duplicate prevention, vote expiry, counts and failed-request recovery. | Repeated and concurrent actions have one intended persisted effect; inaccessible parent posts block child interactions |
| R2.6 Moderation | Ship reports, deduplication, assigned review queue, authorized decisions, reasons, immutable audit and notification policy. | Non-moderators cannot moderate; decisions survive reload and cannot leak the reporter/private post |
| R2.7 Notifications | Implement genuine in-app events and read/dismiss state; retain only approved outgoing channels. Authenticate provider webhooks and distinguish queued/sent/delivered/failed outcomes. | No sample messages claimed as real; duplicates/retries do not repeat effects; required transactional email works |
| R2.8 Accessibility, search and loading | Verify keyboard/screen-reader journeys, visible labels/focus, readable type, reduced motion, touch targets and responsive layouts. Fix bundle/loading overhead, public metadata/canonicals/sitemap/robots/prerender consistency. | Public pages index correctly; private/account/medical pages remain excluded; browser/device acceptance and measured page performance |
| R2.9 Community capacity | Use the agreed synthetic workload, realistic dataset, reconnect/login bursts and sustained run; respect existing resource limits and the no-spend instruction. | Reproducible report with deployment/configuration, workload, errors, latency and saturation; a workstation fixture cannot support a 1,000-user production claim |

**R2 exit:** a real approved user can discover eligible professionals and complete community workflows; moderators can operate the portal; private audiences stay private; mobile/accessibility and agreed capacity gates pass. An optional first community launch must still follow R5’s applicable rollout checklist.

## R3 — Commerce, financial integrity and learning

**Owners:** engineering; commerce/finance operator; content owner. **Depends on:** R1 identity, independent backend permissions and approved business/provider rules. **Current implementation priority:** original P4.1 wallet integration.

| Task | Work to finish | Acceptance evidence |
| --- | --- | --- |
| R3.1 Product catalogue | Accept catalogue/reviewer/manufacturer APIs, publish permissions, product ownership, search and data validation. | Public only approved fields/items; unauthorized price/approval changes deny |
| R3.2 Purchase lifecycle | Promote tested quote/reservation/payment/recovery/fulfilment/refund contracts after compatibility review. Confirm tax, coupon, shipping, cancellation and refund rules with the business owner. | Server-calculated totals; no overselling; repeated/uncertain requests reconcile one order/payment/refund; actual provider outcomes match records |
| R3.3 Wallet ledger and UI | Finish shared-session own-wallet screens, exact paise/coin formatting, history, unavailable/empty/error states and all-role route tests. Inventory/fence legacy balance tables, RPCs, triggers, settlement/referral hooks and alternate writers. | No direct balance edit, role-based read-all shortcut or fake zero; cross-account denial; same-unit balanced journals; exact retries and concurrent overspend tests; no unapproved legacy balance import |
| R3.4 Legacy funds transition | Establish balance units, source of truth, outstanding liabilities, imported opening entries, reconciliation totals and operational ownership. Preserve transaction/audit history and define account-deletion retention. | Finance owner approves reconciliation; old and new balances cannot both spend the same funds; migration can be reconciled and rolled back without deleting customer records |
| R3.5 Rewards and redemption | Derive eligibility, amounts, redemption price, stock and entitlements from trusted server events. Apply approved policy versions and reversal rules. | Duplicate/replayed/fabricated earning denied; simultaneous redemption cannot overspend; money and points/coins cannot be silently substituted |
| R3.6 Payouts | Implement approved-beneficiary verification, durable claims, separation of approval/processing permissions, provider-bound references, retry/reconciliation and uncertain/partial failure handling. | Concurrent processors produce one payout; balances, fees, audits and provider status agree; operator can recover without a second transfer |
| R3.7 Membership and digital access | Activate only from verified purchases; enforce expiry/refunds/revocation; authorize downloads at request time. | Editing client flags or reusing an old file link cannot unlock content; no file location exposure before entitlement |
| R3.8 Quizzes and progression | Keep answer checking, scoring, attempt limits, daily selection, streaks and reward issuance on the server. | Browser cannot choose its score/reward; duplicate submissions and day-boundary/timezone cases tested |
| R3.9 Learning/content | Implement course publishing, enrolment, access, progress, safe content rendering and certificate issuance if retained. | Progress and completion persist; certificates follow verified completion; author/reviewer/learner access is separated |
| R3.10 Operational acceptance | Verify sandbox webhooks, allowed browser origins/CSP, reconciliation jobs, bounded queues, exceptions dashboard and commerce/finance capacity. | Provider sandbox evidence and recovery rehearsals; no real charge/refund/payout without separately authorized operational testing |

**R3 exit:** approved commerce and financial/learning workflows work end to end; browser requests cannot manufacture money, scores or access. Live legacy writers and privileged functions are reconciled, not merely hidden. Local fictional provider tests remain separate from hosted/provider acceptance.

## R4 — Booking, care operations and selected integrations

**Owners:** engineering; clinical lead; hospital/branch administrators; each integration owner. **Depends on:** R1 scope/identity contracts, relevant R3 payment/ledger/entitlement contracts and clinical/business decisions. **Status:** most operational acceptance remains pending.

This phase is delivered as individual workflows, never as a single whole-HMS rewrite.

| Task | Work to finish | Acceptance evidence |
| --- | --- | --- |
| R4.1 Schedules and booking | Unify Auth/profile/practitioner/appointment identifiers; implement availability, timezone/holiday rules, slot ownership, atomic booking, cancellation and rescheduling. | Two users cannot claim one slot; failed persistence never displays success; interruption/retry preserves one appointment |
| R4.2 Consultations | Bind payments and participant access to the right appointment; implement preparation, room links, video permissions, callbacks/reminders and settlement through verified contracts. | Wrong user/ID cannot join; cancelled/expired appointments deny access; repeated settlement cannot duplicate credits |
| R4.3 Hospital administration | Connect authoritative organization/branch/staff/module memberships, account invitations, temporary access and revocation. Fix entity/branch providers and scope switching. | Foreign organization/branch denial independently proved; owner title does not bypass case assignment; stale scope cannot survive switching |
| R4.4 Patients and consent | Persist registration/history, assigned record access, consent grant/revoke and approved duplicate merge. Preserve provenance, consent and record history. | No fabricated allergies/history; unauthorized records and revoked access deny; merge has a recoverable, audited transaction |
| R4.5 OPD and prescriptions | Implement visit queues, assessment, prescriptions, practitioner signing and dispensing transitions with correct patient/practitioner IDs. | Signed versions are bound to the assigned case and signer; prescription/dispensing/audit changes are atomic and recoverable |
| R4.6 Billing and stock | Complete payment-mode-aware billing, purchase orders, goods receipt, transfers, inventory and pharmacy sale/return workflows. | Unpaid invoices stay unpaid; partial receipts do not prematurely close orders; simultaneous updates cannot lose stock or double-dispense |
| R4.7 Admission and lab | Implement bed claims/transfers/discharge, lab ordering/prices, sample/result entry and authorized result verification. | No double bed allocation; valid zero lab values survive; patient/branch/result ownership persists through retries |
| R4.8 Therapy and specialty records | Complete assigned therapy/spine/AYUSH/homeopathy workflows retained in scope, session flags, supervision and signing. Clinically review references and any decision-support output. | No canned personal findings; correct patient linkage; unreviewed observations cannot become signed results or trigger settlement |
| R4.9 Medical files and offline work | Private images/Health Locker, authorized upload/download, consent and retention; implement offline sync only if approved. | No public medical images; no fabricated records; queued work binds actor/scope, rechecks authority and handles duplication/conflicts/logout |
| R4.10 Staff operations | Complete approved attendance, HR/payroll, reports and operational settings using server-owned policy/audit. | HR/finance data scoped appropriately; settings actually persist/enforce; payroll/financial actions reconcile |
| R4.11 Selected tools | If retained: task tracker with one authoritative store; AI with reviewed inputs/output/status/usage limits; messaging/PDF/API/voice/device/ABDM integrations with actual authorized operations. | Each integration has owner, configuration, authorization, provider authenticity, bounded retries, failure states and revocation; no simulated successful execution |
| R4.12 Recruitment, if retained | Complete job publishing/approval, applications, applicant privacy, assigned recruiter permissions, alerts and any approved matching/fraud tooling. | Employer/applicant ownership and direct API tests; persisted applications and accurate statuses; AI output cannot silently make hiring decisions |
| R4.13 Charitable care, if retained | Complete programme eligibility/review, case privacy, practitioner/hospital participation, funding authorization and traceable settlement for ATMRI/help features. | Actual approved funding/status evidence; no fabricated funded cases, exposed patient identities or browser-controlled disbursements |
| R4.14 Wellness and productivity, if retained | Define and implement Beyond/life-planning, challenge/habit, saved-content and related account workflows as individual owned modules. | Real persistence, private records, correct progression/reminders and honest output; no demonstrated result passed off as measured personal health data |
| R4.15 Reference and master data | Reconcile treatment systems, guideline/formulary/medicine reference libraries, manufacturers and hospital master/configuration screens retained in scope. Define publisher/reviewer permissions, provenance and versioning. | Reviewed source content and terminology, accurate searchable records, authorized edits/publishing and no sample entries presented as verified clinical guidance |
| R4.16 Domain acceptance | Verify every retained clinical workflow with clinical and operations owners, synthetic cross-tenant records, simultaneous/repeated actions, mobile/accessibility and failure recovery. | Signed workflow acceptance plus direct API/storage denial tests; domain owner approves terminology and records |

Clinical authority, privacy, retention and professional requirements need the company’s designated reviewers. AI drafts do not independently authorize care or modify signed records. Credentials/configuration alone do not establish that an ABDM, device, video or messaging integration works.

**R4 exit:** all retained booking, clinical and operational workflows have verified persistence, scope isolation, record correctness, signing/audit and recovery. Optional tools are either accepted as real integrations or explicitly deferred/removed with their endpoints closed.

## R5 — Production verification, rollout and handover

**Owners:** engineering/release owner; hosting/Supabase owner; product/clinical/finance owners for their workflows. **Depends on:** all included R1–R4 acceptance; approved operational configuration and launch scope. This is the final delivery phase, not a documentation-only step.

| Task | Work to finish | Acceptance evidence |
| --- | --- | --- |
| R5.1 Scope and defect closure | Reconcile every kept feature, audit finding, route/action and provider; close blockers with evidence. Remove/hide explicitly deferred features and obsolete artifacts after dependency review. | Every included workflow has acceptance; no reachable unresolved critical/high defect; scope changes recorded rather than counted as fixes |
| R5.2 Complete regression | Run required CI, full active-app types, meaningful lint/security/dependency checks, schema contracts, integration tests and current browser journeys on the exact release candidate. | Green required checks plus independent role/data/storage tests; no swallowed failures or placeholder tests; test tools exercise real release entrypoints |
| R5.3 User and domain acceptance | Realistic patient signup/reset/login, professional application/review, all released roles and end-to-end domain scenarios. Verify mobile/desktop, supported browsers, accessibility, empty/error/retry and support paths. | Product/clinical/finance reviewers sign their released workflows; email/provider sandbox journeys proved |
| R5.4 Mixed capacity and resilience | Run realistic mixed traffic, background workloads, login/reconnect bursts, cold caches, provider delays, worker restarts and queue recovery. Optimize measured bottlenecks within approved resources. | Capacity report names configuration/dataset/load/duration/latency/errors and limits; no duplicate money, stock, appointment, bed or signed-record effects |
| R5.5 Data deployment and migration | Approve backup and migration sequence; rehearse compatible forward changes and old/new application coexistence. Reconcile existing users, records, balances, identifiers and files. | Backup restored in an isolated target; counts/reconciliation/invariants accepted; no blind reset/replay/destructive rollback |
| R5.6 Hosting and environment | Verify exact Netlify site, deploy branch/commit, Lovable publishing behavior, context secrets, build gates, SPA redirects, HTTPS/DNS, headers/CSP, caching/service-worker updates and webhook destinations. | Authorized preview and production deployments use correct environments; old cached bundles cannot expose private state or call an incompatible contract |
| R5.7 Monitoring and operations | Configure redacted error capture, uptime/latency/error/backlog alerts, audit review, reconciliation schedules, on-call/support owner, provider incident procedures and cost/quota alerts. | Trigger a synthetic error/alert and verify receipt/triage; pending/review-required money/provider work is visible and assigned |
| R5.8 Privacy and content readiness | Designated company owners approve privacy/terms/consent/retention, contact/support, public claims, refund/subscription terms and relevant professional/clinical obligations. Verify minimum data collection and secure logs/exports. | Approved policies match actual product behavior; deletion/retention and authorized support workflows are exercised |
| R5.9 Rollout and rollback | Produce exact deploy manifest, migration order, feature-enable sequence, smoke checks, rollback triggers and operator assignments. Start limited access, verify, then expand to the approved audience. | Old deployment/feature-disable recovery rehearsed; rollback preserves accepted transactions and medical records; no irreversible action hidden in a normal source push |
| R5.10 Public launch | Obtain authorized production release decision, deploy approved commit/configuration, apply only reviewed migrations, enable only accepted routes/APIs and open ayuzee.com to its target users. | Real patient and approved professional can complete agreed journeys at the public domain; production smoke results recorded; previews removed from core accepted journeys |
| R5.11 Stabilization and handover | Monitor the agreed observation window, reconcile outstanding jobs/financial events, resolve launch blockers and provide operator/developer handover. | Named owners accept dashboards/runbooks/access/recovery; remaining nonblocking backlog has owners and dates; release declared accepted only after observation criteria pass |

**Final production definition of done:** the public domain serves the approved release; real accounts and role approvals work; every exposed feature performs its claimed operation; data/financial/clinical correctness and isolation are verified; email/providers work; backups/restore, rollback, monitoring and support are operational; unresolved blockers and undeployed mock workflows cannot be passed off as complete.

No new paid hosting, provider, messaging, email or other resource is authorized by this plan. Existing company resources must be reviewed first. Production deployment, main merge, live financial operations and destructive data changes are separate consequential actions, performed only with the applicable authorization after the exact change is reviewable.

## Cross-cutting acceptance rules for every task

1. Define actor, trusted role, operation, resource scope and failure states before writing the route/API. Unknown grants and unavailable authority fail closed.
2. Write/read contracts use runtime validation and schema provenance. An unavailable response is never converted to success, a zero balance or fabricated clinical data.
3. Include same-role different-user/organization/branch cases, direct request attempts, stale-session/revocation, duplicated and simultaneous requests, interrupted responses and retries.
4. Bound queries, uploads, inputs, provider calls, background retries and history pages. Add indexes from measured queries and policy predicates.
5. Record important state changes through trusted server-side audit; redact clinical, financial, identity and credential details from general logs.
6. Verify readable UI states, keyboard/focus and mobile layout with real route components, alongside backend tests. A synthetic harness is review support, not hosted acceptance.
7. Keep data changes backward compatible and independently reviewable. Test cleanup removes only owned synthetic records. Never reset production or replay immutable migrations to make a test pass.
8. Record command/result, environment, commit/schema version, evidence and unresolved limits. “Implemented locally”, “contained”, “hosted verified” and “publicly released” are distinct statuses.

## Capacity and performance contract

Retain the original starting target for the community milestone: 1,000 simultaneously active users, not registered accounts and not simultaneous sign-in. Proposed workload: 70% browsing/search, 20% community interactions and 10% account/profile activity, roughly one action per user per 20 seconds, with measured requests per action. Use realistic synthetic volume (initially 10,000 accounts / 100,000 posts), step through 100 → 250 → 500 → 1,000 virtual users and sustain target load for one hour. Run separate bursts and cache-cold/mobile checks.

Initial acceptance targets carried forward: ordinary first-party read p95 ≤1 second; write p95 ≤2 seconds; unexpected sustained failures <0.5%; mobile main-content loading ≤2.5 seconds at the 75th percentile of representative samples; no unauthorized reads, duplicate financial effects, oversold stock or conflicting bookings. For later modules add explicit workloads for stock, appointment, bed, lab, clinical signing and background/provider work. Provider times and limits are measured separately.

The company must confirm these targets and available-resource capacity before execution. Stop a test that threatens shared resources or would incur cost. A passing short local SQL fixture or the existing bounded commerce test does not establish this capacity. If the environment cannot support the agreed target without spending, report the measured limit and obtain a scope/budget decision; do not claim the target was met.

## Access, decisions and ownership still needed

| Dependency | Who supplies it | Work it unlocks | Can local work continue? |
| --- | --- | --- | --- |
| Netlify/Lovable owning dashboard access | Boss/hosting owner | Confirm deployed branch/configuration, controlled preview/release, logs and rollback | Yes, source/UI/tests |
| Existing company SMTP/sender access | Boss/email owner | Production confirmation/reset delivery and sender verification | Yes, local mail/PKCE tests |
| Approved kept/deferred feature list | Boss/product owner with Sai | Accurate release scope, cleanup, optional provider decisions and estimates | Yes, shared foundation; keep uncertain modules contained |
| Credential reviewer and organization model | Clinical/operations owner | Doctor/professional approval, staff membership and suspension workflows | Yes, private draft UI/contracts using synthetic documents |
| Finance and service policies | Finance/commerce/clinical owners | Existing funds, reward conversion, refunds, payouts, pricing and settlement rules | Yes, fixture-only contracts; no real money movement |
| Scoped hosted schema/API/storage verification | Authorized Supabase operator | Candidate promotion, complete RLS/storage/trigger acceptance | Yes, synthetic local tests; no implied hosted acceptance |
| Provider sandbox/configuration and test policy | Provider/integration owner | Accepted payment/courier/video/messaging outcomes | Yes, fictional adapters; no keys in chat and no paid test actions |
| Capacity targets, resource limits, support and release decision | Product/hosting/operations owners | Load tests, launch window, incident ownership and public rollout | Yes, measurement tooling and runbooks |

Assign named owners at the first review; do not invent a person’s approval. No passwords, service keys, SMTP secrets or real patient documents belong in this plan or chat.

## Execution and progress tracking

- Keep [phase-progress.json](docs/release/phase-progress.json) as the original criterion/evidence register. R1–R5 is the production grouping; it must not create a second incompatible percentage.
- Every kept row of the 310-screen inventory must be assigned to a concrete task below with its own UI/API/data acceptance; a generic domain label alone is insufficient. Unmapped kept features block scope closure.
- For each bounded task record: new release-task ID, original task/finding IDs, scope, UI/API/schema dependencies, acceptance criteria, owner, local evidence, hosted evidence, release state and next step.
- Use statuses: Not started; In progress; Local verified; Awaiting access/decision; Hosted verified; Released; Explicitly deferred/removed. A check becomes complete only when its own evidence exists.
- Update the evidence first, then the ledger, regenerate `npm run progress` and run `npm run progress:check`. Record unfinished partial increments without marking the larger criterion complete.
- Do not estimate finish dates from file counts, test counts or equal checklist weights. Produce an estimate after scope, schema and provider dependencies are resolved; expose assumptions and ranges.

### Next implementation order after this plan

1. Finish and browser-review the original P4.1 read-only wallet increment already in progress under R3.3; preserve original SQL fingerprints. Record UI/source results and remaining legacy/hosted gates.
2. Inventory legacy wallet/coin/referral/payout writers, prepare compatible containment/replacement and verify direct API behavior locally. Do not invoke or change live financial handlers during source review.
3. Close original P2.1/R1.6 professional review and remaining role-operation adapters alongside scope decisions; these are prerequisites for functional professional release.
4. Progress through original P4.2–P4.6 within R3 only for kept modules. Continue R4 workflows in the original domain order, each with its own tests and acceptance.
5. Obtain outstanding operator access/decisions when concrete changes are reviewable; complete all hosted acceptance and R5 launch gates. Only then declare the approved site available to real users.

## Historical audit coverage register

The following 79 findings are from the original static audit, not a current exploit report or a count of remaining reachable vulnerabilities. Each has a primary delivery phase and a required re-verification. Source improvements and the scoped live repair are acknowledged below; final closure requires current evidence for every affected released path. Older `audit-status.json` entries are historical and must be reconciled rather than treated as fresh hosted observations.

| Finding | Original severity | Issue to close | Primary phase | Current evidence/disposition |
| --- | --- | --- | --- | --- |
| S01 | Critical | Users can grant themselves administrator roles | R1 | Local/scoped evidence exists; reconcile all affected APIs and current hosted scope |
| S02 | Critical | Profile policies expose and permit modification of other users’ data | R1 | Local/scoped evidence exists; reconcile all affected APIs and current hosted scope |
| S03 | Critical | Wallet owners can directly edit their balance | R3 | New local ledger/UI work exists; legacy/live writer closure pending |
| S04 | High | Reward tables have unrestricted “service role” policies | R3 | Local/scoped evidence exists; reconcile all affected APIs and current hosted scope |
| S05 | Critical | Hospital data isolation is missing from supplied policies and incomplete in fix scripts | R4 | Complete released-path verification pending |
| S06 | High | Clinical interpretation functions bypass patient assignment checks | R4 | Complete released-path verification pending |
| S07 | High | Messaging proxies accept untrusted callers, including bot webhook changes | R2 | Some paths contained as previews; all deployed paths need independent review |
| S08 | High | Incoming messaging webhooks do not verify provider authenticity | R2 | Some paths contained as previews; all deployed paths need independent review |
| S09 | High | Several privileged functions lack application-level caller authorization | R1 | Some paths contained as previews; all deployed paths need independent review |
| S10 | High | Database HTML and printable records are rendered without sanitization | R2 | Complete released-path verification pending |
| S11 | High | Posture-photo setup makes medical images publicly accessible | R4 | Complete released-path verification pending |
| S12 | High | HMS access is a broad frontend gate, not module-level enforcement | R4 | Complete released-path verification pending |
| S13 | High | Doctor self-update protection omits newer permission fields | R1 | Local/scoped evidence exists; reconcile all affected APIs and current hosted scope |
| S14 | Medium | Session changes do not invalidate all role and query caches | R1 | Local/scoped evidence exists; reconcile all affected APIs and current hosted scope |
| S15 | High | Repository contains reusable test credentials and production-oriented test instructions | R1 | Complete released-path verification pending |
| S16 | Medium | Legacy browser integrations still expect private API keys | R1 | Some paths contained as previews; all deployed paths need independent review |
| S17 | Medium | AI endpoints have weak cost, payload and feature controls | R4 | Complete released-path verification pending |
| S18 | Medium | Audit logs are client-authored and best-effort | R4 | Complete released-path verification pending |
| S19 | Medium | Custom login throttling is bypassable and lacks committed server implementations | R1 | Complete released-path verification pending |
| P01 | Critical | Prices and free-payment states are chosen by the browser | R3 | Local commerce acceptance exists; hosted/provider acceptance pending |
| P02 | Critical | Valid payment signatures can be replayed against a different internal purchase | R3 | Local commerce acceptance exists; hosted/provider acceptance pending |
| P03 | High | Successful shop payment writes an order status rejected by the supplied schema | R3 | Local commerce acceptance exists; hosted/provider acceptance pending |
| P04 | High | Payment completion depends on a browser callback with no committed reconciliation handler | R3 | Local commerce acceptance exists; hosted/provider acceptance pending |
| P05 | High | Refunds can be marked complete without returning money | R3 | Local commerce acceptance exists; hosted/provider acceptance pending |
| P06 | High | Payout processing is not atomic or protected against concurrent processing | R3 | Complete released-path verification pending |
| P07 | High | Billing creates paid invoices regardless of actual payment mode | R4 | Complete released-path verification pending |
| P08 | High | Goods receipts can lose stock updates and prematurely close purchase orders | R4 | Complete released-path verification pending |
| P09 | High | Pharmacy sales do not implement the promised invoice and stock operation | R4 | Complete released-path verification pending |
| P10 | Medium | Coupons and checkout retries are not a coherent persisted transaction | R3 | Local commerce acceptance exists; hosted/provider acceptance pending |
| P11 | High | Therapy settlement can record settled after partial or failed credits | R4 | Complete released-path verification pending |
| C01 | Critical | Empty patient histories are replaced by fabricated allergies and conditions | R4 | Complete released-path verification pending |
| C02 | High | Document parsing invents medical values instead of reading the uploaded document | R4 | Complete released-path verification pending |
| C03 | High | Some AI risk, vital and posture results are fixed demonstrations presented as personal findings | R4 | Complete released-path verification pending |
| C04 | High | Spine therapy records are attached to the logged-in clinician as the patient | R4 | Complete released-path verification pending |
| C05 | High | Admission and bed occupancy are separate, unchecked writes | R4 | Complete released-path verification pending |
| C06 | High | Prescription creation and dispensing can leave contradictory records | R4 | Complete released-path verification pending |
| C07 | High | Consultation code confuses doctor profile IDs with authentication IDs | R4 | Complete released-path verification pending |
| C08 | High | Teleconsultation links point to an incompatible record identifier | R4 | Complete released-path verification pending |
| C09 | Medium | Lab orders have zero pricing and lose legitimate numeric zero results | R4 | Complete released-path verification pending |
| C10 | High | Medical signing is not bound to an assigned case or an atomic signed record | R4 | Complete released-path verification pending |
| C11 | High | Offline clinical operations can be dropped, duplicated or synchronized under another session | R4 | Complete released-path verification pending |
| F01 | High | Consent management reports grants/revocations without implementing them | R4 | Complete released-path verification pending |
| F02 | High | ABHA/ABDM linking is a stub even when credentials are configured | R4 | Complete released-path verification pending |
| F03 | High | Health Locker shows fabricated records and claims actions that do not occur | R4 | Complete released-path verification pending |
| F04 | Medium | Duplicate-patient merge does not merge or dismiss any records | R4 | Complete released-path verification pending |
| F05 | High | Security Controls settings do not save or enforce the advertised protections | R4 | Complete released-path verification pending |
| F06 | High | Some booking hooks report success when persistence fails | R4 | Complete released-path verification pending |
| F07 | Medium | International booking and device connection features are local demonstrations | R4 | Some paths contained as previews; all deployed paths need independent review |
| F08 | Medium | Developer MCP and voice agent features simulate execution | R4 | Some paths contained as previews; all deployed paths need independent review |
| F09 | High | Paid membership activates directly and expired memberships still pass gates | R3 | Complete released-path verification pending |
| F10 | High | Paid digital products expose their file location before purchase | R3 | Complete released-path verification pending |
| F11 | High | Coin redemption trusts cached balances and client-supplied redemption amounts | R3 | Complete released-path verification pending |
| F12 | High | Doctor-only feed visibility is not enforced in database reads | R2 | Local community/directory contract evidence exists; hosted acceptance pending |
| F13 | Medium | Feed poll UI has no voting workflow and conflicts with schema | R2 | Local community/directory contract evidence exists; hosted acceptance pending |
| F14 | Medium | Quiz answers and scoring are client-controlled | R3 | Complete released-path verification pending |
| F15 | Medium | Quiz daily selection and streak progression do not implement their stated rules | R3 | Complete released-path verification pending |
| F16 | Medium | User-type onboarding routes distinct roles into doctor registration | R1 | Complete released-path verification pending |
| E01 | High | Advertised typecheck command does not check application files | R1 | Source repair evidence exists; retain regression and release checks |
| E02 | Medium | Unused payment helper has a syntax error hidden from the production build | R1 | Source repair evidence exists; retain regression and release checks |
| E03 | High | Database setup is split between migrations and hundreds of manual-script dependencies | R1 | Complete released-path verification pending |
| E04 | High | Migration history contains duplicate version prefixes and unsafe setup scripts | R1 | Complete released-path verification pending |
| E05 | High | Client calls backend functions that are absent from the repository | R1 | Complete released-path verification pending |
| E06 | Medium | Type safety is bypassed on a large scale and lint cannot act as a release gate | R1 | Complete released-path verification pending |
| E07 | High | Entity switching crashes because its provider is never mounted | R4 | Complete released-path verification pending |
| E08 | High | Branch context is unmounted and cannot define a reliable tenant boundary | R4 | Complete released-path verification pending |
| E09 | Medium | An unused booking helper calls React hooks from an ordinary async function | R1 | Complete released-path verification pending |
| E10 | High | Role definitions and patient/appointment models are fragmented | R1 | Complete released-path verification pending |
| E11 | Medium | Task tracking has competing stores, silent fallback and missing role scoping | R4 | Complete released-path verification pending |
| E12 | Medium | Appointment preparation listens to a field not defined by the booking schema | R4 | Complete released-path verification pending |
| E13 | High | Public provider views inherit restrictions that can empty the directory | R2 | Local community/directory contract evidence exists; hosted acceptance pending |
| O01 | High | Configured browser headers block integrations used by the code | R3 | Complete released-path verification pending |
| O02 | High | Netlify handlers mix CommonJS with an ES-module package | R1 | Source repair evidence exists; retain regression and release checks |
| O03 | High | Delivery and notification integrations claim success without their external action | R4 | Some paths contained as previews; all deployed paths need independent review |
| O04 | Medium | Current tests and CI cannot establish portal correctness | R1 | Eight source CI jobs now pass; current full E2E/hosted acceptance still needed |
| O05 | High | Locked dependencies have current vulnerability advisories | R1 | Source repair evidence exists; retain regression and release checks |
| O06 | Medium | Bundle structure and global UI create avoidable loading overhead | R5 | Complete released-path verification pending |
| O07 | Medium | SEO prerendering is disconnected from the default deploy and crawler rules conflict | R2 | Complete released-path verification pending |
| O08 | Medium | Admin layout and several interactive controls need accessibility/mobile work | R2 | Complete released-path verification pending |
| O09 | Medium | Historical reports and setup documents are not reliable evidence of current readiness | R1 | Progress/evidence consolidated; reconcile historical reports and operator handover |

All cross-cutting issues also receive final R5 acceptance; primary ownership does not exclude another phase. New findings join this register with a task owner before their feature can ship.

## Release acceptance record template

For each release, fill: scope and kept/deferred features; Git commit; database/version manifest; exact environment; required CI and direct API/storage results; browser/user/domain acceptance; provider delivery/reconciliation evidence; measured capacity and limits; backup/restore/rollback evidence; monitoring/support owners; approved costs (or zero additional spend); release authorizer; rollout/smoke results; observation window and acceptance outcome.

A deployment URL alone is not acceptance. **The final accepted state is a working, authorized, supported public service at ayuzee.com.**
