# HAI Vendor Booth Reservation Site

Booth reservation site for the Hmong Association, Inc. (Arkansas). Vendors pick a booth on a map, reserve it and pay a deposit or the full fee. Admins manage bookings.

**The people who maintain this after handoff are non-technical volunteers with no AI tools.** Every decision should make their job easier: fewer files to touch, clear error messages, tests that explain themselves, plain-language docs.

## Hard rules
1. **No build step, no frameworks, no npm.** Plain HTML, CSS and JavaScript that runs by opening the files on any static host. Third-party code goes in `vendor/` at a pinned version, never a CDN.
2. **Never hardcode event data.** Booths, booth types, prices, dates, venue and contact info come from the settings via the store layer (`store.getSettings()`). `event-settings.default.js` is only the starting template and demo seed.
3. **English and Hmong together.** Every user-facing string gets both translations in the same change.
4. **Never collect card data.** No card number, expiry or CVC inputs, ever, even in demo mode. Real payments use hosted checkout (Stripe Checkout / PayPal) confirmed server-side.
5. **Escape everything you render.** Use `escapeHtml` for any user- or database-supplied text placed into HTML.
6. **No secrets in the repo.** The Supabase publishable key is fine; service-role keys, payment secret keys and passwords are not.
7. **Tests pass before every commit:** `python3 run_tests.py`. New features get new tests in `tests.html`.
8. **`security-guard` reviews every PR** against `docs/SECURITY_CHECKLIST.md` before it is merged.

## Layout
- `index.html`, `app.js`, `styles.css`: public reservation site (its footer links to the admin sign-in). It redraws by itself when an owner publishes settings in another tab (`store.onSettingsChanged`, demo mode)
- `map-draw.js`: draws the booth map, landmarks and legend from the settings (`mapDraw.createMapSvg`, `mapDraw.legendItems`). Used by the public page, the map editor and the booth types preview, so the map looks the same everywhere. Booth colours come from each booth type's `color`; booth numbers are black or white, whichever reads better (`mapDraw.textColorFor`)
- `vendor/`: third-party files at a pinned version (Chart.js 4.4.9, loaded only on admin.html); see `vendor/README.md`, which lists each file's SHA-256 (checked by `run_tests.py`; update it when upgrading)
- `shared.js`: small helpers used by every page (`escapeHtml`, `makeEl`, `formatMoney`, `csvCell`, dates, language switching). Dates: `displayDay(value, lang)`, `displayDateTime(value, lang)`, `formatDateRange(dates, lang)`; Hmong dates are numbers (MM/DD/YYYY) because browsers do not know Hmong month names. Language buttons show the language they switch TO (`languageButtonText`)
- `admin.html` + `admin/`: admin pages, separate from the public site
  - `admin/i18n.js`: every admin text in English and Hmong
  - `admin/auth.js`: sign-in and admin accounts (demo: pretend accounts in the browser, sign-in kept in localStorage so new tabs work; live: Supabase Auth + `admins` table, token in sessionStorage). Roles `owner` (can add/remove admins) and `staff`
  - `admin/admin.js`: sign-in view, top bar, tabs (Bookings, Charts, Booth map, Booth types & prices, Event details, Admins), language; shared tools for the other admin files (`adminApp`). Settings editors save only their own part with `adminApp.saveSettingsPart(part, change)` (reads the latest settings, then `store.saveSettings`), and other tabs hear about it through `adminApp.onSettings(fn)`; `adminApp.showChecks(boxId, problems, warnings, options)` lists settings problems and warnings (`{ publish: true }` on the map tab says "publish" instead of "save"; `onBooth` turns booth numbers in warnings into buttons). `admin.html?next=receipt.html?...` (or `#tab`) returns there after signing in; nothing else is followed. Pages shown again with the Back button re-check who is signed in
  - `admin/admins.js`: Admins tab (owners only)
  - `admin/bookings.js`: Bookings tab: table with search, filters, sorting and totals (cards on phones); details panel (record cash/check payments, void payments, cancel/restore, edit contact and notes, payments and history); add walk-in bookings. Save buttons use `adminApp.whileSaving` (disabled while saving) and the store refuses overlapping changes to one booking (`busy`)
  - `admin/export.js`: "Export to Excel (CSV)" of the filtered bookings, payments CSV, and settings backup download/restore (restore: owners only, checked first; a backup that would break bookings is refused with the list)
  - `admin/charts.js`: Charts tab: summary cards and five Chart.js charts with a date range. Numbers come from the store's derived fields (`amountPaid`, `balanceDue`, payments not voided), so they equal the Bookings tab totals with status "All". Every chart has an aria-label and a "Show the numbers" table; charts print as images
  - `admin/booth-types.js`: Booth types & prices tab. Saving goes live at once (no draft), and the tab says so at the top. Owners add, edit, retire; the key is made from the English name and never changes; retiring is blocked while booths or any bookings (active or cancelled) use the type; price changes apply to new bookings only (each booking keeps its price)
  - `admin/map-editor.js`: Booth map tab (its own tab, separate from booth types: the map is a draft until Publish, and the tab says so at the top). Works on a draft with undo/redo (tooltips name Ctrl+Z / Ctrl+Y); Preview shows the draft like the public page; Publish saves (owners only); leaving the page with unpublished changes asks first (`beforeunload`; tests call `adminMapEditor.resetDraft()` before reloading). Zoom (+ / - / reset, up to 400%) and drag-to-pan on empty map; the resize square is 24px on screen (44px on touch screens) at any zoom. At 1024px+ the tools sit in a sticky column right of the map; narrower, the form scrolls into view after choosing a booth. "+ Add booth" places the booth in the visible part of the map, chooses it and makes it flash. Booths with an active booking can be moved but not retyped; booths with any booking (active or cancelled) cannot be deleted and keep their number. Needs 768px or wider (phones get a view-only map); staff only look
  - `admin/event-details.js`: Event details tab form (names, dates, venue, Google Maps link, contact); saving is live at once (said next to Save); the settings backup is on the same tab
  - `admin/receipt.js` + `receipt.html`: printable bilingual receipt (`receipt.html?booth=<id>`, signed-in admins only; DEMO watermark in demo mode; "Print / Save as PDF"). Also makes the receipt links on admin.html
  - `admin/admin.css`: admin page styles
