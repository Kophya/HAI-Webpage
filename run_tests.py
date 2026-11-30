#!/usr/bin/env python3
"""
HAI Webpage - Automated Headless Test Runner
Runs the visual diagnostics suite using standard Python libraries and local browsers.
Zero dependencies required (no pip packages needed).
"""

import os
import sys
import json
import time
import argparse
import subprocess
import threading
import glob
import shutil
import tempfile
from http.server import SimpleHTTPRequestHandler, HTTPServer

DEFAULT_PORT = 8081
test_results = None
server_should_stop = False
csp_violations = []  # Content-Security-Policy violations reported by the browser

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))


def load_site_headers():
    """Read the headers for every page ("/*" block) from the _headers file,
    so the tests run with the same security headers as the real website."""
    headers = {}
    path = os.path.join(ROOT_DIR, '_headers')
    if not os.path.exists(path):
        return headers
    in_all_pages_block = False
    with open(path, encoding='utf-8') as f:
        for line in f:
            stripped = line.strip()
            if not stripped or stripped.startswith('#'):
                continue
            if not line[0].isspace():
                # A new path line starts a new block
                in_all_pages_block = (stripped == '/*')
                continue
            if in_all_pages_block and ':' in stripped:
                name, value = stripped.split(':', 1)
                headers[name.strip()] = value.strip()
    # Ask the browser to report any policy violation back to this test server
    if 'Content-Security-Policy' in headers:
        headers['Content-Security-Policy'] += '; report-uri /csp-report'
    return headers


SITE_HEADERS = load_site_headers()


def check_vendor_files():
    """Check that every third-party file in vendor/ is exactly the pinned
    version: its SHA-256 checksum must match the table in vendor/README.md.
    Returns a list of problems in plain words ([] = all good)."""
    import hashlib
    import re
    vendor_dir = os.path.join(ROOT_DIR, 'vendor')
    readme = os.path.join(vendor_dir, 'README.md')
    if not os.path.exists(readme):
        return ['vendor/README.md is missing, so the vendor files cannot be checked.']
    with open(readme, encoding='utf-8') as f:
        # Table rows look like: | `chart.umd.min.js` | ... | `de3157...` |
        listed = dict(re.findall(r'^\|\s*`([^`]+)`\s*\|.*`([0-9a-f]{64})`\s*\|\s*$', f.read(), re.M))
    problems = []
    for path in sorted(glob.glob(os.path.join(vendor_dir, '*.js'))):
        name = os.path.basename(path)
        with open(path, 'rb') as f:
            actual = hashlib.sha256(f.read()).hexdigest()
        if name not in listed:
            problems.append(f'vendor/{name} has no SHA-256 checksum in vendor/README.md. Add a table row for it '
                            f'(its checksum is {actual}).')
        elif listed[name] != actual:
            problems.append(f'vendor/{name} is not the pinned version: its SHA-256 checksum is {actual}, '
                            f'but vendor/README.md says {listed[name]}. Put the original file back, or update '
                            f'the table if you upgraded it on purpose.')
    for name in sorted(listed):
        if name.endswith('.js') and not os.path.exists(os.path.join(vendor_dir, name)):
            problems.append(f'vendor/{name} is listed in vendor/README.md but the file is missing.')
    return problems

# Common browser installations on Windows
CHROME_PATHS = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe")
]
EDGE_PATHS = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe" # Fallback
]

# Common browser installations on a Mac (also in the user's own Applications folder)
MAC_CHROME_PATHS = [
    os.path.join(apps, app)
    for apps in ["/Applications", os.path.expanduser("~/Applications")]
    for app in ["Google Chrome.app/Contents/MacOS/Google Chrome", "Chromium.app/Contents/MacOS/Chromium"]
]
MAC_EDGE_PATHS = [
    os.path.join(apps, "Microsoft Edge.app/Contents/MacOS/Microsoft Edge")
    for apps in ["/Applications", os.path.expanduser("~/Applications")]
]

# Chrome/Chromium executables looked up on PATH (Linux)
LINUX_CHROME_NAMES = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]
LINUX_EDGE_NAMES = ["microsoft-edge", "microsoft-edge-stable"]
# Playwright-managed Chromium (e.g. cloud containers)
PLAYWRIGHT_CHROMIUM_GLOB = "/opt/pw-browsers/chromium-*/chrome-linux*/chrome"

