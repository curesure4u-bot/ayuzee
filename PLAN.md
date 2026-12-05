# Ayuzee V2 · first increment

Target build date **15 December 2026 (IST)**. This increment establishes the public front door and account entry so later feature prompts can build on a stable foundation.

Run the current review locally and use the dedicated Ayuzee V2 Supabase project for sign-in. [DESIGN.md](DESIGN.md) carries the HMS interface rules into this and later increments.

## Product and release order

| Order | Increment | Acceptance |
| --- | --- | --- |
| 1 | Public homepage, role picker and sign-in | Patient reviews open the page, followed by the introduction, five aggregate metrics, patient and doctor journeys, and role-specific entry. Keyboard and mobile navigation work. A workspace requires confirmed identity and an effective account grant. |
| 2 | Doctors | Approved public profiles and the first doctor workflow are accepted against the V2 appointment and catalogue contracts. Patient-facing discovery and professional tools have separate permissions. |
| 3 | Therapies | Confirm therapy discovery, appointment handoff, and therapist role/assignment rules before enabling transactions. |
| 4 | Medicine | Confirm catalog and ordering scope, then verify stock, checkout and fulfilment against the dedicated V2 environment. |
| 5 | Courses | Confirm catalog and student access before enabling restricted learning content. |
| 6 | Release verification | Exercise real staging accounts, verify production schema compatibility and provider settings, and agree the cutover and rollback with the project owner. |

Later increments follow Sai's prompts. Dates and release scope depend on the acceptance of each workflow.

## Stack

- React 18 and TypeScript preserve familiarity with the existing project. Vite builds the standalone browser app and React Router supplies explicit routes for public and signed-in screens.
- Plain CSS keeps design tokens and breakpoints inspectable. Lucide provides consistent icons.
- Supabase Auth and Postgres remain the identity and data boundary. V2 uses its dedicated Supabase project and effective-role API. See [the database foundation](supabase/README.md). Future modules use server-enforced RLS or reviewed commands for private records and writes.
- Netlify remains the hosting provider. Build the standalone app from this directory. Use the existing team-protected Netlify preview setup for acceptance and keep its Supabase settings scoped to staging.
- Keep existing code and Git history in the parent checkout for reference. Build and run V2 from this directory.

## First increment decisions

The six public portals are Patient, Doctor, Therapist, Student, Service provider, and Venue owner. Administrators get a separate staff entry. Other recognized roles, including Manufacturer and delegated administrators, appear only when the account is granted that workspace. Hospital staff memberships have a separate branch-scoped authority and will be integrated with the first applicable HMS workflow.

The role picked before sign-in is an intended destination. Supabase verifies identity and supplies allowed roles. A mismatch takes the user to their actual workspaces. Administrative workspaces require an existing verified TOTP factor. Public sign-up, account recovery, professional onboarding and clinical operations are outside this increment.

The homepage shows an empty review state and unpublished metrics until approved material and public aggregate values are available. Product sales needs a decision on units versus completed net sales.

The dedicated V2 project preserves the effective-role RPC contract. Any future production cutover needs a separate migration and authorization plan.
