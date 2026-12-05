# Ayuzee V2

Standalone React and TypeScript app for the Ayuzee homepage, account entry, and patient and practitioner workspaces. See [PLAN.md](PLAN.md) for the product plan and [DESIGN.md](DESIGN.md) for the project-wide HMS interface rules.

## Local development

Use Node 22.19 or later within Node 22. Run these commands from the checkout root.

```sh
npm ci
npm run dev
npm test
npm run build
```

The homepage runs without backend configuration. To exercise sign-in locally, use the dedicated Ayuzee V2 URL and its publishable key in `.env.local`. V2 checks the project's exact origin and key type. Use synthetic V2 accounts for testing. See [the database foundation](supabase/README.md) for development account provisioning. Without valid settings, the sign-in screens render with account actions disabled.

## Account contract

The form signs in with Supabase Auth, then verifies the session and calls the V2 `account_effective_roles()` function. V2 matches the projection owner and only offers recognized workspace grants. Signed-in users can switch between their verified workspaces. Existing verified TOTP is required for administrator workspaces and supported on other accounts.

The patient entry sends authorized patients to `/workspace/patient`. The portal reads patient-scoped records from V2 Supabase and opens doctor discovery from **Book appointment**. Slot selection, booking confirmation, and checkout are later workflow increments.

The doctor and therapist entries open `/workspace/doctor` and `/workspace/therapist`. Their dashboards show assigned records for verified practitioners. Appointment, session, and programme details are available for review. Clinical documentation, programme changes, and practitioner settlements are later workflow increments.

When adding a module, verify the appropriate Supabase RLS policies or server commands and hospital/branch scopes in the V2 project. The browser workspace check is navigation logic. The backend must enforce permissions separately.

## Ayuzee Store

Open `/store` to review the catalogue and shopping workflows. See [the Store guide](STORE.md) for its data model, test evidence and sandbox configuration.

## Central administration

The dedicated local admin entry is `/admin/login`. See [Central administration](ADMIN.md) for access requirements, Store integration and rollout status.

## Netlify

The [Ayuzee V2 staging project](https://app.netlify.com/projects/ayuzee-v2-staging) requires Ayuzee team sign-in on every deploy. Connect it to `curesure4u-bot/ayuzee` and select `ayuzee-v2` as this project's deploy branch. The repository root is the base directory and `dist` is the publish directory. The build checks the Netlify project ID, Git branch and dedicated V2 Supabase URL before compiling. Its browser build uses the V2 publishable key and has Store test payments disabled.

Use the staging `netlify.app` hostname. The dedicated admin origin and its MFA acceptance follow the [admin rollout](ADMIN.md). Verify the staging home page, a deep-link refresh, a synthetic V2 sign-in and a signed-out visitor denial before wider testing. Keep V1 production on its existing Netlify project, hostname and database throughout staging.
