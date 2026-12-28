"""Local event history, incident lifecycle and opt-in outbound integrations."""

import json
import os
import sqlite3
import smtplib
import ssl
import time
import urllib.request
from contextlib import closing
from email.message import EmailMessage
import metrics


def backup(path, now):
    if not path.exists():
        return {"state": "unknown"}
    try:
        if path.stat().st_size > 8192:
            raise ValueError
        data = json.loads(path.read_text())
        stamp = data.get("last_success") if isinstance(data, dict) else None
        if (
            not isinstance(data, dict)
            or (
                not (stamp is None and data.get("state") == "failed")
                and (type(stamp) != int or not 0 < stamp <= now)
            )
            or data["state"] not in ("ok", "failed")
        ):
            raise ValueError
        threshold = int(os.getenv("BACKUP_MAX_HOURS") or "48")
        if threshold <= 0:
            raise ValueError
        state = (
            "failed"
            if data["state"] == "failed"
            else "late"
            if now - stamp > 3600 * threshold
            else "ok"
        )
        return {
            "state": state,
            "last_success": stamp,
            **{
                k: data[k]
                for k in ("canary_changed", "mass_changes")
                if type(data.get(k)) is bool
            },
        }
    except (KeyError, ValueError, TypeError, OSError):
        return {"state": "invalid"}


def conditions(device, protection, now):
    active = set()
    if not device or not 0 <= now - device["timestamp"] <= 900:
        active.add("telemetry")
    else:
        if any(
            v["total"] and v["used"] >= 0.9 * v["total"]
            for v in device.get("volumes", [])
        ):
            active.add("space")
        if any(
            c["state"] in ("dead", "restarting") for c in device.get("containers", [])
        ):
            active.add("container")
    if protection["state"] in ("late", "failed", "invalid"):
        active.add(protection["state"])
    for key in ("canary_changed", "mass_changes"):
        if protection.get(key):
            active.add(key)
    return active


def connect(path):
    db = metrics.connect(path)
    db.row_factory = sqlite3.Row
    db.execute("""CREATE TABLE IF NOT EXISTS incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, opened INTEGER,
      acknowledged INTEGER, closed INTEGER)""")
    db.execute("""CREATE TABLE IF NOT EXISTS delivery (
      incident INTEGER, channel TEXT, attempts INTEGER DEFAULT 0, stamp INTEGER DEFAULT 0,
      sent INTEGER DEFAULT 0, PRIMARY KEY(incident,channel))""")
    db.execute(
        "CREATE TABLE IF NOT EXISTS observations (kind TEXT PRIMARY KEY,value TEXT)"
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS changes (stamp INTEGER,kind TEXT,previous TEXT,current TEXT)"
    )
    return db


def channels():
    keys = {
        "n8n": ["N8N_WEBHOOK"],
        "telegram": ["TELEGRAM_TOKEN", "TELEGRAM_CHAT"],
        "email": ["SMTP_HOST", "SMTP_FROM", "SMTP_TO"],
    }
    return [k for k, fields in keys.items() if all(os.getenv(f) for f in fields)]