def linux_candidates(names, include_playwright=False):
    found = [shutil.which(name) for name in names]
    found = [path for path in found if path]
    if include_playwright:
        found += sorted(glob.glob(PLAYWRIGHT_CHROMIUM_GLOB), reverse=True)
    return found

def find_browser(requested_browser=None):
    chrome_paths = CHROME_PATHS + MAC_CHROME_PATHS + linux_candidates(LINUX_CHROME_NAMES, include_playwright=True)
    edge_paths = EDGE_PATHS + MAC_EDGE_PATHS + linux_candidates(LINUX_EDGE_NAMES)
    if requested_browser == 'chrome':
        for path in chrome_paths:
            if os.path.exists(path):
                return path
        return None
    elif requested_browser == 'edge':
        for path in edge_paths:
            if os.path.exists(path):
                return path
        return None
    
    # Auto-detect (Chrome preferred, then Edge)
    for path in chrome_paths + edge_paths:
        if os.path.exists(path):
            return path
    return None

class TestResultsHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        # Suppress HTTP request logs to keep terminal output clean
        pass

    def end_headers(self):
        # Send the security headers from _headers with every response
        for name, value in SITE_HEADERS.items():
            self.send_header(name, value)
        super().end_headers()

    def do_POST(self):
        global test_results
        if self.path == '/csp-report':
            content_length = int(self.headers.get('Content-Length') or 0)
            body = self.rfile.read(content_length).decode('utf-8', 'replace')
            try:
                report = json.loads(body).get('csp-report', {})
            except ValueError:
                report = {'raw': body}
            csp_violations.append(report)
            self.send_response(204)
            self.end_headers()
        elif self.path == '/submit-results':
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            test_results = json.loads(post_data.decode('utf-8'))
            
            # Send standard response
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(b'{"status":"ok"}')
        else:
            self.send_response(404)
            self.end_headers()

    def translate_path(self, path):
        # Force serving from the workspace root (directory of this script)
        root_dir = os.path.dirname(os.path.abspath(__file__))
        translated = super().translate_path(path)
        rel = os.path.relpath(translated, os.getcwd())
        return os.path.join(root_dir, rel)

def open_server(port):
    """Start the test web server on this port, or the next free one.
    Returns (server, port actually used). Another program (or a second test
    run) may already be using the port, so try up to 20 ports after it."""
    for candidate in range(port, port + 20):
        try:
            # 127.0.0.1 = only this computer can reach the test server (not the Wi-Fi)
            return HTTPServer(('127.0.0.1', candidate), TestResultsHandler), candidate
        except OSError:
            continue
    print(f"[ERROR] Could not start the test server: ports {port} to {port + 19} are all in use.")
    print("Close other test windows and try again.")
    sys.exit(1)

def server_problem(httpd):
    """Self-check: the test server must only be reachable from this computer
    (address 127.0.0.1), never from other computers on the Wi-Fi. Returns a
    plain-language problem, or None when all is well."""
    host = httpd.server_address[0]
    if host != '127.0.0.1':
        return (f"The test server can be reached from other computers on the network "
                f"(it listens on '{host or 'every address'}' instead of 127.0.0.1). "
                f"In run_tests.py, open_server must use HTTPServer(('127.0.0.1', port), ...).")
    return None

def run_server(httpd):
    httpd.timeout = 0.5  # wake up regularly to check whether to stop
    while not server_should_stop:
        httpd.handle_request()
    httpd.server_close()

