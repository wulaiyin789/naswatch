#!/usr/bin/env python3
"""Container entrypoint: run nas_vuln_watch.py on a schedule, keep reports in /data,
and send a push alert only when a NEW P0/P1 CVE appears (no repeat spam).

Env vars:
  INTERVAL_HOURS   default 6      how often to run
  DAYS             default 90     NVD look-back window (max 120)
  WEBHOOK_URL      optional       ntfy topic URL, Discord webhook URL, or generic JSON endpoint
  WEBHOOK_TYPE     ntfy|discord|generic (default ntfy)
  NVD_API_KEY      optional       raises NVD rate limit
  RUN_ONCE         1 = run once and exit (for Task Scheduler or testing)
"""
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from nas_vuln_watch import ID, atomic, http

DATA = os.environ.get("DATA_DIR", "/data")
HOURS = float(os.environ.get("INTERVAL_HOURS", "6"))
DAYS = os.environ.get("DAYS", "90")
URL = os.environ.get("WEBHOOK_URL", "").strip()
KIND = os.environ.get("WEBHOOK_TYPE", "ntfy").lower()
ONCE = os.environ.get("RUN_ONCE") == "1"
HERE = os.path.dirname(os.path.abspath(__file__))


def urgent(r):
    return r["kev"] or (r["cvss"] or 0) >= 9.0 or (r["epss"] or 0) >= 0.5


def notify(title, body):
    if (
        not URL
        or not URL.startswith("https://")
        or KIND not in ("discord", "generic", "ntfy")
    ):
        raise ValueError("configuration")
    if KIND == "discord":
        data = json.dumps({"content": f"**{title}**\n{body}"[:1900]}).encode()
        req = urllib.request.Request(
            URL,
            data,
            {"Content-Type": "application/json", "User-Agent": "nas-vuln-watch"},
        )
    elif KIND == "generic":
        data = json.dumps({"title": title, "message": body}).encode()
        req = urllib.request.Request(
            URL,
            data,
            {"Content-Type": "application/json", "User-Agent": "nas-vuln-watch"},
        )
    else:  # ntfy
        req = urllib.request.Request(
            URL,
            body.encode(),
            {
                "Title": title,
                "Priority": "high",
                "Tags": "warning",
                "User-Agent": "nas-vuln-watch",
            },
        )

    with http.open(req, timeout=20) as response:
        if not 200 <= response.status < 300:
            raise ValueError("delivery")


def send_new(rows, state):
    if not URL:
        return
    seen = json.loads(state.read_text()) if state.exists() else []
    if not isinstance(seen, list) or not all(ID.fullmatch(x) for x in seen):
        raise ValueError("state")
    new = [
        r for r in rows if urgent(r) and r["cve"] not in seen and ID.fullmatch(r["cve"])
    ]
    if not new:
        return
    title = f"Synology: {len(new)} new urgent CVE(s)"
    body = "\n".join(
        f"{r['priority']} {r['cve']} CVSS {r['cvss']} " + ("KEV" if r["kev"] else "")
        for r in new[:15]
    )
    notify(title, body + "\nVerify product and build in latest.md.")
    atomic(state, json.dumps(sorted(set(seen) | {r["cve"] for r in new})))


def run_once():
    folder = Path(DATA)
    folder.mkdir(exist_ok=True, parents=True)
    js, md = folder / "latest.json", folder / "latest.md"
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        fresh = Path(tmp) / "report.json"
        p = subprocess.run(
            [
                sys.executable,
                f"{HERE}/nas_vuln_watch.py",
                "--days",
                DAYS,
                "--json",
                fresh,
                "--markdown",
                md,
            ],
            stdout=subprocess.DEVNULL,
            timeout=3300,
        )
        if not fresh.exists():
            print(
                "No fresh report. Check configuration and data permissions.",
                file=sys.stderr,
            )
            return 1
        report = json.loads(fresh.read_text())
        os.replace(fresh, js)
    rows = report["cves"]
    print(
        f"[run] {len(rows)} candidates, {sum(urgent(r) for r in rows)} urgent, {len(report['warnings'])} warnings",
        flush=True,
    )
    send_new(rows, folder / "state.json")
    return p.returncode


if __name__ == "__main__":
    if "--dry-run" in sys.argv:
        sys.exit(
            subprocess.call(
                [
                    sys.executable,
                    f"{HERE}/nas_vuln_watch.py",
                    "--days",
                    DAYS,
                    "--dry-run",
                ]
            )
        )
    if not 0.1 <= HOURS <= 8760:
        sys.exit("Invalid interval")
    while True:
        start = time.monotonic()
        try:
            status = run_once()
        except Exception as e:
            print(
                "[run] report, state or push failed:", type(e).__name__, file=sys.stderr
            )
            status = 1
        if ONCE:
            sys.exit(status)
        time.sleep(max(60, HOURS * 3600 - (time.monotonic() - start)))
