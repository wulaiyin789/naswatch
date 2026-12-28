"""Local read-only web server. Never accepts a target address or a filesystem path."""

import hmac, json, os, re
from pathlib import Path
import logging
import sqlite3
import threading
import time
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
import metrics
import operations

ROOT = Path(__file__).resolve().parent
DATA = Path(os.getenv("DATA_DIR", ROOT / "data"))
DEVICE = Path(os.getenv("DEVICE_FILE", ROOT / "telemetry/device.txt"))
TOKEN = os.getenv("DASHBOARD_TOKEN", "")


def telemetry(path):
    if not path.exists():
        return None
    if path.stat().st_size > 1024 * 1024:
        raise ValueError()
    d = dict(sockets=[], volumes=[], packages=[], read=[])
    usage = {}
    for line in path.read_text().splitlines():
        k, _, v = line.partition("=")
        if k in (
            "timestamp",
            "uptime",
            "rx",
            "tx",
            "cpu",
            "memory",
            "ram",
            "buildnumber",
            "smallfixnumber",
        ) and re.fullmatch(r"\d{1,13}", v):
            if k not in ("cpu", "memory") or int(v) <= 100:
                d[k] = int(v)
        if k == "containers" and v == "ok":
            d.setdefault("containers", [])
        if k == "container" and re.fullmatch(
            r"[a-zA-Z0-9_.-]{1,128},[a-z]+(?:,[a-zA-Z0-9 ]{0,64})?", v
        ):
            name, state, *up = v.split(",")
            d.setdefault("containers", []).append(
                dict(name=name, state=state, uptime=up[0] if up else "")
            )
        if k == "usage" and re.fullmatch(
            r"[a-zA-Z0-9_.-]{1,128},[0-9.]+%,[0-9.]+[a-zA-Z]+", v
        ):
            name, cpu, memory = v.split(",")
            usage[name] = dict(cpu=cpu, memory=memory)
        if k == "productversion" and re.fullmatch(r"\d+\.\d+(?:\.\d+)?", v):
            d[k] = v
        if k == "read" and v in ("tcp", "tcp6", "udp", "udp6"):
            d[k].append(v)
        if k == "socket" and re.fullmatch(r"(tcp|udp)6?,[\dA-Fa-f]{4}", v):
            p, x = v.split(",")
            d["sockets"].append([p, int(x, 16)])
        if k == "volume" and re.fullmatch(r"/volume\d+,\d+,\d+,\d+", v):
            name, total, used, free = v.split(",")
            d["volumes"].append(
                dict(name=name, total=int(total), used=int(used), free=int(free))
            )
        if k == "package" and re.fullmatch(r"[\w.+-]+,[\w.+-]+", v):
            d["packages"].append(v.split(","))
    for container in d.get("containers", []):
        container.update(usage.get(container["name"], {}))
    if not d.get("timestamp"):
        raise ValueError()
    return d


def snapshot(node="primary"):
    source, _ = locations(node)
    errors = []
    device = report = None
    try:
        device = telemetry(source)
    except (OSError, ValueError):
        errors.append("device")
    try:
        path = DATA / "latest.json"
        if path.exists():
            if path.stat().st_size > 16000000:
                raise ValueError()
            report = json.loads(path.read_text())
            if not isinstance(report, dict) or not all(
                isinstance(report.get(k), list)
                for k in ("warnings", "cves", "advisories")
            ):
                raise ValueError()
            for r in report["cves"]:
                if not isinstance(r, dict) or not re.fullmatch(
                    r"CVE-[0-9]{4}-[0-9]{4,}", str(r.get("cve"))
                ):
                    raise ValueError()
    except (OSError, ValueError):
        errors.append("report")
        report = None
    return dict(
        report=report,
        nodes=nodes(),
        device=device,
        errors=errors,
        branch=os.getenv("DSM_VERSION", "7.2.1"),
        interval=float(os.getenv("INTERVAL_HOURS", "6")),
    )


DB = Path(os.getenv("HISTORY_DIR", ROOT / "history")) / "metrics.sqlite3"


def nodes():
    names = os.getenv("NAS_NODES", "").split(",")
    return list(
        dict.fromkeys(
            ["primary"]
            + [
                name.strip()
                for name in names
                if re.fullmatch(r"[A-Za-z0-9_-]{1,32}", name.strip())
            ]
        )
    )[:8]