def main():
    parser = argparse.ArgumentParser(description="Automated Headless Test Runner for HAI Webpage")
    parser.add_argument("--browser", choices=["chrome", "edge", "auto"], default="auto", help="Select browser to run tests in (default: auto)")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help=f"Port to run the test server on (default: {DEFAULT_PORT})")
    parser.add_argument("--timeout", type=int, default=300, help="Maximum seconds to wait for test completion (default: 300)")
    parser.add_argument("--only", default="", help="Run only these tests: test ids separated by commas (e.g. --only admin-export-csv,receipt-content)")
    args = parser.parse_args()

    # Find the browser
    browser_path = find_browser(None if args.browser == "auto" else args.browser)
    if not browser_path:
        print("[ERROR] No compatible web browser found (Google Chrome or Microsoft Edge).")
        print("Please ensure Google Chrome, Chromium or Microsoft Edge is installed in its default location or on PATH.")
        sys.exit(1)

    print("="*60)
    print("         HAI RESERVATION WEB PAGE - AUTOMATED DIAGNOSTICS")
    print("="*60)

    # Third-party files must be exactly the pinned versions
    vendor_problems = check_vendor_files()
    if vendor_problems:
        for problem in vendor_problems:
            print(f"[FAIL] | {problem}")
    else:
        print("[*] vendor/ files match the SHA-256 checksums in vendor/README.md.")
    # Start server thread
    httpd, actual_port = open_server(args.port)
    if actual_port != args.port:
        print(f"[*] Port {args.port} is busy, using port {actual_port} instead.")
    args.port = actual_port
    problem = server_problem(httpd)
    if problem:
        httpd.server_close()
        print(f"[FAIL] | {problem}")
        print("Failure: the tests were not run, to keep this computer safe.")
        sys.exit(1)
    print("[*] Self-check: the test server is only reachable from this computer (127.0.0.1).")
    print(f"[*] Started local HTTP test server on port {args.port}.")
    server_thread = threading.Thread(target=run_server, args=(httpd,))
    server_thread.daemon = True
    server_thread.start()

    # Launch browser in headless mode
    browser_name = "Edge" if "edge" in os.path.basename(browser_path).lower() else "Chrome"
    print(f"[*] Launching {browser_name} in headless mode...")
    
    # A fresh, empty browser profile for this run, so the tests never open in
    # (or get mixed up with) a Chrome or Edge window the volunteer already has open
    profile_dir = tempfile.mkdtemp(prefix="hai-tests-")
    browser_proc = None
    try:
        cmd = [
            browser_path,
            "--headless",
            f"--user-data-dir={profile_dir}",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-gpu",
            "--no-sandbox",
            f"http://127.0.0.1:{args.port}/tests.html?auto=true" + (f"&only={args.only}" if args.only else "")
        ]
    
        browser_proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        print("[*] Running the browser test suite (tests.html) with the security headers from _headers.")
        print("[*] Waiting for results...")

        # Wait for results
        start_time = time.time()
        while test_results is None:
            if time.time() - start_time > args.timeout:
                print(f"\n[TIMEOUT] Testing exceeded limit of {args.timeout} seconds.")
                break
            time.sleep(0.5)

        # Give the browser a moment to send any late security-policy reports
        global server_should_stop
        time.sleep(1.0)
        server_should_stop = True

    finally:
        # Close the browser and remove its temporary profile, even if the run
        # was interrupted (Ctrl+C) or the browser could not start
        if browser_proc is not None:
            try:
                browser_proc.terminate()
                browser_proc.wait(timeout=2)
            except Exception:
                pass
        shutil.rmtree(profile_dir, ignore_errors=True)

    # Print results
    if test_results:
        results = test_results.get('results', [])
        passed_all = test_results.get('passed', False)
        
        print("\n" + "="*60)
        print("                    DIAGNOSTICS REPORT")
        print("="*60)
        
        passed_count = 0
        for r in results:
            status = "PASS" if r['passed'] else "FAIL"
            time_str = f"{r['duration']}ms"
            print(f"[{status}] | {r['name']} ({time_str})")
            if not r['passed']:
                print(f"         Error: {r.get('error')}")
                print(f"         Stack: {r.get('stack')}")
                print("-" * 60)
            else:
                passed_count += 1
        
        print("="*60)
        print(f"Summary: {passed_count} / {len(results)} passed.")
        print("="*60)

        # Any Content-Security-Policy violation means the site broke its own
        # security rules (e.g. an inline script) and would break when hosted.
        if csp_violations:
            print(f"[FAIL] | {len(csp_violations)} Content-Security-Policy violation(s) reported by the browser:")
            for v in csp_violations[:20]:
                print(f"         {v.get('violated-directive') or v.get('effective-directive')} blocked "
                      f"'{v.get('blocked-uri')}' on {v.get('document-uri')}")
            passed_all = False
        else:
            print("No Content-Security-Policy violations.")

        if vendor_problems:
            print(f"[FAIL] | {len(vendor_problems)} problem(s) with the files in vendor/ (see the top of this report).")
            passed_all = False

        if passed_all:
            print("Success: All diagnostics passed!")
            sys.exit(0)
        else:
            print("Failure: Some diagnostics did not pass.")
            sys.exit(1)
    else:
        print("[ERROR] No diagnostics data was received from the browser context.")
        sys.exit(1)

if __name__ == "__main__":
    main()
