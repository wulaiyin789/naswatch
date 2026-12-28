import json
import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
import api
import backup_status
import operations as ops


class Monitoring(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.db = self.folder / "metrics.sqlite3"
        self.now = int(time.time())
        self.device = {"timestamp": self.now}
        self.auth = {"Authorization": "Bearer " + "a" * 30}
        for ctx in (
            patch.dict(os.environ, {"NAS_NODES": "studio,../bad"}, clear=True),
            patch.object(api, "DB", self.db),
            patch.object(api, "DEVICE", self.folder / "device.txt"),
            patch.object(api, "DATA", self.folder),
            patch.object(api, "TOKEN", "a" * 30),
        ):
            ctx.start()
            self.addCleanup(ctx.stop)
        self.client = TestClient(api.app)

    def test_backup_evidence(self):
        path = self.folder / "backup.json"
        self.assertEqual(ops.backup(path, self.now), {"state": "unknown"})
        backup_status.publish(self.folder, "failed")
        self.assertEqual(ops.backup(path, self.now)["state"], "failed")
        reference = self.folder / "reference"
        reference.write_text("unchanged")
        backup_status.publish(
            self.folder, "ok", (reference, self.folder / "missing"), 1200
        )
        data = ops.backup(path, self.now + 1)
        self.assertTrue(data["canary_changed"] and data["mass_changes"])
        self.assertEqual(ops.backup(path, self.now + 200000)["state"], "late")
        ops.observe(self.db, self.device, data, self.now)
        backup_status.publish(self.folder, "ok")
        ops.observe(self.db, self.device, ops.backup(path, self.now + 1), self.now + 1)
        self.assertTrue(all(not i["closed"] for i in ops.summary(self.db)["incidents"]))
        path.write_text("{")
        self.assertEqual(ops.backup(path, self.now)["state"], "invalid")

    def test_isolation_and_auth(self):
        for url in ("/api/advice", "/api/incidents/1/ack"):
            self.assertEqual(self.client.post(url).status_code, 401)
        self.assertEqual(
            self.client.get("/api/status?node=other", headers=self.auth).status_code,
            404,
        )
        self.assertEqual(
            self.client.get(
                "/api/history?node=other&start=1&end=2", headers=self.auth
            ).status_code,
            404,
        )
        primary = self.folder / "device.txt"
        primary.write_text(f"timestamp={self.now}\ncpu=90")
        second = self.folder / "studio" / "device.txt"
        second.parent.mkdir()
        second.write_text(f"timestamp={self.now}\ncpu=42")
        ops.observe(self.db, None, {"state": "unknown"}, self.now)
        data = self.client.get("/api/status?node=studio", headers=self.auth).json()
        self.assertEqual(data["nodes"], ["primary", "studio"])
        self.assertEqual(data["device"]["cpu"], 42)
        self.assertFalse(data["operations"]["incidents"])
        for status in [200, 409]:
            self.assertEqual(
                self.client.post("/api/incidents/1/ack", headers=self.auth).status_code,
                status,
            )

    @patch("operations.notify")
    def test_delivery_and_recovery(self, send):
        os.environ["N8N_WEBHOOK"] = "https://example.invalid"
        for n in (0, 60):
            ops.observe(self.db, None, {"state": "unknown"}, self.now + n)
        send.side_effect = [TimeoutError(), None]
        for n in (0, 60, 301, 602):
            ops.deliver(self.db, "primary", self.now + n)
        self.assertEqual(send.call_count, 2)
        self.assertEqual(ops.summary(self.db)["deliveries"][0]["sent"], 1)
        ops.observe(self.db, self.device, {"state": "unknown"}, self.now + 700)
        self.assertTrue(ops.summary(self.db)["incidents"][0]["closed"])
        ops.observe(self.db, None, {"state": "unknown"}, self.now + 800)
        ops.acknowledge(self.db, 2)
        ops.deliver(self.db, "primary", self.now + 801)
        self.assertEqual(send.call_count, 2)

    def test_change_log(self):
        for value in [1, 2, 2]:
            ops.observe(
                self.db,
                {
                    **self.device,
                    "productversion": "7.2",
                    "buildnumber": 12345,
                    "smallfixnumber": value,
                },
                {"state": "unknown"},
                self.now,
            )
        self.assertEqual(len(ops.summary(self.db)["changes"]), 1)

    @patch("operations.post")
    def test_advice(self, send):
        self.assertEqual(
            self.client.post("/api/advice", headers=self.auth).status_code, 503
        )
        send.assert_not_called()
        os.environ.update(AI_CHAT_URL="https://example.invalid", AI_MODEL="example")
        send.return_value = json.dumps(
            {"choices": [{"message": {"content": "Example"}}]}
        )
        ops.observe(self.db, None, {"state": "unknown"}, self.now)
        self.assertEqual(
            self.client.post("/api/advice", headers=self.auth).json(),
            {"answer": "Example"},
        )
        self.assertIn("telemetry", str(send.call_args))
        self.assertNotIn("Bearer", str(send.call_args))

    def test_shell(self):
        for asset in [
            "/manifest.webmanifest",
            "/sw.js",
            "/icon-192.png",
            "/icon-512.png",
        ]:
            self.assertEqual(self.client.get(asset).status_code, 200)
        self.assertNotIn("__VERSION__", self.client.get("/sw.js").text)
        self.assertNotIn("window.__sample", self.client.get("/").text)