- `site-config.js`: deployment settings (`demo`/`live` mode, Supabase address and publishable key, PayPal client ID)
- `event-settings.default.js`: event settings template (organizer name, event name, dates, venue, contact, booth types with prices and `color`, booth map, `landmarks` (tents, arrows, labels in English and Hmong), pre-reserved booths). Owners change these on the admin page; the saved copy goes through the store
- `store.js`: data layer. History entries keep an English `summary` plus `details`, so the admin page shows them in the chosen language. All bookings, settings and the history log go through `store` (demo: browser storage with `hai_demo_` keys and sample bookings with payment histories; live: Supabase). Booking rules (payments, voiding, balance due, cancel/restore, history entries) are written once there for both modes: payments are kept oldest first, voided payments stay listed but do not count, and a cancelled booking's balance due is 0. Live needs a database migration before admins use it (see `TODO(milestone-4)` in `store.js`). Settings are only saved through `store.saveSettings(settings, part)`, which checks that a signed-in owner is asking (fresh from `auth.js`), rebuilds the settings from known fields with `store.checkSettings` (problems block saving; older `colorClass` names become colours; map links must be Google Maps https links (`store.isGoogleMapsLink`); the contact email must look like an email) and logs which part (`map`, `types`, `event`) was saved. **Settings may never break a booking**, whoever saves them: `store.saveSettings` refuses (code `bookings_conflict`, `error.problems` like `booked_booth_removed`, `booked_booth_retyped`, `booked_type_removed`, shown in English and Hmong) settings that remove or renumber a booth with any booking (active or cancelled), retype a booth with an active booking, or remove a booth type any booking uses (`store.bookingConflicts`); pages check the same rules first for clearer messages. `store.restoreBooking` refuses if the booth is gone (`booth_gone`), its type is gone or changed (`booth_type_gone`) or it is taken. `store.settingsWarnings(settings)` lists plain-language warnings (overlapping booths, booths outside the map, no bookable booths, missing Hmong names, look-alike colours, sample event name...) that never block saving. Every payment has a stable `id` (older payments get one worked out from their details); `store.voidPayment(bookingId, paymentId, reason)` voids by id. "Recorded by" and history users come from the signed-in admin (or "website"), never from the caller. Live mode keeps vendors' personal details only in memory; its localStorage copy lists taken booths only
- `payments.js`: payment layer. Demo mode shows pretend "PayPal (demo)" / "Card (demo)" buttons; live mode loads the PayPal SDK only when needed. No card fields ever
- `hmong.html` + `lang-redirect.js`: old Hmong address, now redirects to `index.html?lang=hm` (the language comes from `?lang=hm`, the toggle, or the remembered choice)
- `tests.html` + `tests.js`: in-browser test suite (always runs the app in demo mode with no sample bookings); `run_tests.py` runs it headless (Chrome/Chromium/Edge on Windows, Mac or Linux). `python3 run_tests.py --only test-id,other-id` runs just those tests; a test that takes over 30 seconds fails. `run_tests.py` also checks the SHA-256 of every `vendor/*.js` file against the table in `vendor/README.md` and fails if one is changed, missing or not listed
- `_headers`: security headers for Netlify / Cloudflare Pages (Content-Security-Policy, framing, nosniff, referrer). Pages may not contain inline scripts or `on...=` handlers; put code in `.js` files
- `docs/`: volunteer and security documentation
- `.claude/agents/`: the development agent team

## Modes
- `demo`: browser storage, fake login and payments, DEMO banner. Safe to show anyone.
- `live`: Supabase database and auth, real payments. Only after the Milestone 4 security work.

## The agent team
| Agent | Use it for |
|---|---|
| `site-builder` | Building features on the public site and admin pages |
| `security-guard` | Security review of every change; writing security tests |
| `qa-tester` | Writing and running tests, screenshot checks |
| `ux-reviewer` | Usability, accessibility, mobile and bilingual review |
| `handoff-writer` | Plain-language volunteer documentation |

Roadmap: foundation + demo -> admin suite (login, bookings, export, receipts, charts, map editor, prices and booth types) -> volunteer tooling and CI -> go-live security and real payments -> handoff.