def observe(path, device, protection, now):
    active = conditions(device, protection, now)
    with closing(connect(path)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        if device and "telemetry" not in active:
            values = {}
            if all(
                k in device for k in ("productversion", "buildnumber", "smallfixnumber")
            ):
                values["DSM"] = (
                    "{productversion}-{buildnumber} U{smallfixnumber}".format(**device)
                )
            if "containers" in device:
                containers = device["containers"]
                values["Containers"] = (
                    f"{sum(c['state'] == 'running' for c in containers)} / {len(containers)}"
                )
            for kind, value in values.items():
                previous = db.execute(
                    "SELECT value FROM observations WHERE kind=?", (kind,)
                ).fetchone()
                if previous and previous[0] != value:
                    db.execute(
                        "INSERT INTO changes VALUES (?,?,?,?)",
                        (device["timestamp"], kind, previous[0], value),
                    )
                if not previous or previous[0] != value:
                    db.execute(
                        "INSERT OR REPLACE INTO observations VALUES (?,?)",
                        (kind, value),
                    )
        db.execute("DELETE FROM changes WHERE stamp<?", (now - 90 * 86400,))
        current = {
            r["kind"]: r["id"]
            for r in db.execute("SELECT * FROM incidents WHERE closed IS NULL")
        }
        for key in sorted(active - current.keys()):
            ident = db.execute(
                "INSERT INTO incidents(kind,opened) VALUES(?,?)", (key, now)
            ).lastrowid
            db.executemany(
                "INSERT INTO delivery(incident,channel) VALUES(?,?)",
                [(ident, c) for c in channels()],
            )
        for key in current.keys() - active:
            # Loss of evidence must not mark a prior warning resolved.
            if key in ("space", "container"):
                if "telemetry" in active or not device.get(
                    "volumes" if key == "space" else "containers"
                ):
                    continue
            elif key != "telemetry":
                if protection["state"] == "unknown" or (
                    protection["state"] == "invalid" and key != "invalid"
                ):
                    continue
                if key in ("canary_changed", "mass_changes") and key not in protection:
                    continue
            db.execute("UPDATE incidents SET closed=? WHERE id=?", (now, current[key]))
        db.execute("DELETE FROM incidents WHERE closed < ?", (now - 90 * 86400,))
        db.execute(
            "DELETE FROM delivery WHERE incident NOT IN (SELECT id FROM incidents)"
        )


def summary(path):
    with closing(connect(path)) as db:
        return {
            "changes": [
                dict(r)
                for r in db.execute(
                    "SELECT * FROM changes ORDER BY stamp DESC LIMIT 50"
                )
            ],
            "incidents": [
                dict(r)
                for r in db.execute(
                    "SELECT * FROM incidents ORDER BY closed IS NULL DESC,id DESC LIMIT 200"
                )
            ],
            "deliveries": [
                dict(r)
                for r in db.execute(
                    "SELECT * FROM delivery ORDER BY incident DESC LIMIT 50"
                )
            ],
            "channels": channels(),
            "ai": bool(os.getenv("AI_CHAT_URL") and os.getenv("AI_MODEL")),
        }


def acknowledge(path, ident):
    with closing(connect(path)) as db, db:
        return db.execute(
            "UPDATE incidents SET acknowledged=? WHERE id=? AND acknowledged IS NULL AND closed IS NULL",
            (int(time.time()), ident),
        ).rowcount


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def post(url, payload, key=None):
    if not url.startswith("https://"):
        raise ValueError("HTTPS required")
    headers = {"Content-Type": "application/json"}
    if key:
        headers["Authorization"] = "Bearer " + key
    req = urllib.request.Request(url, json.dumps(payload).encode(), headers)
    with urllib.request.build_opener(NoRedirect()).open(req, timeout=10) as response:
        if not 200 <= response.status < 300:
            raise ValueError
        return response.read(65536)


def notify(channel, device, event):
    env = os.environ
    message = f"NASwatch {device} · {event['kind']} · #{event['incident']}"
    if channel == "n8n":
        post(
            env["N8N_WEBHOOK"],
            dict(
                device=device,
                kind=event["kind"],
                incident=event["incident"],
                opened=event["opened"],
            ),
        )
    elif channel == "telegram":
        post(
            "https://api.telegram.org/bot" + env["TELEGRAM_TOKEN"] + "/sendMessage",
            {"chat_id": env["TELEGRAM_CHAT"], "text": message},
        )
    elif channel == "email":
        msg = EmailMessage()
        msg["From"], msg["To"], msg["Subject"] = (
            env["SMTP_FROM"],
            env["SMTP_TO"],
            message,
        )
        msg.set_content(message)
        with smtplib.SMTP_SSL(
            env["SMTP_HOST"],
            int(env.get("SMTP_PORT") or 465),
            timeout=10,
            context=ssl.create_default_context(),
        ) as client:
            if env.get("SMTP_USER"):
                client.login(env["SMTP_USER"], env["SMTP_PASSWORD"])
            client.send_message(msg)
    else:
        raise ValueError


def deliver(path, device, now):
    with closing(connect(path)) as db:
        jobs = db.execute(
            """SELECT d.*,i.kind,i.opened FROM delivery d JOIN incidents i ON d.incident=i.id
          WHERE i.closed IS NULL AND i.acknowledged IS NULL AND sent=0 AND attempts<3 AND stamp<=?
          ORDER BY attempts,incident LIMIT 3""",
            (now - 300,),
        ).fetchall()
        for job in jobs:
            if job["channel"] not in channels():
                continue
            try:
                notify(job["channel"], device, job)
                sent = 1
            except Exception:
                sent = 0
            with db:
                db.execute(
                    "UPDATE delivery SET stamp=?,sent=?,attempts=attempts+1 WHERE incident=? AND channel=?",
                    (now, sent, job["incident"], job["channel"]),
                )


def advice(path, zh):
    counts = summary(path)
    if not counts["ai"]:
        raise ValueError
    kinds = [r["kind"] for r in counts["incidents"] if not r["closed"]]
    prompt = (
        "Explain these NAS monitoring signals, uncertainty and safe read-only checks in "
        + ("Traditional Chinese" if zh else "English")
        + ". No commands. Signals: "
        + json.dumps(kinds)
    )
    result = post(
        os.environ["AI_CHAT_URL"],
        {
            "model": os.environ["AI_MODEL"],
            "messages": [{"role": "user", "content": prompt}],
            "max_tokens": 450,
        },
        os.getenv("AI_KEY"),
    )
    answer = json.loads(result)["choices"][0]["message"]["content"]
    if not isinstance(answer, str) or not answer.strip():
        raise ValueError
    return answer[:4000]
