# Ayuzee V2

This repository branch owns the standalone application on `ayuzee-v2`. Start with PLAN.md for scope, DESIGN.md for the shared HMS interface rules, and README.md to run it. Add new V2 feature slices in this branch.

Use the dedicated Ayuzee V2 Supabase project (abodohnwfcfpduvnighr) and the `ayuzee-v2-staging` Netlify project for hosted acceptance with synthetic accounts. V1 production and its database belong to a separate release workflow. Preserve validated account roles and keep hospital scope independent of global roles. Server-side checks own private data access and writes. Never grant authority from a selected role, a URL or profile metadata.

Use semantic controls, visible focus, readable text and accessible loading/error states. Test changed behavior from its normal entry points and report local, hosted and production evidence separately.
