# Ayuzee HMS first-release scope

Target production build date is **15 December 2026 (IST)**. This is the proposed first-release cut for owner sign-off. It starts with a branch-scoped outpatient journey. Inpatient and other operational modules still need separate acceptance where the launch sites require them.

| Workflow | Required behavior | Release evidence |
| --- | --- | --- |
| Staff access and branch scope | Assigned staff enter the correct branch and see their permitted workspace. Branch changes clear the previous schedule and patient context. | Staff invitation, revocation, direct-route checks and cross-branch denial through the real backend. |
| Reception and registration | Find the right patient by name or record number, flag potential duplicates, register with approved fields and record applicable consent. | Confirmed patient identifiers, validated duplicate handling, consent audit and role-scoped searches. |
| Scheduling and arrivals | View provider availability, book or reschedule, check in or cancel, and hand off the arrival to OPD. | Slot collision, repeated requests, lost responses, expired slots and cross-branch cases pass. Rescheduling must leave the existing appointment intact if the replacement fails. |
| OPD and prescriptions | Work the assigned visit queue, record observations, and sign and retrieve versioned prescriptions. | Clinical sign-off and independent testing for patient/case ownership, signer identity, revisions and read-only signed versions. |
| Outpatient billing | Itemize charges, record an approved payment mode, reconcile payment status and issue an authorized receipt. | Finance owner approves charges and corrections. Tests distinguish unpaid invoices and confirmed payments. |
| Pharmacy and stock | When the clinic dispenses in-house, fulfil a signed prescription, record stock movement and retain traceability for returns. | Tests cover partial fills, duplicates, insufficient stock, approved substitutions and reversals. |

**Launch-site decisions.** Confirm whether admission and beds, nursing, lab, in-house pharmacy, and therapy are required on day one. Each enabled area needs an assigned owner, verified permissions and end-to-end acceptance. Payroll, AI, messaging, device integrations and ABDM remain separately scoped.

**UI acceptance.** Each job starts in its role workspace. Use branch context on record screens, consistent status names, a single primary action, clear feedback after persistence, confirmation for consequential changes, useful empty/error/retry states, and fully keyboard-operable forms. Verify both narrow mobile and desktop widths using the journeys above.

**Current implementation.** The local staging app links to `/hms/reception`. The reception review screen uses fictional, session-only data and supports branch/date/status filtering, patient lookup by name or record number, booking, check-in, and cancellation. The isolated SQL candidate covers selected appointment writes. Real workspace/branch and patient lookup, availability, OPD handoff, rescheduling and hosted verification remain open.
