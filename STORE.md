# Ayuzee V2 Store

Run `npm run dev` from the V2 directory and open [the local Store](http://localhost:5173/store). Browse the development catalogue from the Ayuzee home page or directly at `/store`. The synthetic catalogue comes from the dedicated Ayuzee V2 Supabase project. Checkout is disabled in its current configuration.

## Architecture

```mermaid
erDiagram
  AUTH_ACCOUNT ||--o| STORE_CUSTOMER : activates
  STORE_CUSTOMER ||--o{ CART_ITEM : owns
  STORE_CUSTOMER ||--o{ STORE_ORDER : places
  PRODUCT ||--|{ SKU : defines
  SKU ||--o{ BATCH : stocks
  STORE_ORDER ||--|{ ORDER_ITEM : freezes
  ORDER_ITEM ||--o{ ALLOCATION : reserves
  BATCH ||--o{ ALLOCATION : supplies
  STORE_ORDER ||--o{ PAYMENT_ATTEMPT : receives
  PAYMENT_ATTEMPT ||--o{ CAPTURE : settles
  CAPTURE ||--o{ PAYMENT_EVENT : records
```

All commerce tables use the `private.phase3_store_` prefix. Client entry points under `public.phase3_store_` return projected data and verify the current account and scope on the server.

| Data | Storage and ownership |
| --- | --- |
| Identity and profile | Supabase Auth owns sign-in. The Store customer record binds one shopping profile to the verified Auth identity. Activation grants no clinical role. Existing account and MFA components serve both experiences. |
| Cart, merge and wishlist | Cart quantities and wishlist entries are indexed by customer and variant. The guest cart holds SKU IDs and quantities in browser storage. An idempotent, ownership-checked merge revalidates the catalogue, adjusts quantities, and clears the local guest cart after authoritative success. |
| Delivery | Customers own address records. The checkout policies and delivery rules require operator setup. Orders retain the address snapshot used for the accepted quote. |
| Catalogue | Products carry review, publication, and purchase eligibility. Variants carry SKU, pack size, price in paise and ordering constraints. Warehouses and batches track status, quantity and expiry. |
| Inventory | Current sellable stock is the unreserved, uncommitted quantity in eligible batches. Allocation chooses the first eligible expiry, with stable tie-breakers. Immutable movements record receipts, holds, releases, adjustments, and commitments. |
| Orders | The order records the owner, quote and idempotency key, totals, expiry and status. Items freeze the reviewed commercial data. Allocations link each order item to its source batches. Order history records state changes. |
| Payments | Attempts bind an immutable amount and a provider reference to a Store order. Captures and webhook events have unique upstream references. The customer payment projection uses an Ayuzee reference. Clinical billing uses separate records. |
| Prescription shopping | A scoped lookup finds the signed-in patient's released prescriptions and explicit mappings to restricted SKUs. The projection omits care notes and other patients' information. Mapped products can be reviewed. Purchase remains disabled pending approved verification and dispensing. |

### Roles and boundaries

| Actor | Access |
| --- | --- |
| Guest | Published catalogue and local cart |
| Store customer | Their profile, cart, wishlist, addresses, orders and Store payments |
| Patient | Their Store data plus scoped prescription options when authorized for patient care |
| Doctor or therapist | Personal Store data and independently authorized clinical workspaces and earnings |
| Catalogue administrator | Product, SKU, warehouse and stock operations under a verified TOTP session |
| Orders administrator | Order overview under a verified TOTP session |
| Payment integration | Service-only registration and verified capture for matched Store orders |

### Inventory and payments

```mermaid
stateDiagram-v2
  [*] --> PendingPayment: Quote accepted and stock held
  PendingPayment --> Confirmed: Exact verified capture and valid allocation
  PendingPayment --> Expired: Hold expired and stock released
  PendingPayment --> Cancelled: Hold cancelled and stock released
  PendingPayment --> ReviewRequired: Verified mismatch or allocation failure
  Expired --> ReviewRequired: Late verified capture
  Cancelled --> ReviewRequired: Late verified capture
```

Batch allocations transition from held to committed or released. Capture and commitment share one database transaction. A replay returns the previously recorded outcome. A second distinct capture is recorded for review, including after confirmation. Late captures enter review and have no automatic reallocation, shipment or refund. Refund eligibility, partial refunds, financial reconciliation, authorization and settlement remain open policy and implementation work. Orders can be cancelled through the scoped database operation. Provider cancellation and automatic expiry scheduling still need operational integration.

The supplier contract remains a future boundary. An approved supplier interface may present catalogue proposals and provenance for an authenticated supplier identity. Verified receipt into an Ayuzee warehouse creates stock through the Store movement operations. Supplier submissions have no direct write access to publication, sellable quantities, patient data or payment records.

## Implementation and configuration

- `src/home/` exposes the Store from the public site. `src/store/` contains the separate responsive storefront, search and filtering, quick view, product details, guest and account cart flows, wishlist, delivery addresses, order and payment views, and scoped administration.
- `src/auth/` and the shared theme control provide identity, verified sessions, MFA and light/dark mode across the Store and Healthcare.
- `supabase/migrations/` contains the Store foundation, prescription links, payment state, lock-order fix and the test-reservation guard. The lock-order migration filename matches the applied V2 development version. The test-reservation guard is a local migration candidate.
- `supabase/fixtures/store_preview.sql` is a separate opt-in synthetic catalogue. It requires the V2 test doctor fixture and disabled checkout.
- `supabase/functions/store-test-payments/` prepares or resumes a hosted Razorpay test Payment Link only after the customer-scoped Store reservation succeeds. It uses the Store order UUID and a V2 prefix as the provider's unique reference. The provider receives amount, currency and an opaque reference. The handler validates raw-body signatures and independently retrieves both link and payment records before sending a capture to the database.
- Sandbox activation requires the dedicated V2 project, the test-reservation migration, a signed-off synthetic delivery rule and hold duration, a Razorpay test account and webhook, and secure server-side test secrets. Configure `AYUZEE_STORE_TEST_PAYMENTS`, `AYUZEE_STORE_TEST_ORIGIN`, `RAZORPAY_TEST_KEY_ID`, `RAZORPAY_TEST_KEY_SECRET` and `RAZORPAY_TEST_WEBHOOK_SECRET` in the Edge Function environment. Supabase supplies the project URL and keys. Choose one loopback app origin and keep it stable while test links are outstanding. Keep the browser flag `VITE_STORE_TEST_PAYMENTS` off until that sandbox is available. The test reservation rolls back below ₹1 or with a hold configured below 16 minutes. The provider requires more than 15 minutes remaining to create a new link.
- The Edge Function source is local. Deployment of the function, provider webhook setup, test delivery configuration and any test charge are separate verification work. Final release also requires approved catalogue data, dispensing policy, tax and delivery rules, fulfilment and shipment operations, payment reconciliation and refund procedures.

[Razorpay Payment Links API](https://razorpay.com/docs/api/payments/payment-links/create-standard) · [Razorpay webhook verification](https://razorpay.com/docs/webhooks/validate-test) · [Supabase function configuration](https://supabase.com/docs/guides/functions/function-configuration)

## Verification

| Area | Evidence |
| --- | --- |
| JavaScript and build | 62 tests passed. TypeScript, the Vite build and `git diff --check` passed. Vite emitted dependency-level directive warnings. The V2 project has no configured lint script. |
| SQL | Applied migrations were checked on the dedicated V2 project, with rollback-only Store tests run there before preview fixtures were installed. A fresh isolated PGlite database also applied all migrations and passed database suites for foundation, practitioners and Store. |
| Stock | SQL tests cover reservation, release, exact commitment, late capture, idempotency and blocked restricted products. The native two-session last-unit race remains unexecuted here because a disposable native server was unavailable. |
| Gateway | Local HTTP mocks exercise the backend order calculation, ownership, test-mode gate, link recovery after a timeout, signature validation, canonical capture checks and stable replay keys. A real Razorpay sandbox transaction and return page are pending. |
| Guest and customer browser | Guest browsing, cart drawer and merge, sign-in, account, wishlist, delivery address, checkout-disabled feedback and order history verified against V2. A test customer opening a nonexistent order with a paid status in the return URL saw an unavailable order and no confirmation. |
| Healthcare browser | Actual V2 patient, doctor and therapist sessions verified Store navigation while preserving access to their account-specific workspaces. Prescription shopping was verified in its authorized empty state. |
| Responsive and accessibility | Tested the catalogue layout on desktop, 834 px tablet and 390 px phone widths. Checked selectors, theme toggle, actionable labels and common empty states. A full keyboard and screen-reader audit remains pending. |
| Administration | SQL verified role and TOTP checks. Authenticated admin browser acceptance and inventory evidence remain pending. |

[Browser screenshot set](https://chatgpt.com/library?file_id=libfile_7295032aa8c88191900c9c4959e6a417&account_id=personal)

## Cart experience and prescription preview

The previous add action changed the header count and left customers to open the cart themselves. The drawer sent customers to the full cart before checkout. The new drawer opens after a successful addition, highlights the affected item, and keeps the estimated total and checkout action visible while the item list scrolls. The full cart uses the same item rows, quantity controls and pricing calculation.

- `src/store/StoreCart.tsx` and `src/store/cart.css` contain the drawer, shared line items, estimated pricing, and full cart page. Existing catalogue image paths supply thumbnails when available. The sample products without imagery use the package icon.
- `src/store/StoreApp.tsx`, `guest-cart.ts` and `data.ts` coordinate cart writes and use the existing Store RPCs. Guest merge keys identify snapshots. A rejected update keeps the last valid quantities and shows feedback. Cart estimates use integer minor units and show delivery as calculated at checkout.
- `src/store/cart-navigation.ts`, `src/App.tsx` and `StoreShopping.tsx` preserve a validated Store return route through cart, checkout and sign-in. The cart can close in place over the catalogue or quick view. Checkout discards a quote when the underlying cart changes.
- `supabase/fixtures/store_prescription_preview.sql` is a guarded, repeatable fixture for the V2 development project. It gives the synthetic patient one released prescription mapped to Sample botanical formulation, 30 tablets. It creates a private synthetic care record and leaves the prescription-required SKU blocked for purchase.

Browser verification covered first and repeated additions, quantity and total changes, the empty cart, failed stock validation, the expanded summary, full-cart and checkout navigation, guest cart merge, refresh persistence, Escape and restored focus, and background scroll lock. Desktop, an 834 px tablet and a 390 × 620 px phone viewport were inspected, with desktop screenshots in both themes. The Store-only test account reached checkout without a care role and had no access to the patient's prescription. The test patient reached the exact restricted variant from the dashboard's Prescribed medicines link.

65 tests passed, along with TypeScript, the Vite build and `git diff --check`. The local SQL harness ran the three suites and applied the prescription fixture twice. V2 has no lint command configured. Hosted payment and dispensing remain outside this preview.

[Cart and prescription browser screenshots](https://chatgpt.com/library?file_id=libfile_e205045823948191888b2468d3f89beb&account_id=personal)
