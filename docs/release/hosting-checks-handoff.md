# Ayuzee hosted checks handoff

Phases 1–3 have **9 of 25 hosted checks passed**. Seven of the 16 checks that can run without new provider credentials have passed in Ayuzee Staging. The nine below remain open. The other seven hosted checks depend on email delivery, payment or courier test services and are on hold. See the [phase ledger](phase-progress.md) and [staging evidence](hosted-staging-2026-11-14.md).

Use the isolated Supabase project `dlusjjncxgkwnafvrxbs` for synthetic accounts, products and files. The published production site currently comes from an unlinked CLI deploy without a Git commit reference. Use a team-protected Netlify draft for browser acceptance and record its deploy ID, source commit and database migration revision.

## 1. P1.5 — Reconcile deployed roles and scopes

**Why it exists.** Legacy role grants give accounts labels. The new contracts also use approval status, appointment expiry, branch or organizational scope, and explicit assignments to determine what those accounts can do.

**Why it is pending.** Production has 36 grants across 17 roles. It lacks the effective-role API, staff assignment and scoped membership tables, and professional application tables that staging already has. The staging data therefore cannot establish whether any particular live grant should carry forward.

**To close it.** Have the account and operations owners map existing grants to approved assignments, responsibilities, scopes and expiry rules. Review legacy exceptions and custom templates. Rehearse the mapping in staging, record discrepancies and verify counts and effective permissions before and after any separately authorized production promotion. Include reassignment, expiry, suspension, and role removal with an already signed-in session.

## 2. P1.5 — Verify backend and private storage isolation

**Why it exists.** Account and branch restrictions must hold in the backend and storage even if someone navigates directly to a page or calls the service outside the UI.

**Why it is pending.** Staging denied direct browser uploads and passed session and role revocation checks. The private bucket exists, but staging has no deployed document upload or download handler. Authorized file access and the full role, scope and operation matrix remain unverified.

**To close it.** Deploy the reviewed document handlers using the staging bucket and a staging-only runtime credential. Exercise owner, authorized reviewer, unrelated account, expired grant, revoked session and removed MFA factor with synthetic files. Verify allowed downloads, denial for other callers, absence of public file links, and auditable access. Repeat the released operation matrix across tenant and branch boundaries and clean up test fixtures.

## 3. P2.1 — Verify professional approval and suspension

**Why it exists.** Professional access and public listing depend on an independent approval. Suspension must remove eligibility promptly and private evidence must stay private.

**Why it is pending.** Staged directory reads exclude pending and suspended profiles, but the tests seeded those states. The deployed document service and the end-to-end application and review journey remain unverified.

**To close it.** Upload a synthetic credential, submit as a patient account, review as an independently assigned MFA reviewer, and apply approval through the trusted worker. Verify that opt-in controls listing, suspension removes eligibility for an active session, and a retry does not create a second grant. Confirm that public responses omit documents and private application fields.

## 4. P2.2 — Verify doctor discovery in the browser

**Why it exists.** Patients need a reliable directory whose public results contain only approved, opted-in professionals and safe fields.

**Why it is pending.** Hosted PostgREST passed anonymous search, filtering, stable pagination and empty results. The hosted browser route, loading and error recovery remain unverified.

**To close it.** Connect the actual directory route to staging in the protected draft and seed approved, pending, suspended and opted-out synthetic profiles. Exercise search, filter, sort, pagination, empty results, failed request and retry, and direct-link refresh on desktop and mobile. Verify the public payload contains only the approved projection.

## 5. P2.7 — Verify the hosted community release

**Why it exists.** Passing API tests leaves browser routing, accessibility, loading and crawler behavior unverified on Netlify.

**Why it is pending.** The existing build intercepts community routes with preview screens. The production dashboard offers production deploy controls, and the Netlify CLI has no authenticated session for uploading the protected draft.

**To close it.** Provide a staging-only entry point for the reviewed community routes. Authenticate the CLI and upload a draft to the existing Netlify project. Verify team login, staging Supabase origin, search indexing controls, deep links, mobile and keyboard navigation, and actual feed, reply and moderation journeys using synthetic accounts. Capture the deploy ID and results.

## 6. P2.8 — Measure hosted community capacity

**Why it exists.** The release needs to know whether hosted Auth, PostgREST and the feed perform acceptably under the expected data volume and participation.

**Why it is pending.** The local workload and small hosted functional tests passed. A hosted traffic target and resource budget have not been confirmed. Local PostgreSQL results omit real network, Auth and API contention.

**To close it.** Confirm data size, traffic mix, peak and sustained rates, duration, acceptable latency/error thresholds and Free-tier limits. Run a bounded staging workload covering feed reads, writes, login and reconnect, with stop conditions. Record the actual rate, error counts and latency percentiles, verify audience isolation and persistence, and remove synthetic test data.

## 7. P3.1 — Reconcile and release the catalog

**Why it exists.** Sellers should manage only their own listings, reviewers should approve independently, and the public catalog should show only approved products. Legacy consumers must respect those same boundaries.

**Why it is pending.** Staging passed seller submission, independent review and approved-only publication, and denied browser table writes. Production lacks the catalog and checkout RPCs and still grants browser roles table-level write privileges on legacy products and orders. RLS governs effective access. Direct legacy consumers also remain in source.

**To close it.** Inventory deployed product and order table grants, RLS, views, RPCs, and direct consumers. Migrate or explicitly constrain legacy callers. Rehearse a compatible migration in staging and confirm seller, reviewer and anonymous browser behavior on the release candidate. Record production verification after authorized promotion. Keep payment and courier workers outside this check.

## 8. P3.2 — Verify actual checkout pricing

**Why it exists.** The server must calculate checkout amounts according to company rules and reject client-supplied prices and totals.

**Why it is pending.** Synthetic tax-inclusive pricing and delivery charges passed in staging. The release evidence has no approved values for actual tax treatment, delivery coverage, shipping charges or free-shipping thresholds.

**To close it.** Obtain the approved rules and representative examples from the commerce owner. Configure them in staging and verify item prices, rounding, delivery boundaries, shipping thresholds, coupon rules if enabled, and stale quotes. Use unpaid synthetic orders to confirm the browser cannot override the server quote. Record the rule revision and expected totals.

## 9. P3.8 — Measure hosted commerce capacity

**Why it exists.** Catalog and checkout need to handle normal volume and bursts without overselling stock, duplicating orders, or exposing another customer's data.

**Why it is pending.** A hosted last-item race and exact retry passed, but that verifies correctness for a small scenario. Representative hosted traffic and resource limits have not been confirmed.

**To close it.** Confirm catalog size, concurrent buyers, read/write rates, duration and Free-tier limits. Test representative catalog reads, quotes, unpaid reservations, same-request retries, last-item contention and expired holds. Measure latency, errors and inventory consistency, apply stop conditions and clean up all fixtures before disabling the test checkout policy.
