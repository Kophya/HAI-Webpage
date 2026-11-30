@echo off
REM ==========================================================================
REM  Double-click this file to check that the website still works.
REM  You need: Python 3 (python.org) and Google Chrome or Microsoft Edge.
REM  It takes about one minute. Nothing on the live website is changed.
REM ==========================================================================
title HAI website tests
cd /d "%~dp0"
echo.
echo  Checking the HAI booth reservation website. This takes about a minute...
echo.

set "PYTHON="
where py >nul 2>nul && set "PYTHON=py -3"
if not defined PYTHON (
  where python >nul 2>nul && set "PYTHON=python"
)
if not defined PYTHON (
  echo  Python 3 is not installed on this computer.
  echo  Install it from https://www.python.org/downloads/ and tick
  echo  "Add python.exe to PATH" during the install, then try again.
  goto done
)

%PYTHON% run_tests.py
if errorlevel 1 (
  echo.
  echo  ************************************************************
  echo   SOME CHECKS FAILED. Do not publish changes until this is fixed.
  echo   Look for lines starting with [FAIL] above.
  echo   See docs\RUNNING_THE_TESTS.md and docs\GETTING_HELP.md
  echo  ************************************************************
) else (
  echo.
  echo  ************************************************************
  echo   ALL CHECKS PASSED. The website is working.
  echo  ************************************************************
)

:done
echo.
pause
