# Admin guide (for staff and owners)

This guide explains every task on the admin pages, one task per section.
The pictures come from the practice (demo) website, so the names and numbers
in them are made up.

**Before you start:** the admin pages work best on a computer or tablet.
On a phone you can do the booking tasks, but you cannot change the booth map.

## Contents

- [What owners can do and what staff can do](#what-owners-can-do-and-what-staff-can-do)
- [How to sign in and sign out](#how-to-sign-in-and-sign-out)
- [How to switch the language](#how-to-switch-the-language)
- [When the website asks before doing something](#when-the-website-asks-before-doing-something)
- [How to find a booking](#how-to-find-a-booking)
- [How to record a cash or check payment](#how-to-record-a-cash-or-check-payment)
- [How to fix a payment mistake (void a payment)](#how-to-fix-a-payment-mistake-void-a-payment)
- [How to cancel a booking](#how-to-cancel-a-booking)
- [How to restore a cancelled booking](#how-to-restore-a-cancelled-booking)
- [How to change a vendor's contact details or notes](#how-to-change-a-vendors-contact-details-or-notes)
- [How to add a walk-in vendor](#how-to-add-a-walk-in-vendor)
- [How to print a receipt or save it as a PDF](#how-to-print-a-receipt-or-save-it-as-a-pdf)
- [How to export the bookings to Excel](#how-to-export-the-bookings-to-excel)
- [How to read and print the charts](#how-to-read-and-print-the-charts)
- [How to change a price](#how-to-change-a-price) (owners)
- [How to add a new booth type](#how-to-add-a-new-booth-type) (owners)
- [How to retire a booth type](#how-to-retire-a-booth-type) (owners)
- [How to change the booth map](#how-to-change-the-booth-map) (owners)
- [Why some booths cannot be deleted](#why-some-booths-cannot-be-deleted)
- [How to change the event details](#how-to-change-the-event-details) (owners)
- [How to add or remove an admin](#how-to-add-or-remove-an-admin) (owners)
- [How to download a settings backup](#how-to-download-a-settings-backup)
- [How to restore a settings backup](#how-to-restore-a-settings-backup) (owners)
- [When something goes wrong](#when-something-goes-wrong)

---

## What owners can do and what staff can do

Your role is shown at the top right, next to your name (**Owner** or **Staff**).

| Task | Staff | Owner |
|---|:---:|:---:|
| See, search and export bookings | Yes | Yes |
| Record cash and check payments | Yes | Yes |
| Void a cash, check or "other" payment | Yes | Yes |
| Void an online payment (PayPal or card) | No | Yes |
| Cancel and restore bookings | Yes | Yes |
| Add walk-in vendors | Yes | Yes |
| Print receipts | Yes | Yes |
| See the charts | Yes | Yes |
| Change prices and booth types | Look only | Yes |
| Change the booth map | Look only | Yes |
| Change the event details | Look only | Yes |
| Download a settings backup | Yes | Yes |
| Restore a settings backup | No | Yes |
| Add and remove admins (the **Admins** tab) | No (tab is hidden) | Yes |

When staff open a tab they can only look at, a note says so, for example
"Only owners can change booth types. You can look at them here."

Owners see a different note at the top of those tabs: "Saving here changes
the live website straight away." (**Booth types & prices** and **Event
details**) or "Changes are a draft until you press Publish." (**Booth map**).

---

## How to sign in and sign out

### Sign in

1. Open the public page and scroll to the very bottom.
2. Click **Admin sign-in** (in practice mode it says **Admin sign-in (demo)**).

   ![The Admin sign-in link at the bottom of the public page](images/signin-0-footer-link.png)

3. The **Admin sign-in** page opens.
   - **In practice (demo) mode:** click **Sign in as demo owner** (or
     **Sign in as demo staff** to see what staff see).
   - **In the live version:** type your **Email** and **Password**, then click
     **Sign in**.

   ![The Admin sign-in page](images/signin-1-page.png)

4. The admin pages open on the **Bookings** tab. At the top right you see
   "Signed in as" with your name and role.

   ![The top bar and the tabs after signing in](images/admin-topbar-and-tabs.png)

**If it does not work:**
- "The email or password is wrong." Check for typing mistakes and try again.
- "This account is not on the admin list." Ask an owner to add you (see
  [How to add or remove an admin](#how-to-add-or-remove-an-admin)).
- "Could not reach the database." Check your internet connection and try again.

> **Live version, not checked yet:** the live sign-in (with a real email and
> password, and the **Email me a sign-in link** button) only works after the
> go-live work (Milestone 4). The steps above could only be tested in practice
> mode. The developer should check this section when the site goes live.

### Sign out

1. Click **Sign out** at the top right (on a phone it is under your name,
   on the left).
2. You are back on the **Admin sign-in** page.

Always sign out when you use a shared or borrowed computer.

---

## How to switch the language

Every admin page can be shown in English or in Hmong.

1. Click the language button at the top right. It shows the language it
   switches **to**: **🌐 Hmoob** switches to Hmong, **🌐 English** switches
   back to English.
2. The page changes at once. The website remembers your choice next time.

The Hmong admin texts are a first translation. If you see a mistake, write it
down and tell whoever looks after the website (see [GETTING_HELP.md](GETTING_HELP.md)).

---

## When the website asks before doing something

Before something that removes or replaces things, a box opens in the middle
of the page and asks you. The rest of the page goes dark until you answer.
(Cancelling a booking and voiding a payment are different: they ask inside
the booking details panel, and you answer there.)

![The box that asks before deleting booth 37](images/confirm-box-delete-booth.png)

- The coloured button says exactly what will happen, for example
  **Delete booth 37**, **Retire "Reserved by Organizer"** or **Remove staff@example.com**.
  Read it before you click.
- **Cancel** (or **Keep my changes**, **Don't publish yet**) means "no,
  do nothing".
- Pressing the **Esc** key on the keyboard, or clicking the dark area outside
  the box, also means "no".

If you clicked by mistake, just click **Cancel**. Nothing has changed yet.

---

## How to find a booking

1. Click the **Bookings** tab.

   ![The Bookings tab](images/bookings-tab.png)

2. Type in the **Search** box. You can search for a name, business, email,
   phone number, booth number or transaction id (the code a vendor gets after
   paying online). The list shrinks while you type.

   ![Searching for "Vang"](images/bookings-search.png)

3. To narrow the list, use:
   - **Status**: **Active (not cancelled)** (the normal view), **All**,
     **Deposit paid**, **Paid in full**, **Not paid yet** or **Cancelled**.
   - **Booth type**: show one booth type only.
   - **Balance due only**: tick this box to see only vendors who still owe money.
4. To sort the list, click a column title (for example **Business** or
   **Balance due**). Click it again to sort the other way. (On a phone the
   bookings are shown as cards and cannot be sorted; use a computer.)
5. The last row, **Total**, adds up the **Paid** and **Balance due** columns
   for the bookings in the list.
6. Click **Details** on a row to open that booking.

**Can't find a booking?** Set **Status** to **All**, untick **Balance due
only**, set **Booth type** to **All booth types** and empty the **Search** box.
The message "No bookings match the search and filters." means nothing fits
what you chose.

**On a phone** each booking is shown as a card instead of a table row. The
buttons are the same.

![Bookings on a phone](images/bookings-phone.png)

---

## How to record a cash or check payment

Use this when a vendor pays you in person. Online payments (PayPal or card)
are recorded by the website by itself.

1. [Find the booking](#how-to-find-a-booking) and click **Details**.
   A panel opens on the right.
2. Look at the **Record a payment** part.
3. **Amount ($)** already shows the balance due. Change it if the vendor pays
   a different amount. Use numbers only, like `500` or `12.50`.
4. Choose the **Method**: **Cash**, **Check** or **Other**.
5. For a check, type the check number in **Reference (optional)**.
6. Check the **Date**. It is today unless you change it.
7. Click **Record payment**.

   ![Recording a check payment](images/booking-record-payment.png)

8. A green message says "Payment of $500 recorded." The payment now shows in
   the **Payments** list, with your email under **Recorded by**. **Paid** and
   **Balance due** at the top are updated.

**If it does not work:**
- "The amount can't be more than ..." The vendor would pay more than they
  owe. Check the amount.
- "Use at most 2 decimals (cents)" Type the amount like `12.50`, not `12.505`.
- "This booking is being saved already." Wait a few seconds and try again.
- There is no **Record a payment** part: the booking is cancelled. Restore it
  first if the vendor is coming after all.

Write down every cash payment on paper too, as a backup, until the live
version has been used for a full event.

---

## How to fix a payment mistake (void a payment)

If you recorded a wrong payment, you **void** it. The payment stays in the
list (so there is a record), but it no longer counts as paid. You cannot
delete or edit a payment. After voiding, record the correct payment again.

1. Open the booking (**Details**).
2. In the **Payments** list, click **Void** on the wrong payment.
3. A box asks, for example, "Void $500 check payment?"
4. Type why in **Reason (optional)**, for example "Typed wrong amount".
5. Click **Yes, void this payment**. (Click **No, keep it** if you clicked the
   wrong one.)

   ![The Void box](images/booking-void-confirm.png)

6. A message says "Payment of $500 voided." The payment is now marked
   "Voided by ... on ..." and the balance due goes up again.

   ![A voided payment stays in the list](images/booking-voided-payment.png)

**Good to know:**
- Voiding does **not** send money back. Any refund is done outside the
  website (see [Refunds](#refunds)).
- Staff can void cash, check and "other" payments. Only owners see **Void**
  next to online payments (PayPal or card).
- A voided payment has no **Void** button any more; it cannot be "un-voided".
  If you voided the wrong one, record the payment again.

---

## How to cancel a booking

Cancel a booking when a vendor will not come. The booth becomes free again
on the public map, so another vendor can book it.

1. Open the booking (**Details**).
2. Click **Cancel booking** (red button near the top).
3. A box asks if you are sure. If the vendor already paid, it reminds you to
   arrange any refund separately.
4. Type why in **Reason (optional)**, for example "Vendor cannot come".
5. Click **Yes, cancel this booking**. (**No, keep it** closes the box.)

   ![The Cancel box](images/booking-cancel-confirm.png)

6. A message says "Booking cancelled. The booth is free again on the public
   map. To undo, press Restore booking."

A cancelled booking owes nothing (balance due $0). Money already paid still
counts as collected until you void that payment.

### Refunds

The website does not send refunds. If the Association decides to give money
back:

1. Give the refund outside the website (hand back the cash, write a check, or
   in the live version refund it in the PayPal or Stripe account).
2. Open the booking and [void the payment](#how-to-fix-a-payment-mistake-void-a-payment)
   that was refunded. Type "Refunded" and the date in the reason.

This keeps the totals on the **Bookings** and **Charts** tabs correct.

---

## How to restore a cancelled booking

Use this if a booking was cancelled by mistake, or the vendor is coming after all.

1. On the **Bookings** tab, set **Status** to **Cancelled**.
2. Click **Details** on the booking.
3. Click **Restore booking**.

   ![A cancelled booking with the Restore booking button](images/booking-cancelled-restore.png)

4. A message says "Booking restored."

**If it does not work:**
- "Booth ... has been booked by someone else" Another vendor has taken the
  booth since. Add the vendor again as a [walk-in](#how-to-add-a-walk-in-vendor)
  on a free booth, and write the old payments in **Notes**.
- "its booth is no longer on the map" or "its booth type was retired" The
  map or booth types changed. Ask an owner.

---

## How to change a vendor's contact details or notes

1. Open the booking (**Details**).
2. Scroll down to **Contact details and notes**.
3. Change **Contact name**, **Business**, **Email (optional)**,
   **Phone (optional)** or **Notes**.
4. Click **Save changes**. A message says "Changes saved."

The **History** part at the bottom of the panel lists every change to the
booking: who did it and when.

---

## How to add a walk-in vendor

Use this for a vendor who books in person or by phone instead of on the website.

1. On the **Bookings** tab, click **+ Add walk-in booking**.
2. In **Booth**, choose a free booth. The list is grouped by booth type and
   shows each type's full price.
3. Fill in **Contact name** and **Business** (both needed). **Email
   (optional)**, **Phone (optional)** and **Notes** are not needed, but they
   help you reach the vendor later.
4. If the vendor pays now, fill in **Payment now (optional)**: **Amount ($)**,
   **Method** (**Cash**, **Check** or **Other**) and, for a check, the check
   number in **Reference (optional)**. Leave **Amount** empty if they pay later.
5. Click **Add booking**.

   ![The walk-in form](images/walkin-form.png)

6. The panel closes and a message says "Booking added for booth #7." The booth
   is now taken on the public map.

**If it does not work:**
- "This booth was just booked by someone else." A vendor booked it online at
  the same moment. Choose another booth.
- "The amount can't be more than ..." The payment is more than the booth's full price.

---

## How to print a receipt or save it as a PDF

1. On the **Bookings** tab, click **🧾 Receipt** on the row, or click
   **🧾 Receipt (print / PDF)** inside the booking details.
2. The receipt opens in the same browser tab.

   ![A receipt](images/receipt-page.png)

3. To print it in Hmong, click **🌐 Hmoob** first.
4. Click **Print / Save as PDF**. Your browser's print window opens.
5. Do one of these:
   - To print on paper, choose your printer and click **Print**.
   - To make a PDF file (to email to the vendor), change the printer
     (in Chrome and Edge it is called **Destination** or **Printer**) to
     **Save as PDF**, then click **Save** and choose where to keep the file.
     On a Mac you can also use the **PDF** button at the bottom left.
6. Click **← Back to admin** to go back.

In practice mode the receipt has a big "DEMO - NOT A REAL RECEIPT" mark.
Receipts show voided payments as "Voided".

---

## How to export the bookings to Excel

This makes a file you can open in Excel, Google Sheets or Numbers.
CSV is a simple file type that every spreadsheet program can open.

The **Bookings** tab has three export buttons:

| Button | What is in the file |
|---|---|
| **Export what's shown (19 bookings) (CSV)** | Only the bookings you see in the list now. It follows the **Search** box and the filters. The number on the button tells you how many bookings that is (it says "1 booking" when there is one). |
| **Export all bookings (CSV)** | Every booking, also the cancelled ones. The search box and the filters are not used. |
| **Export all payments (CSV)** | Every payment of every booking, one line per payment. Voided payments are included and marked in the "Voided" column. The search box and the filters are not used. |

![The three export buttons](images/bookings-export-buttons.png)

1. Click the **Bookings** tab.
2. Click the button you need. For a complete copy (for example after the
   event), click **Export all bookings (CSV)** and then **Export all payments (CSV)**.
3. Your browser downloads the file, for example `hai-bookings-all-2026-11-30.csv`,
   `hai-bookings-2026-11-30.csv` or `hai-payments-2026-11-30.csv`.
4. A message under the buttons says what was exported, for example
   "Exported all 20 bookings, cancelled ones included (search and filters not
   used)." or "Exported the 19 bookings shown in the table (filter: Active
   (not cancelled))." Check that this is what you wanted.
5. Open the file from your **Downloads** folder. Excel opens it with a
   double-click. In Google Sheets use **File > Import**.

**Keep these files safe.** They have vendors' names, phone numbers and
emails. Keep them in the Association's shared drive, not on a personal
computer, and do not send them to people outside the team.

---

## How to read and print the charts

1. Click the **Charts** tab.
2. In **Show**, choose **All time**, **Last 30 days** or **Last 7 days**.

   ![The top of the Charts tab](images/charts-summary.png)

The boxes at the top:

| Box | Means |
|---|---|
| **Total collected** | All money paid in the chosen time, without voided payments |
| **Still owed (balances due)** | What vendors still have to pay |
| **Expected total (collected + still owed)** | What you will have when everyone has paid |
| **Booths reserved** | Taken booths out of all booths, e.g. "19 of 44" |
| **Bookings** | Number of bookings, and how many are cancelled |

Boxes that say "now, whatever the date range" always show today's numbers.

Below are five charts: money collected over time, collected by booth type,
payment status, how vendors paid, and booths reserved and still available.
Under each chart, click **Show the numbers** to see the same numbers as a table.

![Two of the charts, one with its numbers shown](images/charts-graphs.png)

The totals are the same as on the **Bookings** tab with **Status** set to **All**.

**To print:** click **Print charts**. The print window opens, with two charts
per page and the date range at the top. You can also choose **Save as PDF** there.

If the charts do not appear, the page says "The charts could not be drawn".
The numbers are still in the tables. Reload the page; if it stays, see
[GETTING_HELP.md](GETTING_HELP.md).

---

## How to change a price

*Owners only.* **Saving a price changes the live website at once.** There is
no draft and no Publish button on this tab. The note at the top of the tab
says so: "Saving here changes the live website straight away."

New prices are used for **new bookings only**. Every existing booking keeps
the price it was booked at.

1. Click the **Booth types & prices** tab.

   ![The Booth types & prices tab](images/booth-types-table.png)

2. Click **Edit** on the booth type.
3. Change **Deposit ($)** and/or **Full price ($)**.
   - For a type with **one price only** (no deposit), make the deposit the
     same as the full price. Vendors then see one "Registration Fee".
   - The deposit cannot be more than the full price.
4. Click **Save booth type** (or **Cancel** to stop without saving).

   ![Editing a booth type](images/booth-type-edit-form.png)

5. A message says, for example, 'Booth type "Food Vendor" saved. New bookings
   use these prices.' The public page shows the new price right away.

---

## How to add a new booth type

*Owners only.* Saving changes the live website at once.

1. On the **Booth types & prices** tab, click **+ Add booth type**.
2. Fill in:
   - **Name (English)** and **Name (Hmong)**, for example "Craft Corner".
     When you save, the website makes a short code from the English name
     (the form tells you which). The code never changes, even if you rename
     the type later. You do not need to do anything with it.
   - **Short name for the legend** (English and Hmong): the short word shown
     next to the colour on the map legend, like "Craft".
   - **Size, e.g. 20' x 30'**.
   - **Colour**: click one of the 9 suggested colours. They are easy to tell
     apart, also for colour-blind people. If a warning appears next to the
     colour ("Looks almost the same as ..." or "Hard to tell apart ..."),
     pick another one.
   - **Deposit ($)** and **Full price ($)**.
   - **Vendors can book this type online**: leave it ticked so vendors can
     book it. Untick it for booths only the Association hands out (like
     information tables).
3. Click **Save booth type**.
4. The new type does **not** show on the public map yet. Go to the
   [Booth map](#how-to-change-the-booth-map) tab, add booths of the new type
   and click **Publish**.

Under the table you may see "Please check (you can still save):" with
warnings, for example a missing Hmong name. These do not stop saving, but
fix them when you can. A "Legend preview" shows how the colours look on the
public page.

---

## How to retire a booth type

*Owners only.* "Retire" means remove the type from the website.

1. On the **Booth types & prices** tab, click **Retire** on the type.
2. A box asks 'Retire booth type "..."? It is removed from the settings.'
3. Click the button **Retire "..."** (it shows the type's name, for example
   **Retire "Reserved by Organizer"**). Click **Cancel** if you clicked the wrong type.
4. A message says the type was retired.

**It is refused when the type is still in use:**

![Retire refused because booths still use the type](images/booth-type-retire-blocked.png)

- "... can't be retired: booths ... use it." Go to the **Booth map** tab,
  give those booths another type (or delete them), click **Publish**, then try again.
- "... can't be retired: booths ... have bookings (active or cancelled) of
  this type." A type that any booking uses must stay, so that every booking
  keeps its price. You can untick **Vendors can book this type online**
  instead. Old bookings are cleared only between events (see
  [YEARLY_CHECKLIST.md](YEARLY_CHECKLIST.md)).

---

## How to change the booth map

*Owners only.* You need a computer or a tablet (a screen at least 768 pixels
wide). On a phone the map can only be looked at.

**The map is a draft until you click Publish.** You can try things out
safely: vendors see nothing until you publish.

![The map editor with booth 37 chosen](images/map-editor.png)

### The buttons at the top

![Undo, Redo, Preview, Publish and Discard changes](images/map-toolbar.png)

| Button | What it does |
|---|---|
| **Undo** | Takes back your last change (or press Ctrl+Z). |
| **Redo** | Puts back what you undid (or press Ctrl+Y). |
| **Preview** | Shows the draft the way vendors will see it. Click **Close** to go back. |
| **Publish** | Saves the draft. The public page shows it right away. |
| **Discard changes** | Throws away everything since the last Publish. A box asks first: click **Discard changes** to throw them away, or **Keep my changes** to keep working. |

The line under the buttons tells you if you have unpublished changes.

### Move or resize a booth

1. Click the booth on the map. Its details show on the right (or below the
   map on a smaller screen).
2. To move it, drag it with the mouse. Or use the arrow keys on the keyboard
   (hold Shift to move in bigger steps).
3. To make it bigger or smaller, drag the small square at its bottom-right corner.
4. You can also type exact numbers in **Left (x)**, **Top (y)**, **Width** and **Height**.

Use **+**, **-** and **⟲** above the map to zoom in, zoom out and go back to
normal size. Drag an empty part of the map to move around.

### Change a booth

After clicking a booth you can change:
- **Booth number (id)**: the booth's number.
- **Number painted on the map (optional)**: only if the map should show a
  different number than the id.
- **Booth type**: this sets its colour and price.
- **Pre-reserved by the organizer (vendors can't book it)**: tick it to keep
  the booth for the Association. It shows as taken on the public map.
- **Duplicate**: makes a copy of the booth next to it.
- **Delete booth**: removes it from the draft. A box asks first: click
  **Delete booth** with the number (for example **Delete booth 37**), or
  **Cancel**. This only changes the draft; nothing changes on the website
  until you click **Publish**.

### Add a booth

1. On the right, under **Add a booth**, choose the **Booth type**.
2. Click **+ Add booth**.
3. The new booth appears in the part of the map you can see, is chosen and
   flashes. Drag it to its place and check its **Booth number (id)**.

### Landmarks (tents, arrows, labels)

1. Click **Landmarks (tents, arrows, labels)** on the right to open it.
2. Choose a landmark in the list.
3. Change its text (**Text (English)**, **Text (Hmong)**) or its position.
4. **+ Add text label** adds a new label. **Delete landmark** removes the
   chosen one: a box asks first; click **Delete landmark** with the
   landmark's name to remove it, or **Cancel**.

### Map size

Change **Width** and **Height** under **Map size** if booths do not fit.

### Check and publish

1. Click **Preview** and look at the map like a vendor would. Click **Close**.
2. Click **Publish**.
3. A message says "Map published. The public page shows it now."

![Preview of the draft](images/map-preview.png)

**Warnings and problems:**
- "Please check (you can still publish):" lists things like overlapping booths
  or booths outside the map. Click a booth number in the list to choose that
  booth. If you click **Publish** while there are warnings, a box asks
  "Publish the map with warnings?" Click **Don't publish yet** to fix them
  first, or **Publish anyway**.
- "Fix these first (not published):" lists real problems. Fix them, then
  publish again.
- If you leave the page with unpublished changes, your browser asks if you
  really want to leave. Click **Cancel** to stay and publish first.

---

## Why some booths cannot be deleted

Every booking must always point to a real booth with the right price. So:

| The booth has... | Move it | Change its type | Change its number | Delete it |
|---|:---:|:---:|:---:|:---:|
| No bookings | Yes | Yes | Yes | Yes |
| An active booking | Yes | No | No | No |
| Only cancelled bookings | Yes | Yes | No | No |

When you click such a booth, a blue note explains it, and the buttons and
boxes you cannot use are greyed out.

![A booth with an active booking](images/map-booked-booth.png)

**What you can do instead:**
- To stop vendors from booking it, tick **Pre-reserved by the organizer**
  and publish.
- To really remove it, first cancel the booking (and then wait: cancelled
  bookings are only cleared between events, see
  [YEARLY_CHECKLIST.md](YEARLY_CHECKLIST.md)).

If **Publish** says "The map was not published: booths with bookings ... were
deleted, renumbered or ... got another type", click **Undo** until those
changes are gone, or click **Discard changes**.

---

## How to change the event details

*Owners only.* **Saving changes the live website at once.**

1. Click the **Event details** tab.

   ![The Event details tab](images/event-details.png)

2. Change what you need:
   - **Names**: **Event name (English)**, **Event name (Hmong)**,
     **Organizer (English)** and **Organizer (Hmong)**.
   - **Dates**: **First day** and **Last day**.
   - **Venue**: **Venue name (optional)**, **Street address** and
     **Map link (optional, a Google Maps link)**.
   - **Contact for vendors**: **Contact person or committee**, **Contact email**
     and **Contact phone**. Use the Association's shared email, not a personal one.
3. Click **Save event details**.
4. A message says "Event details saved. The public page shows them now."

**Getting the map link:** open Google Maps, search for the venue, click
**Share**, then **Copy link**. Paste it into the **Map link** box. Only Google Maps
links are accepted.

**If it does not work:** a red message appears under the field with the problem:
- "The last day can't be before the first day."
- "Enter a valid email address, e.g. vendors@example.org."
- "Use a Google Maps link ..." The link must come from Google Maps.

"Please check (you can still save):" lists reminders. They do not stop
saving, but fix them before vendors use the website. For example:
- 'The English event name still says it is a sample: “HAI New Year Festival
  (sample)”. Change it before going live.' (The same reminder exists for the
  Hmong name.) Change the name in the box it mentions.
- "There is no contact email or phone. Vendors will not see a way to contact
  you." This shows in the **Contact for vendors** part. Fill in **Contact email**
  or **Contact phone** (better: both).

---

## How to add or remove an admin

*Owners only.* The **Admins** tab is only shown to owners.

![The Admins tab](images/admins-tab.png)

### Add

1. Click the **Admins** tab.
2. Under **Add an admin**, type the person's **Email** and **Name**.
3. Choose the **Role**: **Staff** (bookings only) or **Owner** (everything).
4. Click **Add admin**. A message says "Admin added: ..."

Give people the **Staff** role unless they really need to change prices, the
map or other admins.

### Remove

1. Click **Remove** on the person's row.
2. A box asks "Remove ... from the admin list?" Click the button
   **Remove** with their email (for example **Remove staff@example.com**),
   or **Cancel**.
3. A message says "Admin removed: ..."

You cannot remove yourself, and the last owner cannot be removed.
When someone leaves the team, also follow the steps in [ACCOUNTS.md](ACCOUNTS.md#when-someone-leaves).

> **Live version, not checked yet:** in practice mode a new admin signs in at
> once. In the live version the new person also needs a sign-in account. The
> developer will add those steps here when the site goes live (Milestone 4).

---

## How to download a settings backup

The **settings** are the booth types, prices, booth map and event details.
A backup is a copy of them in one file. It does **not** contain bookings or
payments (use the [export buttons](#how-to-export-the-bookings-to-excel) for those).

Make a backup before every big change, and at least once a year.

1. Click the **Event details** tab.
2. Scroll down to **Settings backup**.
3. Click **Download settings backup**.

   ![The Settings backup part](images/settings-backup.png)

4. Your browser downloads a file like `hai-settings-backup-2026-11-30.json`.
5. Move it to the Association's shared drive. Do not open or edit it.

---

## How to restore a settings backup

*Owners only.* This puts the settings back the way they were in the backup.
It replaces **all** booth types, prices, the booth map and the event details.

1. Click the **Event details** tab and scroll to **Restore settings backup (owners only)**.
2. Click **Choose backup file…**.
3. Pick the backup file and click **Open**.
4. A box "This backup contains" shows what is in the file: the **File**
   name, the **Event name**, how many **Booth types** and **Booths on the
   map**, and when it was made (**Exported on**). Nothing has changed yet.

   ![The preview of a backup before restoring](images/settings-restore-preview.png)

5. Check that this is the right backup (the right event name and date).
   "Please check (you can still restore):" may list reminders, like the ones
   on the **Event details** tab. They do not stop the restore.
6. Click **Restore this backup** to use it, or **Cancel** to stop.
7. A message says "Settings restored from the backup."

**If it does not work:**
- "This file is not a settings backup (it could not be read)." or "This file
  is not a settings backup from this site." You chose the wrong file (for
  example a CSV export or another program's file).
- "This backup was not restored, because it would break existing bookings:"
  The backup does not have some booths or booth types that bookings use. The
  list says which. Nothing was changed. Ask for help if you are not sure.
- "This backup was not used because it has problems:" The file is damaged or
  was edited. Use another backup.

---

## When something goes wrong

- **A red message appears.** Read it: it usually says what to do. Most
  messages are about a box that is empty or has a typing mistake.
- **"Please sign in again."** Your sign-in ran out. Sign in and do the task again.
- **"Only an owner can do this."** Ask an owner.
- **The page looks wrong or a button does nothing.** Reload the page (press
  F5, or Cmd+R on a Mac).
- **You are not sure what will happen.** Stop and ask an owner first. In
  practice mode nothing is real, so it is a good place to try things.

For more, see [GETTING_HELP.md](GETTING_HELP.md).
