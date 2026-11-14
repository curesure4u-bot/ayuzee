# Ayuzee hosted staging verification

Ayuzee Staging (`dlusjjncxgkwnafvrxbs`) is active in the existing Free Supabase organization. The staging migration installed a subset of the tested local schema with account, community, catalog and checkout contracts. It excluded production records, permissive fixture policies, fixture owner routines and deferred provider workers. The database has 29 public application tables and one private professional documents bucket. The installation verifies RLS and browser denial of worker execution.

| Check | Hosted evidence |
| --- | --- |
| P1.1 account, profile and doctor isolation | Anonymous effective roles and professional profile reads denied. A second signed-in account could not read the owner's profile. A patient could not open the professional review queue or execute the worker. The signup role request remained a patient grant. A rolled-back staging transaction verified that an unrelated authenticated role updated zero rows on a synthetic doctor record. |
| P1.3 sessions | Two synthetic identities signed in using hosted Auth. Refresh and logout succeeded. The old token could no longer read effective roles. Removing a support role also took effect for an active session without refreshing its token. |
| P1.5 roles and storage | A browser account could not upload directly to the private professional bucket. Full role and scope coverage, private document delivery and production assignment reconciliation remain open. |
| P2.1 and P2.2 professional profiles and discovery | Anonymous REST search returned only approved, opted-in profiles, excluding pending and suspended profiles. Field projection, filtering, ordered pagination and empty results passed. Professional workflow and frontend loading/error checks remain open. |
| P2.3 post isolation | Public, doctor and patient audiences, selected workspace, post ownership and raw-table restrictions passed over hosted Auth and PostgREST. |
| P2.4 interactions | Concurrent duplicate likes produced one like. Unauthorized like, comment and comment-delete requests were denied. The staging reply migration also verified that concurrent identical requests persisted one reply and one notification, changed retries were denied, and retry after deletion did not recreate the reply. The browser passes the same request ID on retry while the draft is open. |
| P2.5 moderation | Repeated votes persisted one selection. Report ownership, report deduplication, assigned moderator audience, actual TOTP, hide and the moderation audit record passed. |
| P2.6 in-app notifications | A reply persisted a notification for the intended recipient only. Read and dismiss persisted. Browser execution of privileged delivery and legacy writer routes was denied. External channels remain deferred. |
| P3.1 and P3.2 catalog and pricing | Hosted tests verified manufacturer submission, independent review and approved-only public visibility. Synthetic pricing correctly rejected client prices and totals. Real business pricing and release consumer reconciliation remain open. |
| P3.3 order and stock | Two buyers competed for one item. One unpaid order won. Retrying and recovering returned the same order. Foreign status access and direct paid-order insertion were denied, and owner release cancelled the order. |

Cleanup verification found zero Auth users, posts, reply receipts and notifications, and checkout disabled. No third-party providers were called. Community verification passed 41 application tests and 19 database contract tests, including the reply form's retry behavior.

The prepared Netlify draft package targets the isolated Supabase project. The signed-in dashboard exposes production deploy controls, and the CLI reports no authenticated session for a team-protected draft. The app needs a staging entry point for interactive acceptance of routes held behind the preview boundary. No Netlify upload occurred.

The latest checkout passed the full Netlify staging build gate with synthetic public configuration, including 769 application tests, TypeScript, scoped lint and an npm audit with zero findings.

Seven of the 16 provider-independent criteria passed. The remaining nine are tracked below, with completion steps in the [hosting handoff](hosting-checks-handoff.md). Seven provider-dependent criteria remain deferred.

| Open criterion | Verified so far | What prevents acceptance |
| --- | --- | --- |
| P1.5 deployed role reconciliation | Production has 36 role grants across 17 roles. Staging has the new role and scope tables. | Production lacks the effective-role API, staff assignment, scoped membership and professional application tables. The live grants need mapping to approved assignments and scopes before the deployed policy can be verified. |
| P1.5 backend and storage isolation | Staging denied a direct browser upload and confirmed session and role revocation. | Staging has no deployed document handler. Positive authorized file access and denial across all released roles, scopes and operations still need hosted evidence. |
| P2.1 professional approval and suspension | The staged directory excludes pending and suspended professionals. | The hosted document upload and download handlers are absent. Full submission, review, activation, suspension and file access through the deployed workflow are still unverified. |
| P2.2 doctor discovery | Staged PostgREST verified approved and opted-in profiles, safe fields, search, pagination and empty results. | The directory browser journey and error recovery need a working hosted staging entry point. |
| P2.7 community browser release | The community backend and local staging build passed. | The current build intercepts community routes with preview screens. Netlify CLI status also confirms there is no authenticated session for the team-protected draft upload. |
| P2.8 community capacity | Local workload and hosted functional checks passed. | The plan requires a confirmed hosted load target and resource budget. It has local targets, but no confirmed hosted workload. |
| P3.1 catalog release | Staging passed seller submission, independent review and approved-only publication. Staging denies browser writes to products and orders. | Production lacks the catalog and checkout RPCs and still grants table-level write privileges on legacy products and orders to both browser roles. RLS still governs effective access. The production grants and remaining consumers need reconciliation before release. |
| P3.2 price rules | Staging computed synthetic pricing on the server and rejected client-supplied totals and unit prices. | Production shipping charges, delivery coverage, tax treatment and any free-shipping threshold have no approved values in the release evidence. |
| P3.8 commerce capacity | Local tests and hosted last-item contention passed. | The plan requires a confirmed hosted traffic target and resource budget before a representative capacity run. |
