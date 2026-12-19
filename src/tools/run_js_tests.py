#!/usr/bin/env python3
"""Run the loaders' JavaScript tests (src/tests/js/index.html).

The page runs in a headless Chromium-based browser (chromium, google-chrome
or msedge from PATH, or --browser); the result is the first line of its
<pre id="result">, "PASS <n> of <n>" or "FAIL <n> of <n>" with the failures
below; when --dump-dom leaves stdout empty, the line harness.js logs to
the console (read back from --log-file) stands in. Exit code 0 only for PASS. build.cmd does the same on Windows with
src/tools/run-js-tests.ps1. Standard library only.
"""
import argparse
import html
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parents[2]
PAGE = ROOT / "src" / "tests" / "js" / "index.html"
BROWSERS = ("chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "msedge")


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--browser", help="path of the browser to run")
    args = ap.parse_args()
    browser = args.browser or next((b for b in map(shutil.which, BROWSERS) if b), None)
    if not browser:
        sys.exit("run_js_tests: no Chromium-based browser found; pass --browser")
    with tempfile.TemporaryDirectory() as work:
        profile = pathlib.Path(work, "profile")
        log = pathlib.Path(work, "console.log")
        # --no-sandbox: the page is the repository's own test page, and the
        # sandbox needs user namespaces that containers and CI images
        # often do not allow.
        dom = subprocess.run([browser, "--headless", "--disable-gpu", "--no-sandbox", "--no-first-run",
                              f"--user-data-dir={profile}", "--enable-logging", "--v=0", f"--log-file={log}",
                              "--dump-dom", PAGE.as_uri()],
                             capture_output=True, text=True, encoding="utf-8", timeout=120).stdout
        console = log.read_text(encoding="utf-8", errors="replace") if log.exists() else ""
    m = re.search(r'<pre id="result">(.*?)</pre>', dom, re.S)
    result = html.unescape(m.group(1)).strip() if m else ""
    if not result or result == "NOT RUN":
        m = re.search(r"EV-JS-TESTS ([A-Za-z0-9%._~!*()'-]+)", console)
        result = urllib.parse.unquote(m.group(1)).strip() if m else result
    result = result or "FAIL: the test page gave no result"
    print(result)
    sys.exit(0 if result.startswith("PASS ") else 1)


if __name__ == "__main__":
    main()
