# Security checklist

`security-guard` checks every pull request against this list. Each item is PASS, FAIL or N/A.
Items marked **(live)** must pass before the site takes real bookings or money.

## Data and secrets
- [ ] No secret keys, service-role keys, passwords or passcodes in the code or commit history. The Supabase *publishable* key is allowed.
- [ ] Personal data (names, emails, phones) is only visible to signed-in admins. **(live)**
- [ ] Database access rules (Supabase row-level security) let the public only create a booking and see which booths are taken. **(live)**
- [ ] A vendor's booking lookup returns only their own booking. **(live)**

## Payments
- [ ] No card number, expiry or CVC fields anywhere, including demo mode.
- [ ] Prices and amounts are decided by the server/settings, never trusted from the browser. **(live)**
- [ ] A booking is only marked paid after the payment provider confirms it server-side (webhook). **(live)**
- [ ] Demo payments are clearly labelled and cannot be mistaken for real ones.

## Login and admin
- [ ] Admin pages and admin actions require login; no passcodes in URLs or code.
- [ ] Only the *owner* role can add or remove admins.
- [ ] Admin changes are recorded in the history log.

## Web safety
- [ ] All user or database text is escaped (`escapeHtml`) before being put into HTML.
- [ ] CSV exports protect against formula injection (cells starting with `=`, `+`, `-`, `@` are prefixed).
- [ ] Security headers are set (`_headers`): Content-Security-Policy, no framing, no MIME sniffing.
- [ ] Third-party scripts are vendored at a pinned version or loaded only from the payment provider.
- [ ] Inputs have sensible length limits and validation.

## Ongoing
- [ ] Automated tests cover each item that can be tested, so it stays fixed after handoff.
