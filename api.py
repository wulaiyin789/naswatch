"""Local read-only web server. Never accepts a target address or a filesystem path."""

import hmac, json, os, re
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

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
    for line in path.read_text().splitlines():
        k, _, v = line.partition("=")
        if k in (
            "timestamp",
            "uptime",
            "cpu",
            "memory",
            "ram",
            "buildnumber",
            "smallfixnumber",
        ) and re.fullmatch(r"\d{1,13}", v):
            d[k] = int(v)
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
    if not d.get("timestamp"):
        raise ValueError()
    return d


def snapshot():
    errors = []
    device = report = None
    try:
        device = telemetry(DEVICE)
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
        device=device,
        errors=errors,
        branch=os.getenv("DSM_VERSION", "7.2.1"),
        interval=float(os.getenv("INTERVAL_HOURS", "6")),
    )


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/api/status":
            if len(TOKEN) < 24 or not hmac.compare_digest(
                self.headers.get("Authorization", "").encode(),
                ("Bearer " + TOKEN).encode(),
            ):
                return self.send_error(401)
            try:
                payload = json.dumps(snapshot(), allow_nan=False).encode()
            except Exception:
                return self.send_error(503)
            mime = "application/json"
        elif path in ("/", "/index.html", "/ui.js", "/ui.css"):
            name = path[1:] or "index.html"
            payload = (ROOT / "dist" / name).read_bytes()
            mime = {"html": "text/html", "js": "text/javascript", "css": "text/css"}[
                name.split(".")[-1]
            ]
        else:
            return self.send_error(404)
        self.send_response(200)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
        )
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)


if __name__ == "__main__":
    if len(TOKEN) < 24 or not TOKEN.isascii():
        raise SystemExit(
            "Set an ASCII DASHBOARD_TOKEN of at least 24 characters in .env"
        )

    class Server(ThreadingHTTPServer):
        def get_request(self):
            conn, addr = super().get_request()
            conn.settimeout(10)
            return conn, addr

    Server((os.getenv("BIND", "127.0.0.1"), 8787), Handler).serve_forever()
