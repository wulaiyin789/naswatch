from fastapi.testclient import TestClient
import metrics
import json, unittest, tempfile
from pathlib import Path
from unittest.mock import patch
import api


class TestAPI(unittest.TestCase):
    def context(self, ctx):
        value = ctx.__enter__()
        self.addCleanup(ctx.__exit__, None, None, None)
        return value

    def setUp(self):
        folder = Path(self.context(tempfile.TemporaryDirectory()))
        self.context(patch.object(api, "DB", folder / "test.db"))
        self.context(patch.object(api, "DEVICE", folder / "device.txt"))
        self.context(patch.object(api, "DATA", folder))
        self.context(patch.dict("os.environ", {}, clear=True))

    def request(self, path, token=""):
        with patch.object(api, "TOKEN", "x" * 30):
            return TestClient(api.app).get(
                path, headers={"Authorization": "Bearer " + token}
            )

    def test_auth(self):
        for path in ("/api/status", "/api/history"):
            self.assertEqual(401, self.request(path).status_code)
            self.assertEqual(401, self.request(path, "x" * 29).status_code)
        self.assertEqual(200, self.request("/api/status", "x" * 30).status_code)

    def test_allowlist(self):
        for path in (
            "/.env",
            "/../README.md",
            "/data/latest.json",
            "/api/status/../",
            "/docs",
            "/metrics.sqlite3",
        ):
            self.assertEqual(404, self.request(path, "x" * 30).status_code)
        for path in ("/", "/ui.js", "/ui.css"):
            self.assertEqual(200, self.request(path).status_code)

    def test_history(self):
        with (
            tempfile.TemporaryDirectory() as folder,
            patch.object(api, "DB", Path(folder) / "test.db"),
        ):
            stamp = 1700000000
            for offset, cpu in [(0, 20), (0, 80), (300, 40)]:
                metrics.record(
                    api.DB,
                    dict(
                        timestamp=stamp + offset,
                        cpu=cpu,
                        volumes=[dict(name="/volume1", used=1, total=4)],
                    ),
                    stamp + 600,
                )
            url = f"/api/history?start={stamp}&end={stamp + 600}"
            points = self.request(url, "x" * 30).json()["points"]
            self.assertEqual([20, 40], [p["cpu"] for p in points])
            self.assertEqual(points[0]["/volume1"], 25)
            self.assertEqual(
                self.request("/api/history?start=3&end=1", "x" * 30).status_code, 422
            )
            metrics.record(api.DB, None, stamp + 32 * metrics.DAY)
            points = metrics.series(api.DB, stamp - 3600, stamp + 600)["points"]
            self.assertEqual([30], [p["cpu"] for p in points])
            metrics.record(api.DB, None, stamp + 367 * metrics.DAY)
            self.assertFalse(
                metrics.series(api.DB, stamp - 3600, stamp + 600)["points"]
            )

    def test_data(self):
        with (
            tempfile.TemporaryDirectory() as folder,
            patch.object(api, "DATA", Path(folder)),
            patch.object(api, "DEVICE", Path(folder) / "device.txt"),
        ):
            self.assertIsNone(api.snapshot()["device"])
            api.DEVICE.write_text(
                "timestamp=1234567890\nproductversion=7.4.1\nbuildnumber=90080\nsmallfixnumber=2\nsocket=tcp,1389\npackage=Photos,1.0\ncontainer=dashboard,running,Up 3 days\nusage=dashboard,0.5%,24MiB\nrx=300\ntx=200\nignored=secret"
            )
            snap = api.snapshot()
            self.assertEqual(snap["device"]["sockets"], [["tcp", 5001]])
            self.assertEqual(snap["device"]["smallfixnumber"], 2)
            self.assertEqual(snap["device"]["containers"][0]["memory"], "24MiB")
            self.assertEqual(snap["device"]["rx"], 300)
            self.assertNotIn("secret", json.dumps(snap))
            (api.DATA / "latest.json").write_text("{")
            self.assertIn("report", api.snapshot()["errors"])

    def test_background_collection(self):
        import time

        with (
            tempfile.TemporaryDirectory() as folder,
            patch.object(api, "DB", Path(folder) / "history.db"),
            patch.object(api, "DEVICE", Path(folder) / "device.txt"),
            patch.object(api, "TOKEN", "z" * 30),
        ):
            now = int(time.time())
            api.DEVICE.write_text(f"timestamp={now}\ncpu=12\n")
            with TestClient(api.app) as client:
                for _ in range(50):
                    response = client.get(
                        f"/api/history?start={now - 600}&end={now}",
                        headers={"Authorization": "Bearer " + "z" * 30},
                    )
                    if response.json()["points"]:
                        break
                    time.sleep(0.02)
                self.assertEqual(
                    response.json()["points"], [{"timestamp": now, "cpu": 12}]
                )
                self.assertEqual(response.headers["cache-control"], "no-store")
