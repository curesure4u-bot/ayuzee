# Professional accounts and scoped staff authority — local increment

5 November 2026. New R1.6–R1.10 / R2.2; original P1.5 and P2.1. Hosted checks are unchanged. All documents, registrations, grants and accounts used in these tests are synthetic.

## Implemented locally

- Own-profile editing uses strict fields, opt-in off by default, exact integer paise, explicit public projection and revision checks. Account type selection never grants a profession.
- Six application categories: doctor, student, therapist, service provider, venue owner and manufacturer. Private measured PDF/JPEG/PNG uploads are bounded to 5 MB. Document bytes, hashes, owner and expiring receipt stay server-owned; the browser cannot forge a receipt or read private Storage directly.
- Explicit reviewer delegation by category and workspace, current confirmed session, verified second factor and registry/evidence reason are required. Reviewers cannot approve themselves. Approval becomes pending until the trusted activation worker commits the role. Exact retries do not duplicate it; unmanaged historical grants require reconciliation instead of silent replacement/deletion.
- Public directory projection excludes documents, contact/bank identifiers, reviewer records and user IDs. Only approved, opted-in, current professionals appear; suspension removes the public profile immediately.
- Downloads proxy an attachment after authorization before **and after** object access. There is no reusable bearer URL. Live session, current reviewer delegation and a verified Auth factor are rechecked. Removed MFA factors and signed-out sessions deny even older signed tokens. MIME, size, signature and hash mismatches deny.
- Authenticator UI supports enrollment, challenge, cancellation, explicit factor selection and confirmed removal. It clears codes/setup data after completion; failed requests do not assert an elevated session.
- All 12 hospital roles have authoritative organization/branch memberships, module restrictions, expiry and case assignment. Trusted provisioning cannot change the identity/scope of an existing membership or invent role modules. Current credential evidence is required for regulated staff; narrower administrators do not inherit clinical permissions.
- Read/write/sign/dispense/verify/invite/revoke/export contracts and delegated finance approval/settlement contracts deny foreign or revoked authority. A browser probe is only a display hint; owning business commands must repeat the private assertion in their locked transaction. The adapter does not implement the later clinical workflows.
- Current scoped assignments replace the old doctor-row HMS permission hook. Multiple memberships require deliberate selection. Neither an owner nor general administrator bypasses branch/module scope. Global search, shared navigation and notification destinations use the same workspace vocabulary.
- The global route guard covers all registered route patterns (1,169 at the latest source checkpoint) before children mount. Unmapped legacy areas stay contained; later R4 screens remain previews rather than being called functional. New account routes also remain inside the production preview boundary until hosted release gates pass.

## Evidence and installed source

- `src/features/profiles/*test*`, `src/features/accounts/MfaPanel.test.tsx`, `src/features/accounts/HmsSession.test.tsx`, `src/features/access/authority.database.test.ts`, route/guard/navigation tests.
- Six native local Auth/Storage/PostgREST/PostgreSQL scenarios: `docs/release/professional-local-result.json`. Real local TOTP enrollment/challenge, actual profile gateway, private object storage, factor removal and stale-token denial passed; three accounts and one object cleaned.
- Profile, reviewer, authenticator and wallet mobile visual review at 390×844: zero axe violations/incomplete checks and no overflow. Detailed artifacts remain in the canonical handover work folder `r1-r3-local-2026-11-05`. Visual fixtures are labelled fictional; native evidence is separate.
- **Immutable installed candidates**: `phase1-professional-access.sql`, `phase1-operation-authority.sql`, and forward-only `phase1-scoped-authority-lifecycle.sql`. `local_verification.professional_install` pins their exact fingerprints. Do not edit/replay them or reset the local database. New changes need a reviewed forward update.
- Local TOTP was enabled by bounded maintenance of the existing Auth service, preserving its image, database, volumes and all candidate fingerprints. The local configuration records this; no hosted setting or subscription changed.

## Limits and remaining production work

The owning company must approve reviewers, credential standards, MFA/recovery policy, staff assignments and document-retention/deletion rules. The 30-day receipt lifetime is a local candidate policy, not a declaration of the company's retention obligations. Upload-orphan cleanup scheduling and production object-store deployment require further operational work. Existing professional grants are not imported automatically. Public discovery must be reconciled with the real directory before promotion. Hosted API/storage authorization, provider deployment, actual reviewer operations, migration/recovery and customer acceptance remain open. No real document, registration, credential or patient record was used.
