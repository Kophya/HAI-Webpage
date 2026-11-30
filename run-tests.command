#!/bin/bash
# ==========================================================================
#  Double-click this file (on a Mac) to check that the website still works.
#  You need: Python 3 (python.org) and Google Chrome or Microsoft Edge.
#  It takes about one minute. Nothing on the live website is changed.
#  The first time, macOS may block it: right-click the file, choose Open,
#  then Open again.
# ==========================================================================
cd "$(dirname "$0")" || exit 1
echo
echo "  Checking the HAI booth reservation website. This takes about a minute..."
echo

if ! command -v python3 >/dev/null 2>&1; then
  echo "  Python 3 is not installed on this computer."
  echo "  Install it from https://www.python.org/downloads/ and try again."
else
  if python3 run_tests.py; then
    echo
    echo "  ************************************************************"
    echo "   ALL CHECKS PASSED. The website is working."
    echo "  ************************************************************"
  else
    echo
    echo "  ************************************************************"
    echo "   SOME CHECKS FAILED. Do not publish changes until this is fixed."
    echo "   Look for lines starting with [FAIL] above."
    echo "   See docs/RUNNING_THE_TESTS.md and docs/GETTING_HELP.md"
    echo "  ************************************************************"
  fi
fi

echo
read -n 1 -s -r -p "  Press any key to close this window..."
echo
