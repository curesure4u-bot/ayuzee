# Ayuzee V2 central administration

The dedicated Operations workspace is the administrative entry point. Run `npm run dev` in `v2` and use `/admin/login` on the loopback Vite origin. Local admin data requires the two Phase 4 migrations on the V2 test database, a server-side V2 service credential, and an active synthetic administrative account with enrolled TOTP. A customer or practitioner grant alone provides no administrative access.

| Surface | Local implementation |
| --- | --- |
| Public application | Six public roles. The former admin login, workspace shortcuts, and standalone Store admin entry no longer grant entry to an administrative screen. The public production bundle omits the dedicated admin application. |
| Central workspace | Scoped operational metrics, queues and practitioner reviews. Existing Store product, inventory and order controls share this workspace and retain their existing role rules. |
| Practitioner reviews | Verified sources supply available checklist information. Reviewers can record corrections on a submitted application. The update checks the application revision and appends an audit event in one transaction. |
| Approval and applicant delivery | Approval stays disabled. Independent verification evidence, secure document viewing, applicant notification and resubmission, lifecycle and activation still need implementation. |
| Broader operations | User-management actions, pricing approvals, clinical oversight, reporting, operational settings and unified financial administration are separate Phase 4 work. |

## Access and existing entry points

- The admin origin gate requires a signed Cloudflare Access application token for the expected issuer, audience and admin host. It matches the allowlisted Cloudflare email to the confirmed Supabase Auth email before a privileged API call. Browser-supplied actor IDs are ignored.
- The gateway verifies Supabase Auth and checks JWT assurance and TOTP. The database independently checks the live Supabase session, its verified factor and active roles. The two installed V2 migrations grant the new administrative RPCs to the service role only. The old Store browser permissions are retired separately by `supabase/cutover/phase4_retire_legacy_store_admin.sql` after hosted acceptance.
- `/login/admin` falls through the public sign-in role guard. `/workspace/admin` and specialist admin aliases fall through the public workspace guard. `/store/admin` falls through the unavailable Store page. The role collection remains available to existing security checks.
- The standalone `dist-admin` application, even its static files, belongs on a dedicated origin governed by the bundled Edge Function. The local Vite exception checks the loopback client and host and still requires Supabase authentication and authorization for data.

## Dedicated hosting preparation

The configuration in `netlify.admin.toml` is a candidate for the separate administrative site. Apply it to the admin site with this branch's root as its working directory. `npm run build:admin` generates `dist-admin/` and the bundled gate in `.admin-edge/`. The latter stays outside the static publish directory. The V2 HMS staging site builds with `netlify.toml`.

For a future approved V2 staging rollout, set `ADMIN_ORIGIN`, `ADMIN_ACCESS_ISSUER`, `ADMIN_ACCESS_AUDIENCE` and `ADMIN_ALLOWED_EMAILS` on the admin site. Use the Cloudflare team origin and the audience of the self-hosted admin Access application. Configure the same approved emails in the Cloudflare Access policy and the application allowlist. Set the V2 Supabase URL and publishable key for the admin build and server, and the V2 service-role key in the server environment. Keep the service key outside the client build and repository. The current code pins the development project. A live project needs a separate approved configuration.

Before enabling staff traffic, test the intended hostname, direct Netlify and deployment aliases, private assets, same-origin API, missing and invalid Access tokens, matched and mismatched account identities, expired or revoked sessions, and a legitimate TOTP administrator. Check that PostgREST denies direct browser calls to the new admin RPCs. Run the separate Store permissions cutover only after a real administrator verifies the replacement gateway on staging, then confirm the retired RPCs deny browser calls as well.

[Cloudflare Access token validation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) · [Netlify Edge Functions configuration](https://docs.netlify.com/build/edge-functions/optional-configuration/)

## Verification

The public and dedicated admin builds completed. The local browser reached the dedicated sign-in, rejected a normal Store account, and showed that the old public entry paths no longer provide admin access. The gateway suite exercised token, origin, identity binding, owner project and MFA checks with signed synthetic tokens. The local SQL suites covered role scope, revoked browser grants, TOTP-backed sessions, audited Store and review operations and stale decisions. Hosted administrator MFA, actual Cloudflare Access and deployment aliases still require staging verification.
