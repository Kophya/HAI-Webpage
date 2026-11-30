# How to change a website file on GitHub

Almost everything (prices, booth map, event details, admins) is changed on
the admin pages. You do **not** need this guide for that.

Use this guide only for the rare changes that need a file of the website
itself, for example:
- a setting in `site-config.js` (like the PayPal account ID when going live),
- a spelling mistake in a fixed text on the page.

You only need a web browser. Nothing has to be installed.

> **Ask first.** Changing a file can break the website. Before you start,
> tell another owner what you want to change. If the change is about live
> mode, payments, the database or security, do not do it yourself: ask a
> developer (see [GETTING_HELP.md](GETTING_HELP.md)).

> The pictures are not included here, and GitHub changes its look from time
> to time, so **the buttons may look slightly different** from what is
> described. Look for the same words.

## A few words first

- **GitHub** is the website that keeps all the files of the booth website.
  Our files are at https://github.com/Kophya/HAI-Webpage (the "repository").
- **main** is the official version of the files. The public website is made
  from it.
- A **branch** is a copy where you make a change without touching **main**.
- A **pull request** is a request to put your change into **main**. It lets
  the automatic tests check your change first.
- **Merge** means: accept the pull request, so the change goes into **main**.

## Step 1: sign in

1. Go to https://github.com and click **Sign in**.
2. Sign in with your own GitHub account. Your account must have access to the
   repository (see [ACCOUNTS.md](ACCOUNTS.md)).

## Step 2: find the file

1. Go to https://github.com/Kophya/HAI-Webpage.
2. You see a list of files. Click the file you want to change, for example
   `site-config.js`.
   - Files inside a folder: click the folder name first (for example `admin`),
     then the file.
   - Can't find it? Press the **t** key on your keyboard and type part of the
     file name.
3. The file opens and you can read it.

## Step 3: edit the file

1. Click the **pencil icon** (its tooltip says **Edit this file**) at the top
   right of the file.
2. The file opens in an editor in your browser.
3. Make your change. Be very careful:
   - Change only the words you need.
   - Keep quotation marks `"`, commas `,` and brackets `{ }` exactly as they were.
   - Lines that start with `//` are notes for people. They explain what the
     setting below them does.
   - **Never** type a password or secret key into a file. Everyone can read
     these files.
4. Click **Preview** (at the top of the editor) to see what changed. Removed
   text is red, new text is green.

## Step 4: save the change on a new branch

1. Click the green **Commit changes...** button at the top right.
2. A box opens.
   - **Commit message**: write in a few words what you changed, for example
     "Fix spelling of venue name".
   - **Extended description** (optional): why you changed it.
3. Choose **Create a new branch for this commit and start a pull request**.
   Keep the branch name GitHub suggests.
   (Do not choose "Commit directly to the main branch". That skips the tests.)
4. Click **Propose changes**.

## Step 5: open the pull request

1. A page "Open a pull request" appears. The title is your commit message.
2. Click **Create pull request**.

## Step 6: wait for the green check

1. GitHub now runs the automatic tests (named **Tests**). This takes a few
   minutes. Near the bottom of the pull request page you see a yellow dot
   while they run.
2. When they are done you see:
   - **a green check mark** and "All checks have passed": your change is safe.
     Go to step 7.
   - **a red X** and "Some checks were not successful": your change broke
     something. Do **not** merge. Click **Details** next to the red X to see
     which test failed (lines with `[FAIL]`). Close the pull request (button
     **Close pull request**) and ask for help, or fix your change on the same
     branch.

## Step 7: merge

1. Click the green **Merge pull request** button.
2. Click **Confirm merge**.
3. GitHub may offer **Delete branch**. You can click it; it only removes the
   copy you no longer need.

## Step 8: wait for the website to update

1. After the merge, GitHub runs the tests again and then publishes the website
   (this is called **Publish website**). It takes about 5 minutes.
2. To watch it, click the **Actions** tab at the top of the repository. The
   newest line is your change. A green check means the website is updated.
3. **If the tests fail here, the website is not updated.** The old version
   stays online, so vendors are not affected. Undo your change (see below)
   and ask for help.
4. Open the website and check your change. Press F5 (or Cmd+R on a Mac) to
   reload the page if you still see the old version.

## How to undo a change

1. Go to the repository and click the **Pull requests** tab.
2. Click **Closed** to see merged pull requests.
3. Open the pull request you want to undo.
4. Near the bottom, click **Revert**.
5. GitHub makes a new pull request that takes the change back. Click
   **Create pull request**.
6. Wait for the green check, then click **Merge pull request** and
   **Confirm merge**, just like steps 6 and 7.

If you do not see a **Revert** button, ask a developer.

## When to ask for help

- You see a red X and do not understand why.
- The change is in `store.js`, `payments.js`, `admin/auth.js`, `_headers`, or
  anything about live mode, payments or the database.
- GitHub asks you about things not described here (for example "conflicts").
