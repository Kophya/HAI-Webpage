# Accounts the Association must own

The website depends on a few online accounts. **The Association must own all
of them**, not a volunteer personally. Otherwise the website can be lost when
that person leaves.

> **Never write a password in this file, or anywhere in GitHub.** Everyone can
> read these files. Write only **where** the password is kept, for example
> "Association password manager" or "sealed envelope in the treasurer's safe".

## Step 1: one shared organization email

Create one email address for the Association that is used only to own these
accounts (for example a Gmail or Outlook address). Every account below is
registered with this email. At least two board members can open it.

| | Fill in |
|---|---|
| Organization email | |
| Who can open it (at least 2 people) | |
| Where its password is kept | |
| Recovery phone number belongs to | |

## Step 2: the accounts

Fill in this table. Update it whenever something changes. To edit it, see
[HOW_TO_EDIT_ON_GITHUB.md](HOW_TO_EDIT_ON_GITHUB.md), or keep a printed copy
with the board papers.

| Service | What it is for | Owner email | Who has access | Where the password is kept | Notes |
|---|---|---|---|---|---|
| **GitHub** (github.com) | Keeps all the website files (the "repository" Kophya/HAI-Webpage) and runs the tests | | | | The repository should belong to an account or organization owned by the Association. Give at least 2 people "Admin" access |
| **GitHub Pages** (part of GitHub) | Puts the website online at kophya.github.io/HAI-Webpage | same as GitHub | same as GitHub | same as GitHub | No separate account. Settings are in the repository: **Settings > Pages** |
| **Supabase** (supabase.com) | The database for bookings and admin sign-in. Needed from the live version on (Milestone 4) | | | | Not used in practice mode. Never share the "service_role" key |
| **Payment provider** (PayPal and/or Stripe) | Receives vendors' payments. Needed from the live version on | | | | The money goes to the Association's bank account. The treasurer should have access |
| **Domain name** (optional, for example hai-booths.org) | A nicer website address | | | | Only if the Association buys one. Renew it every year |
| **Admin pages** (the admin list on the website) | Who can sign in to the admin pages | – | See the **Admins** tab | Each admin keeps their own | At least 2 owners. See [OWNER_GUIDE.md](OWNER_GUIDE.md#how-to-add-or-remove-an-admin) |

**Good habits:**
- Turn on two-step sign-in (a code on your phone) for GitHub, Supabase and the
  payment provider.
- Each person uses their own account where the service allows it (GitHub,
  admin pages). Do not share one sign-in among many people.
- Check this list once a year (see [YEARLY_CHECKLIST.md](YEARLY_CHECKLIST.md)).

## When someone leaves

Do this within a week when a volunteer leaves the team:

1. **Admin pages:** an owner opens the **Admins** tab and clicks **Remove** on
   the person. ([How](OWNER_GUIDE.md#how-to-add-or-remove-an-admin))
2. **GitHub:** a GitHub admin opens the repository, **Settings >
   Collaborators** (or the organization's **People** page), and removes the person.
3. **Supabase and the payment provider (live version):** remove the person
   from the team or users list in each service.
4. **Shared passwords:** if the person knew any shared password (for example
   the organization email), change it, and update where it is kept.
5. **Files:** ask the person to delete any exported booking files (CSV) and
   receipts from their own computer and email.
6. **This page:** update the "Who has access" column.

If the person who leaves was an **owner**, first make sure at least two other
owners remain. If they were the only person with access to an account, get
access transferred **before** they leave. Each service has a page about
"transferring ownership".
