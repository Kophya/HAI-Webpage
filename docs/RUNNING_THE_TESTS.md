# How to run the tests

## What are the tests?

The tests are a list of more than 100 automatic checks that the website
still works: booking a booth, paying, the admin pages, receipts, the map,
security rules and more. A program opens the website in a hidden browser
window, tries everything and writes down what worked.

Each check ends as **PASS** (it works) or **FAIL** (something is broken).

## GitHub runs them for you

You usually do not need to run the tests yourself. GitHub runs them by itself:

- on every proposed change (a pull request): you see a green check or a red X
  (see [HOW_TO_EDIT_ON_GITHUB.md](HOW_TO_EDIT_ON_GITHUB.md));
- before every update of the website: if a test fails, the website is **not**
  updated and the old version stays online.

Run them yourself before each event (see [YEARLY_CHECKLIST.md](YEARLY_CHECKLIST.md)),
or when someone asks you to.

## What you need (one time)

1. **Python 3.** A free program the tests need.
   - Go to https://www.python.org/downloads/ and click the yellow download button.
   - Open the downloaded file to install it.
   - **Windows:** on the first install screen, tick **Add python.exe to PATH**
     before you click **Install Now**. This is important.
2. **Google Chrome** (https://www.google.com/chrome/) or **Microsoft Edge**
   (already on most Windows computers). Chromium also works. The tests use
   their own hidden window, so your open browser windows are not touched.

## Step 1: download the website files

1. Go to https://github.com/Kophya/HAI-Webpage.
2. Click the green **Code** button.
3. Click **Download ZIP**.
4. Open your **Downloads** folder and unpack the ZIP file:
   - **Windows:** right-click the file, choose **Extract All...**, then **Extract**.
   - **Mac:** double-click the file.
5. You now have a folder called `HAI-Webpage-main`. Open it.

Download a fresh ZIP each time, so you test the newest version.

## Step 2: start the tests

### On Windows

1. In the `HAI-Webpage-main` folder, double-click **run-tests.bat**.
   (If you do not see ".bat", look for the file called **run-tests** with a
   gear icon.)
2. The first time, Windows may show a blue box "Windows protected your PC".
   Click **More info**, then **Run anyway**.
3. A black window opens and the tests start.

### On a Mac

1. In the `HAI-Webpage-main` folder, double-click **run-tests.command**.
2. The first time, macOS may block it ("cannot be opened because it is from
   an unidentified developer"). Then:
   - **Right-click** the file (or hold Ctrl and click), choose **Open**, then
     click **Open** again in the box.
   - On newer Macs, if there is no **Open** button: click **Done**, open
     **System Settings > Privacy & Security**, scroll down and click
     **Open Anyway** next to the message about `run-tests.command`.
3. A Terminal window opens and the tests start.

## Step 3: wait and read the result

The tests take **about one minute**. Lines appear while they run, like:

```
[PASS] | Receipt: header is one centred block, amounts right-aligned (screen and print), fits a phone (486ms)
```

At the end you see a summary, for example `Summary: 112 / 112 passed.`,
and a box with one of these messages:

- **ALL CHECKS PASSED. The website is working.** All good.
- **SOME CHECKS FAILED. Do not publish changes until this is fixed.
  Look for lines starting with [FAIL] above.** Something is broken.

The window waits for you. When you are done reading, press any key to close it
(Windows says "Press any key to continue . . .", a Mac says
"Press any key to close this window...").

## If a check fails

1. Do not make more changes to the website.
2. Scroll up in the window and find the lines that start with `[FAIL]`.
   Under each one there is an "Error:" line.
3. Take a screenshot of these lines (Windows: press the Windows key +
   Shift + S; Mac: press Cmd + Shift + 4).
4. Run the tests once more. Sometimes a slow computer causes a failure that
   goes away.
5. If it still fails, send the screenshot to whoever helps you
   (see [GETTING_HELP.md](GETTING_HELP.md)).

## Other messages

| Message | What to do |
|---|---|
| "Python 3 is not installed on this computer." | Install Python (see above). On Windows, tick **Add python.exe to PATH**. Then try again. |
| "No compatible web browser found" | Install Google Chrome or Microsoft Edge, then try again. |
| "Could not start the test server: ports ... are all in use." | Close other test windows, or restart the computer, and try again. |
| `[TIMEOUT]` | The computer was too slow. Close other programs and try again. |
| The window opens and closes at once | Ask for help. Tell them which computer (Windows or Mac) you used. |

The tests only check the files in the downloaded folder. They never change
the real website or its bookings.
