# Ayuzee hosting checkpoint · 13 November 2026

See the [14 November staged backend verification](hosted-staging-2026-11-14.md) for the current Supabase staging status and hosted results.

## Verified environment

| Item | Observed |
| --- | --- |
| Netlify | Ayuzee team, project `moonlit-centaur-b93ace`, site ID `6af44673-e458-4121-8a06-33ef58ea0a83` |
| Public site | [ayuzee.com](https://ayuzee.com/) |
| Current deploy | [Ready production deploy](https://app.netlify.com/projects/moonlit-centaur-b93ace/deploys/6af332e09e7f0e30f3b0a906), published 10 November 2026, labeled `main`, CLI source, no commit reference |
| Netlify publishing | The signed-in dashboard reports auto publishing on, last deploy from CLI, and **Current repository: Not linked**. Git continuous deployment is inactive for this project. Lovable's publishing configuration remains unverified. |
| Non-production site access | Netlify team login required. No non-production deploy appeared among the five most recent deployments. |
| Functions on current deploy | `gemini-proxy`, `telegram-send`, `telegram-webhook`, `whatsapp-send` and `whatsapp-task-webhook` in `us-east-1`. Hosted function behavior was not exercised. |
| Supabase | Active Ayuzee project `gsjkrmrumlxakcecpfiz` in `ap-northeast-1`. The branch inventory returned only the default `main` environment. |
| GitHub | `curesure4u-bot/ayuzee`; verified remote `Sai-Branch` at `ac40232c5863136564b92ba58648a33b6d36b070` before this work. |

The read-only Supabase catalogue check found the existing `get_account_onboarding` RPC. It found no `account_effective_roles`, `professional_portal`, `community_portal`, `community_portal_worker`, `commerce_catalog`, `commerce_checkout`, `commerce_payment`, `commerce_fulfilment` or `commerce_resolution` RPC with the candidate signatures. This check read routine metadata only.

Netlify now has `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the production build scope. The build entrypoint checks that production targets the verified project. Preview builds require an explicit, different staging project and reject the known server-only provider variables when present in the build environment. This source check runs after Netlify injects build variables and cannot enforce dashboard scope or protect a build that bypasses the entrypoint.

The signed-in dashboard supersedes the earlier environment inventory. `SUPABASE_SERVICE_KEY` is a secret in the production Functions scope only. `TELEGRAM_BOT_TOKEN` is a production-only secret with Builds, Functions and Runtime scopes. Netlify disabled its scope controls in the editor. `GEMINI_API_KEY` has one value for all scopes and deploy contexts and is unmarked as a secret. Automatic approval review rejected saving a proposed production Functions-only secret configuration for Gemini because the change could affect preview builds and required specific authorization. The editor was closed and the saved setting was verified. Credential values were omitted from the evidence.

The live catalog reports 20 applied migrations, 430 public tables with RLS enabled and 21 public views. Both onboarding RPCs deny anonymous execution and allow authenticated execution. The sole Storage bucket is public, with no private bucket for professional documents. Seven Supabase Edge Functions are active, six with gateway JWT verification disabled. Function-level authorization requires separate evidence. Current security advisor results contain zero errors and warnings that remain open for review.

Supabase lists one project, on the Free plan. Hosted branching requires Pro. A separate Free staging project is a possible route if the organization has a slot and Sai authorizes replacing the local-only staging constraint for hosted acceptance. [Supabase deployment guide](https://supabase.com/docs/guides/deployment) · [Free project limits](https://supabase.com/docs/guides/platform/billing-on-supabase)

## Hosted acceptance still open

| Scope | Remaining verification |
| --- | --- |
| Accounts and roles | Establish a commit-traceable staging deploy, verify Lovable publishing controls and confirm hosted role, session and private-storage boundaries. The previous Auth dashboard review found custom SMTP and email confirmation disabled. Verify current Auth settings and use a company sender and a controlled mailbox for signup and recovery acceptance. The three earlier applied access/onboarding migrations remain recorded in Supabase history. |
| Community | Apply the reviewed community and profile candidates to isolated staging, then verify audience enforcement, directory, moderation, notification and responsive browser behavior against that environment. |
| Commerce | Verify the checkout/order migrations and isolated payment, shipping and refund provider configuration. Exercise replay, reconciliation and failure recovery with test-mode credentials and synthetic orders before release. |

This checkpoint involved dashboard and catalog inspection. Hosted criterion counts are unchanged. The requested Git commit and push are gated on Phase 1–3 completion.

## Source verification

The full local Netlify release sequence passed with a synthetic public key and a temporary output directory. It included six hosting tests, two function containment checks, 768 application tests, scoped release lint, TypeScript, the release ledger check, Vite compilation and the npm registry audit, which reported zero vulnerabilities. The synthetic key validated build configuration only.

## Public hosting smoke check

- The Netlify hostname served the homepage, About, Contact and Privacy Policy in the browser. The privacy-policy deep link survived a full reload. The homepage, privacy-policy page, robots file and XML sitemap returned HTTP 200 over trusted HTTPS. Plain HTTP redirected to HTTPS. No forms were submitted.
- The custom domain and its www alias resolved to the expected Netlify destinations. Netlify showed a Let's Encrypt certificate covering both names. The test network presented a Fortinet-issued certificate for both, and the browser rejected the chain. Custom-domain access still needs a check from a network without that interception.
- The live Netlify homepage sent HSTS, a content security policy, frame protection, MIME sniffing protection, referrer policy and permissions policy. Its content security policy allows inline scripts through `script-src 'unsafe-inline'`, which weakens protection against injected scripts. This review did not establish an injection vulnerability. Live HSTS is 31,536,000 seconds, compared with 63,072,000 in the checkout.
- The unlinked CLI deployment and broad Gemini credential scope described above remain hosting configuration findings. The live function behavior, authenticated journeys and provider integrations remain unverified. Provider API requests are on hold at Sai's direction. UI implementation follows backend completion.

## Hosting hardening in the checkout

- Removed inline executable scripts and the inline font load handler from the entry page. The configured GA4 ID is retained in a same-origin script. The duplicate placeholder GA4 and unconfigured PostHog snippets were removed. The content security policy now disallows inline JavaScript and limits embedding to the same origin.
- Extended the release gate to reject browser-prefixed server credentials for Gemini, Anthropic, Lovable, Interakt, Semrush and additional WhatsApp token names. The existing tests exercise credential rejection without echoing the supplied value.
- The full local release sequence passed with a synthetic public key. The built HTML and Netlify policy passed a static compatibility check. The published deploy still requires verification of the revised policy after an authorized release. The custom domain requires a network without Fortinet interception.
- The [credential inventory](api-credentials.md) identifies what to collect for hosted Auth, commerce and optional integrations. Hosted provider acceptance remains on hold.

## Remaining Phase 1–3 hosted checks

| Checks | Count | What is needed |
| --- | ---: | --- |
| P1.1 policy verification, P1.3 sessions, P1.5 role reconciliation and server/storage isolation | 4 | Isolated Supabase project, deployed account candidates and synthetic accounts. Preconfirmed test accounts can exercise session behavior independently of email delivery. |
| P1.2 signup email, P1.4 password recovery, P1.6 abuse controls and Auth journeys | 3 | Auth throttling configuration can be reviewed first. Full acceptance requires a configured company sender and a controlled test mailbox for actual delivery. |
| P2.1–P2.8 community | 8 | Hosted profile and community candidates, synthetic member and moderator accounts, and an agreed capacity target. Test in-app notifications and the delivery boundary with the staged implementation. Any optional external channel needs its own configuration if selected. |
| P3.1–P3.3 catalog, pricing and order reservations, P3.8 capacity | 4 | Staged catalog and checkout candidates, synthetic inventory, approved pricing rules and an agreed capacity target. The stock and order checks can use unpaid test orders. |
| P3.4–P3.5 payments and recovery, P3.7 refunds | 3 | Razorpay test account, test key pair and webhook signing secret. |
| P3.6 shipping | 1 | An approved courier sandbox and a real test-mode adapter. |

The hosted project inventory still exposes only production. The read-only catalog confirmed RLS is enabled on all 430 public tables, the onboarding routines deny anonymous execution, and the private Storage bucket and candidate account, community and commerce RPCs are absent. Legacy feed and commerce tables are present, so the hosted rollout needs schema reconciliation before installing candidates. The live Netlify deploy ID is unchanged and non-production visitor access requires team login.

The local community and commerce test suites passed, including the catalog and checkout contract tests. These results and the hosted metadata are prerequisites for the remaining tests. They leave the hosted ledger at 2/25 accepted for Phases 1–3.
