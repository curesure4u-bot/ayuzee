# Learning and programme access — local progress

Status reviewed 7 November 2026. New R3.5–R3.9; original P4.2/P4.4–P4.6. Hosted checks and production feature enablement remain open.

## Daily quiz and streaks: local source accepted

A trusted worker publishes immutable question versions. The browser receives prompts and choices only. Current confirmed sessions and actual workspace grants are checked independently in PostgreSQL. One persisted selection per account/day prevents reward farming by switching workspaces. The server validates the complete answer array against its private snapshot, calculates the score using the recorded policy version, and records progression plus a same-unit balanced coin journal in one transaction. Journal failure rolls scoring back. Exact retries return the recorded result; changed submissions deny. Streaks increment only on consecutive days and do not increase for repeated or backwards dates.

The UI preserves uncertain submissions and retries the same answers or checks the recorded result. It never substitutes sample questions or an invented grade/reward after failure. Authenticated routes share the account/workspace guard. General learning does not grant professional capabilities. Legacy daily-quiz entry uses the same implementation. The production preview boundary remains in place.

Evidence: 19 isolated database/UI/contract checks and five native local Auth/PostgREST/PostgreSQL checks (`docs/release/learning-local-result.json`). Ten concurrent starts create one attempt; ten concurrent submissions create one score, one progression increment and one two-entry balanced journal. Foreign attempts, injected rewards, changed answers and signed-out tokens deny. Synthetic accounts/questions/ledger records were cleaned and both policies disabled. Mobile result review has zero automated accessibility violations/incomplete checks and no overflow.

`supabase/review-candidates/phase4-learning-rewards.sql` is now installed locally with a `local_verification.learning_install` fingerprint. **Do not edit/replay this candidate or reset staging.** Further changes require a reviewed forward update. The configured question count/coin rate/timezone are fictional local policy values, not approved company reward rules.

## Digital access: local source accepted; browser/hosted acceptance open

`phase4-entitlements.sql` and its forward-only `phase4-digital-delivery.sql` are now installed locally with fingerprint manifests. Do not edit/replay either installed candidate. Immutable product/resource mappings precede a purchase; a confirmed private capture queues durable leased work. Concurrent processors grant once and retries preserve receipt-based expiry. A digital-only order records delivery from its verified entitlements; mixed orders retain physical fulfilment responsibility. No carrier or shipment is fabricated. Existing quote/tax/shipping rules still apply; company-approved digital pricing and refund policies are a production gate.

The owner-only library excludes storage/payment identities. Private downloads verify the actual Auth signature/session/owner, current access and measured MIME/size/hash before and after loading bytes, returning a no-store attachment rather than a reusable bearer URL. Pending refunds, cancellation, expiry, retirement and signout deny access. Memberships never grant a professional role. Native verification uses real local checkout/capture, jobs and private Storage. Six native scenarios and 16 isolated/UI/processor checks pass; synthetic objects/users were cleaned and all relevant policies disabled. Evidence: `docs/release/library-local-result.json`. Final browser review is blocked by the browser approval service's usage-limit prerequisite; no browser acceptance is claimed.

## Coin redemption: local source accepted; browser/hosted acceptance open

Only trusted worker configuration defines immutable reward items, COIN prices, stock, audiences, duration and policy version. The browser supplies an item ID and request key. A locked transaction verifies current eligibility, prevents overlapping active access and posts a same-unit balanced debit together with stock and entitlement changes. A failed debit rolls back every effect. Exact retries have one effect. Different request keys/resources still cannot overspend the authoritative account. Money never substitutes for COIN.

Trusted, reasoned reversals retain the original debit, post a compensating COIN journal once, revoke the entitlement and restore stock once. No generic browser earning/balance writer is enabled. Quiz scoring remains the only implemented earning source; other historical referral/settlement programmes remain explicit previews pending their owning phase and policy. Eight isolated database checks, a UI recovery check and six native scenarios pass. Evidence: `docs/release/rewards-local-result.json`. The installed `phase4-redemption.sql` is fingerprinted and immutable. Policy values are fictional local fixtures. Browser and approved production policy remain open.

## Courses: local source accepted; final browser/hosted acceptance open

`phase4-courses.sql` is installed locally and pinned by `local_verification.courses_install`. Do not edit/replay it. The source provides owned/versioned drafts, compare-and-swap saves, persisted create/fork request keys, independent assigned content review with actual MFA, and free versus entitlement-gated publishing. Authors cannot self-approve; a content_admin title alone does not assign review. Publishing never edits an earlier approved version or a learner's pinned enrolment. Attempt limits are recorded on the published version.

The learner receives safe Markdown, prompt/choice projections and genuine saved progress. Raw HTML and external images do not execute/load. Links permit explicit HTTP/HTTPS destinations without embedded credentials. Acknowledgements are saved per actual published lesson; they do not prove clinical competence. Assessment keys and scores remain private/server-owned. Pending answers and their request key survive remount in account/enrolment-scoped session storage, with no silent new attempt after uncertainty. Course access is rechecked while locking policy/resource, purchase sources and entitlements. Expired/refunded/retired/unavailable content is hidden.

Learning completion records require enabled policy, all lesson acknowledgements and a passed version-specific assessment. Concurrent issue retries produce one retained record. They assert learning completion, never accreditation or a professional qualification. Certificates default disabled. Course, library, quiz, reward, author and reviewer areas share role-filtered navigation and the account/workspace boundary. Historical implementation files remain preserved; functional release is still contained.

Evidence:19 isolated SQL/UI/contract checks plus six native Auth/PostgREST/PostgreSQL/TOTP scenarios (`docs/release/courses-local-result.json`). Ten draft/enrolment/acknowledgement/assessment/issue retries each produce one effect. The paid native journey uses actual local quote/capture/access activation and blocks content on a real pending refund. Six synthetic users/two courses and their dependent records were cleaned; all relevant policies disabled. Final browser review remains blocked by the approval service prerequisite.

## Broader new-plan local gates remain open

Original P4 source is6/6, not a claim that new R3 is100% complete. Legacy funds reconciliation, operational/capacity gates and final browser acceptance remain. New R1/R2 also retain full-lint debt, retention/recovery/baseline work, remaining authority integration and final UI/loading acceptance. Hosted flags/exits are unchanged.


## Course interface acceptance — 8 November 2026

The prepared local browser review is available after Sai explicitly confirmed the limit reset. At390×844, reviewed real component forms using a fictional source. Author edit/save advanced the recorded revision; independent review changed the fictional published state; learner acknowledgement, server-result display and completion record followed the expected sequence. These are UI checks; separate six-scenario native Auth/TOTP/database evidence remains the authority for persistence/security contracts.

Visual inspection found squeezed horizontal text fields and skipped Markdown heading levels. Text fields now stack below labels; checkboxes retain their intended size; focus styling covers select/textarea. Lesson headings are normalized beneath their surrounding course/lesson heading, while raw HTML and remote image rendering stay disabled. Author/reviewer selection resets on account/context/mode changes and selected drafts hide if current responsibility verification fails. Three new regression tests cover these findings. Expanded author, reviewer and completed learner screens show zero axe violations/incomplete findings and no page overflow. Evidence: `docs/release/learning-ui-local-result.json`.

The full combined source suite now passes750 tests in61 files. Full app/config and strict local-verification compilation plus the production build pass. This does not open production previews or certify hosted/provider business policy.
