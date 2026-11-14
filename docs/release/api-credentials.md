# Ayuzee API credentials

The public hosting smoke check uses the existing Netlify deployment. No new provider key is needed for that check. Configure credentials when the corresponding integration is ready to be enabled.

## Core backend and commerce

| Feature | What to obtain | Where it belongs |
| --- | --- | --- |
| Supabase browser access | Project URL and publishable key for each environment. Netlify already has the production pair. | `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the matching Netlify build context. |
| Privileged Supabase jobs | The environment's server credential. Supabase Edge Functions already reference the platform-injected `SUPABASE_SERVICE_ROLE_KEY`. Legacy Netlify workers read `SUPABASE_SERVICE_KEY` if enabled. | Server runtime only. Check compatibility before moving a legacy worker to a new Supabase secret key. |
| Signup and password recovery | Company sender address, SMTP host and port, and the provider's SMTP username and password or token. | Supabase Auth SMTP settings. The Lovable email hook is a separate integration if selected. |
| Payments and refunds | Razorpay test key ID and secret, test merchant account and a separate test webhook signing secret. Obtain a separate live set for a later approved launch. | Publishable checkout key ID in `VITE_RAZORPAY_KEY_ID`. The legacy functions read server-side `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. The reviewed payment service also requires the webhook secret. |
| Shipping | Sandbox account and API credential for the selected courier. Obtain webhook signing details if the selected integration uses them. | Server runtime. The current courier candidate uses a fictional provider and has no live adapter or final environment variable name. Legacy route names refer to Delhivery. |

## Optional or deferred features

| Feature | Credential or configuration |
| --- | --- |
| AI assistant and clinical AI | `GEMINI_API_KEY` for Gemini, `ANTHROPIC_API_KEY` for Claude, or `LOVABLE_API_KEY` for the relevant Lovable paths. An OpenAI key is needed only if the OpenAI integration is selected and moved behind a server endpoint. |
| Telegram | `TELEGRAM_BOT_TOKEN` for the selected bot. Keep it server-side and configure webhook authentication when enabling the bot. |
| WhatsApp | Pick the server integration first. Interakt uses `INTERAKT_API_KEY`. Meta Cloud API uses a server access token, phone number ID and a webhook verification token. Older code has Gupshup and other variants. |
| Internal webhooks and scheduled jobs | Generate a separate `INTERNAL_WEBHOOK_SECRET` for the authorized jobs that use it. |
| Health ID integration | `ABDM_CLIENT_ID` and `ABDM_CLIENT_SECRET` for the approved ABDM environment. |
| Error monitoring | `VITE_SENTRY_DSN`, a public DSN for the selected Sentry project. |
| Analytics | GA4 measurement ID and, if enabled, PostHog project key. The checkout already has a GA4 measurement ID. |
| Image uploads | Cloudinary cloud name and upload preset if the Cloudinary upload flow is selected. These are public configuration values. |
| Maps | Restricted browser key `VITE_GOOGLE_MAPS_API_KEY` if embedded maps are enabled. |
| Web push | Firebase web app configuration and public VAPID key, plus server credentials for sending. The current browser integration contains a placeholder for push registration. |
| SEO automation | `SEMRUSH_API_KEY` if enabling the backlink refresh integration. |

Keep secrets in Supabase or Netlify server configuration or in the company password manager. Legacy instructions reference `VITE_OPENAI_API_KEY`, `VITE_WHATSAPP_API_KEY` and `VITE_GEMINI_API_KEY`. Supplying private values under those names would expose them in the browser build, and the Netlify release gate rejects them.
