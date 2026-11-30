# Getting help

Something does not work? Try these steps first. Most problems go away with
one of them.

## What to try first

1. **Read the message on the screen.** Red messages usually say what to do,
   for example "Enter the business name."
2. **Reload the page.** Press F5 (on a Mac: Cmd+R).
3. **Sign out and sign in again.** Click **Sign out** at the top right of the
   admin pages, then sign in again. This fixes "Please sign in again." and
   most cases where a button does nothing.
4. **Check the DEMO bar.** Is there a red **DEMO** bar at the top of the page?
   - Yes: you are on the practice website. Nothing there is real. Bookings
     are kept only in the browser you use, so a booking made on another
     computer or browser does **not** show up on yours. That is normal.
   - No: you are on the live website. Be careful: changes are real.
5. **Try another browser.** For example Chrome instead of Safari. Use an
   up-to-date browser.
6. **Check the internet connection.** Open another website to check.
7. **Run the tests** (see [RUNNING_THE_TESTS.md](RUNNING_THE_TESTS.md)). If
   they all pass, the website files are fine and the problem is probably on
   your computer or with the internet.

## Information to collect before you ask

Whoever helps you needs these details. Write them down:

- **What you wanted to do**, for example "record a cash payment for booth 14".
- **What you did**, step by step: which tab, which buttons.
- **What happened**: the exact message (copy it, or take a screenshot).
- **A screenshot** of the whole screen. Windows: press the Windows key +
  Shift + S. Mac: press Cmd + Shift + 4. Phone: press the power and
  volume-up buttons together.
- **When** it happened: date and time.
- **Which device and browser**: for example "Windows laptop, Chrome" or "iPhone, Safari".
- **Live or practice?** Was the red DEMO bar there?
- **Your role**: Owner or Staff (shown next to your name at the top right).

Do **not** send passwords. Before you send a screenshot to someone outside
the team, cover vendors' phone numbers and emails.

## Who to ask

Fill this in:

| For | Name | How to reach them |
|---|---|---|
| Questions about bookings and the admin pages | | |
| Owner of the website (board member) | | |
| Developer (technical problems) | | |

## Things that need a developer

Do **not** try to fix these yourself. Contact a developer:

- Anything about **live mode** settings: switching between demo and live,
  the Supabase database settings, or keys in `site-config.js`.
- **Payments**: a vendor paid but the booking does not show it, money in the
  PayPal or Stripe account does not match the website, or refunds that need
  the payment account.
- **The database**: bookings missing, the same booking twice, or "Could not
  reach the database" for more than a few hours.
- **Security**: you think someone signed in who should not, or you see
  strange bookings or changes in the History.
- **Tests that keep failing** after you have downloaded a fresh copy.
- **The website is down** (the page does not load at all) for more than an hour.
- Changes to the program files (anything ending in `.js`, `.html` or `.css`)
  beyond a simple text fix.

While you wait for help:
- Keep taking bookings on paper, and enter them later as walk-ins.
- Write down cash and check payments on paper.
- Do not restore backups or change the map to "try something".
