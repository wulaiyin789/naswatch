"""Run after a backup job on the device. Only summary signals leave the job."""

import argparse
import filecmp
import json
import os
from pathlib import Path
import tempfile
import time


def publish(folder, state, canary=None, changes=None, threshold=1000):
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / "backup.json"
    if state == "ok":
        last = int(time.time())
    else:
        try:
            last = json.loads(target.read_text())["last_success"]
        except (OSError, ValueError, TypeError, KeyError):
            last = None
    report = {"state": state, "last_success": last}
    if canary:
        reference, live = map(Path, canary)
        if not reference.is_file() or reference.resolve() == live.resolve():
            raise ValueError("Use a separate, readable canary reference")
        report["canary_changed"] = not live.is_file() or not filecmp.cmp(
            reference, live, shallow=False
        )
    if changes is not None:
        if changes < 0 or threshold <= 0:
            raise ValueError("Invalid change count or threshold")
        report["mass_changes"] = changes >= threshold
    with tempfile.NamedTemporaryFile(mode="w", dir=folder, delete=False) as tmp:
        json.dump(report, tmp)
    os.replace(tmp.name, target)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("state", choices=["ok", "failed"])
    parser.add_argument("--canary", nargs=2, metavar=("REFERENCE", "LIVE"))
    parser.add_argument(
        "--changes", type=int, help="Changed file count reported by the backup job"
    )
    parser.add_argument("--threshold", type=int, default=1000)
    args = parser.parse_args()
    publish(Path(__file__).resolve().parent / "telemetry", **vars(args))
