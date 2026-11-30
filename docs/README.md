# Start here: the HAI booth reservation website

This folder has the guides for the volunteers who run the booth website of the
Hmong Association, Inc. (Arkansas). You do not need to know anything about
computer code to use them.

## What the website does

- **Vendors** (people who want to sell at the event) open the website, pick a
  free booth on the map and pay a **deposit** (part of the price) or the
  **full fee**. Later they can look up their booking and pay what is left.
- **Admins** (volunteers of the Association) sign in to the admin pages. There
  they see all bookings, write down cash and check payments, print receipts,
  see charts, and change prices, the booth map and the event details.

The website has two addresses:

| Page | Address |
|---|---|
| Public page (for vendors) | https://kophya.github.io/HAI-Webpage/ |
| Admin pages (for volunteers) | https://kophya.github.io/HAI-Webpage/admin.html |

You can also reach the admin pages from the public page: scroll to the very
bottom and click **Admin sign-in** (on the demo website it says
**Admin sign-in (demo)**).

> **Practice mode.** Right now the website runs in *demo* (practice) mode. A
> red **DEMO** bar at the top of every page says so. In demo mode nothing is
> real: no money is paid, and bookings are kept only in your own web browser.
> The real (live) version with real payments comes later, after extra
> security work (called "Milestone 4").

## Who does what

| Person | What they do | Where |
|---|---|---|
| Vendor | Reserves a booth, pays, looks up the booking, pays the rest | Public page |
| Staff admin | Handles bookings: records cash and check payments, cancels, adds walk-in vendors, prints receipts, exports to Excel. Can look at (but not change) prices, the map and event details | Admin pages |
| Owner admin | Everything staff can do, plus: changes prices and booth types, the booth map and the event details, restores a settings backup, adds and removes admins | Admin pages |

There should always be **at least two owners**, so the website is never stuck
if one person is away.

## The guides

| Guide | Read it when... |
|---|---|
| [OWNER_GUIDE.md](OWNER_GUIDE.md) | You use the admin pages (staff and owners) |
| [VENDOR_HELP.md](VENDOR_HELP.md) | A vendor asks how to book or pay. You can send them this page (English and Hmong) |
| [YEARLY_CHECKLIST.md](YEARLY_CHECKLIST.md) | You get ready for a new event, or close the books after one |
| [HOW_TO_EDIT_ON_GITHUB.md](HOW_TO_EDIT_ON_GITHUB.md) | You must change a file of the website itself (rare) |
| [RUNNING_THE_TESTS.md](RUNNING_THE_TESTS.md) | You want to check that the website still works |
| [ACCOUNTS.md](ACCOUNTS.md) | You need to know who owns which online account, or someone leaves the team |
| [GETTING_HELP.md](GETTING_HELP.md) | Something does not work |
| [SECURITY_CHECKLIST.md](SECURITY_CHECKLIST.md) | For the developer who checks security before going live |

## The 5 most common tasks

1. [Record a cash or check payment](OWNER_GUIDE.md#how-to-record-a-cash-or-check-payment)
2. [Find a booking](OWNER_GUIDE.md#how-to-find-a-booking)
3. [Print a receipt or save it as a PDF](OWNER_GUIDE.md#how-to-print-a-receipt-or-save-it-as-a-pdf)
4. [Add a walk-in vendor](OWNER_GUIDE.md#how-to-add-a-walk-in-vendor)
5. [Export the bookings to Excel](OWNER_GUIDE.md#how-to-export-the-bookings-to-excel)

## Words used in these guides

- **Booth**: one spot on the map that a vendor can rent. Each booth has a number.
- **Booth type**: a group of booths with the same size, price and colour, for
  example "Food Vendor".
- **Deposit**: the first part of the price, paid to hold a booth.
- **Balance due**: what the vendor still has to pay.
- **Void**: mark a payment as a mistake. It stays in the list but no longer counts.
- **CSV file**: a simple table file that Excel, Google Sheets and Numbers can open.
- **PDF**: a file that looks like a printed page. You can email it or print it.
- **Browser**: the program you use to visit websites (Chrome, Edge, Safari, Firefox).
