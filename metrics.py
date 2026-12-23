"""Persistent, bounded monitoring history. No package or socket data stored."""
import sqlite3
import time
from contextlib import closing
from pathlib import Path

DAY = 86400


def connect(path):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=3)
    for table in ("readings", "hourly"):
        db.execute(f"""CREATE TABLE IF NOT EXISTS {table} (
            stamp INTEGER, metric TEXT, value REAL, PRIMARY KEY(stamp, metric)
        ) WITHOUT ROWID""")
    return db


def record(path, device, now=None):
    now = int(time.time()) if now is None else now
    cutoff = (now - 30 * DAY) // 3600 * 3600
    with closing(connect(path)) as db, db:
        db.execute("""INSERT OR REPLACE INTO hourly
            SELECT stamp/3600*3600, metric, avg(value) FROM readings
            WHERE stamp < ? GROUP BY stamp/3600, metric""", (cutoff,))
        db.execute("DELETE FROM readings WHERE stamp < ?", (cutoff,))
        db.execute("DELETE FROM hourly WHERE stamp < ?", (now - 365 * DAY,))
        if not device or not cutoff <= device["timestamp"] <= now:
            return
        values = {k: device[k] for k in ("cpu", "memory", "rx", "tx", "uptime")
                  if k in device}
        for vol in device.get("volumes", []):
            if vol["total"]:
                values[vol["name"]] = vol["used"] * 100 / vol["total"]
        db.executemany("INSERT OR IGNORE INTO readings VALUES (?,?,?)",
                       [(device["timestamp"], k, v) for k, v in values.items()])


def series(path, start, end):
    span = end - start
    step = 1 if span <= DAY else 900 if span <= DAY * 7 else 3600 if span <= DAY * 31 else DAY
    points = {}
    with closing(connect(path)) as db:
        for stamp, key, value in db.execute("""
            SELECT stamp/?*?, metric, round(avg(value), 2) FROM (
                SELECT * FROM readings WHERE stamp BETWEEN ? AND ?
                UNION ALL SELECT * FROM hourly WHERE stamp BETWEEN ? AND ?
            ) GROUP BY stamp/?, metric ORDER BY 1
        """, (step, step, start, end, start, end, step)):
            points.setdefault(stamp, {"timestamp": stamp})[key] = value
    return {"points": list(points.values()), "step": step}