def locations(node):
    if node not in nodes():
        raise HTTPException(404, "Unknown device")
    if node == "primary":
        return DEVICE, DB
    return DEVICE.parent / node / "device.txt", DB.parent / node / "metrics.sqlite3"


def recorder(stop):
    while not stop.is_set():
        for node in nodes():
            if stop.is_set():
                return
            source, path = locations(node)
            try:
                now = int(time.time())
                try:
                    device = telemetry(source)
                except (ValueError, OSError):
                    device = None
                metrics.record(path, device, now)
                operations.observe(
                    path,
                    device,
                    operations.backup(source.with_name("backup.json"), now),
                    now,
                )
                failed.discard(node)
                operations.deliver(path, node, now)
            except (OSError, ValueError, sqlite3.Error):
                failed.add(node)
                logging.warning(
                    "Cannot record history for %s. Check telemetry and history permissions.",
                    node,
                )
        stop.wait(60)


failed = set()


@asynccontextmanager
async def lifespan(app):
    stop = threading.Event()
    worker = threading.Thread(target=recorder, args=(stop,), daemon=True)
    worker.start()
    try:
        yield
    finally:
        stop.set()
        worker.join(timeout=4)


app = FastAPI(
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
    redirect_slashes=False,
)


@app.middleware("http")
async def headers(request: Request, call_next):
    if request.url.path.startswith("/api/") and (
        len(TOKEN) < 24
        or not TOKEN.isascii()
        or not hmac.compare_digest(
            request.headers.get("authorization", "").encode(),
            ("Bearer " + TOKEN).encode(),
        )
    ):
        response = JSONResponse({"detail": "Unauthorized"}, status_code=401)
    else:
        response = await call_next(request)
    response.headers.update(
        {
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
        }
    )
    return response


@app.get("/api/status")
def status(node: str = "primary"):
    source, path = locations(node)
    try:
        data = snapshot(node)
        data["backup"] = operations.backup(
            source.with_name("backup.json"), int(time.time())
        )
        try:
            data["operations"] = operations.summary(path)
        except (sqlite3.Error, OSError):
            data["errors"].append("operations")
        return JSONResponse(data)
    except (ValueError, OSError):
        raise HTTPException(503, "Snapshot unavailable")


@app.get("/api/history")
def history(start: int, end: int, node: str = "primary"):
    _, path = locations(node)
    if (
        not 0 <= start < end <= int(time.time()) + 300
        or end - start > 366 * metrics.DAY
    ):
        raise HTTPException(422, "Invalid range")
    try:
        return {**metrics.series(path, start, end), "failed": node in failed}
    except (OSError, sqlite3.Error):
        raise HTTPException(503, "History unavailable")


@app.post("/api/incidents/{ident}/ack")
def ack(ident: int, node: str = "primary"):
    _, path = locations(node)
    try:
        updated = 0 < ident < 2**63 and operations.acknowledge(path, ident)
    except (OSError, sqlite3.Error):
        raise HTTPException(503, "Incident store unavailable")
    if not updated:
        raise HTTPException(409, "Incident is not open")
    return {"acknowledged": True}


@app.post("/api/advice")
def advice(node: str = "primary", zh: bool = False):
    _, path = locations(node)
    try:
        return {"answer": operations.advice(path, zh)}
    except Exception:
        raise HTTPException(503, "Assistant unavailable")


@app.get("/")
def index():
    return FileResponse(ROOT / "dist/index.html")


@app.get("/{name}")
def asset(name: str):
    if name not in (
        "index.html",
        "ui.css",
        "ui.js",
        "sw.js",
        "manifest.webmanifest",
        "icon-192.png",
        "icon-512.png",
    ):
        raise HTTPException(404)
    return FileResponse(ROOT / "dist" / name)


if __name__ == "__main__":
    import uvicorn

    if len(TOKEN) < 24 or not TOKEN.isascii():
        raise SystemExit(
            "Set an ASCII DASHBOARD_TOKEN of at least 24 characters in .env"
        )
    uvicorn.run(
        app,
        host=os.getenv("BIND", "127.0.0.1"),
        port=8787,
        access_log=False,
        proxy_headers=False,
    )
