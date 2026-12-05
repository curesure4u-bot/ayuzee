# Ayuzee HMS interface standards

Use these standards on the public site, sign-in, role-specific workspaces, and future clinical and administrative screens. Extend the shared system when a workflow needs a new pattern. [Ayuzee V2 design brief](https://chatgpt.com/library?file_id=libfile_42354ba89adc8191baea12530c90b86f&account_id=personal)

## Visual system

- Define shared color, spacing, type, radius, elevation, interaction target, and motion tokens in `src/styles.css`. Prefer the existing components and tokens before adding variants.
- Use botanical green, sage, and warm off-white on the public site. Set marketing headlines in Manrope and account and operational text in Inter. Serve the Latin variable fonts locally with system fallbacks. [Inter license](public/licenses/Inter-OFL.txt) · [Manrope license](public/licenses/Manrope-OFL.txt)
- Use solid surfaces and restrained elevation for forms, alerts, and workspaces. Reserve frosted surfaces and edge highlights for floating public navigation and small public accents. Provide an opaque fallback for glass.
- Use the header’s one-click theme button to switch between Light and Dark. Show a sun in Light mode and a moon in Dark mode. Follow the device theme until the user chooses a mode. Store that choice in the browser and apply it before the UI loads. Use the dark palette’s own surface, focus, and status colors.
- Reserve green for verified success, blue for information, amber for attention, and red for failures or urgent alerts. Use explicit text and an appropriate icon when color carries meaning.
- Maintain readable type, visible focus, and a 44 CSS pixel target for primary interactive controls. Long labels should wrap on narrow screens.

## Motion and navigation

| Surface | Pattern |
| --- | --- |
| Public homepage | Use a framed photo hero, conditional review section, split introduction, ecosystem, feature grid, care journey, discovery, impact, trust, planned modules, six-role picker, FAQ, and footer. Keep the first heading and image immediately visible. Preserve the responsive disclosure menu and section links. |
| Review carousel | Render only when approved public reviews are supplied. Support horizontal swipe, manual controls, and optional rotation. Show a rating only when the published record supplies a valid one. Pause on hover or focus and respect hidden tabs and reduced motion. |
| Sign-in | A restrained entrance, a skeleton that matches the form while it loads, and local feedback while a request is pending. Show failure inline with guidance for the next action. |
| Workspaces | Present role-authorized navigation and a clearly named current workspace. Use stable layouts and immediate content for patient, clinical, billing, and administrative tasks. |
| Critical workflows | Direct feedback for validation and status changes. Present urgent warnings immediately and keep confirmation controls easy to reach. |

Centralize short interaction timing, standard transitions, and public reveals in the shared motion tokens. Animate opacity and transforms where practical. Use static transitions and skeletons for reduced motion. Avoid making data or controls wait for an animation.

## Content and healthcare states

- Use verified public metrics, reviews, ratings, and credentials. The homepage shows a capability summary until approved metrics are supplied. Omit the review section until approved public reviews are available.
- Distinguish initial loading, background refresh, empty results, permission denial, offline connectivity, and recoverable errors. Keep a paged table or form layout stable while loading. Where verified values are retained during refresh, identify the freshness of the information.
- Resolve the active patient and effective role before presenting private content. Clear previous patient context on a switch. Use server enforcement for grants, branch scope, reads, and writes.
- Show units, timestamps, status labels, and patient identifiers where the workflow needs them. Acknowledge consequential changes after confirmed server results. Keep draft, submitted, failed, and confirmed values distinct, and prevent duplicate consequential requests.
- Keep credentials and records out of development fixtures, analytics, URLs, and browser caches. Local approval uses the V2 frontend with the existing Supabase staging account connection.

## Verification

Use WCAG 2.2 AA as the accessibility target. Check keyboard order and focus restoration, accessible names, status announcements, contrast, reduced motion, and narrow layouts before accepting a screen. Test loading, denied, and failed states through the normal entry points. Use synthetic accounts for staging verification and report local, staging, and production evidence separately. Use Core Web Vitals as performance targets and record measured evidence when a browser run is available.

### Responsive layouts

- Start with a layout that reflows in a 320px window. Use the shared `site-width` container, `--content-width` for narrower screens such as account forms, and intrinsic tracks for cards. Let long labels wrap. Fix the component responsible for horizontal overflow.
- Keep one set of navigation links and adapt its presentation to the available width. Make the disclosure scrollable in short viewports and move focus to the visible control when the layout changes. Reserve safe-area space and let short windows scroll past the header.
- Use single-column credential forms with labeled inputs at least 16px, appropriate keyboard and autofill attributes, and reachable submit actions in the page flow. Add the decorative account image only when both width and height permit. Keep the workspace navigation above the content in narrow panes and beside it when there is room.
- Provide responsive photo sources and reserve their aspect ratios. Keep controls usable in both themes with touch and keyboard. Treat browsing-engine emulation, physical devices, and hosted sign-in as separate checks. [Responsive design brief](https://chatgpt.com/library?file_id=libfile_d6af1690cbc48191bcb350bd24cf6838&account_id=personal)

### V2 feature inventory

| Entry point | Existing capabilities to preserve |
| --- | --- |
| Homepage | Public product and care overview, conditional reviews and metrics, patient and doctor benefits, accessible ecosystem and journey controls, one six-role sign-in section, and responsive section navigation. |
| Account entry | Password sign-in, password visibility, MFA, loading and offline feedback, retry, signed-out redirect, and sign-in options. |
| Workspaces | Authorized role selection and overview, denial for mismatched role, status checks, and sign-out with retry. |
