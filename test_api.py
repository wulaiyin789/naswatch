import io, json, unittest, tempfile
from pathlib import Path
from unittest.mock import patch, Mock
import api


class TestAPI(unittest.TestCase):
    def request(self, path, token=""):
        req = Mock()
        req.makefile.return_value = io.BytesIO(
            f"GET {path} HTTP/1.0\r\nAuthorization: Bearer {token}\r\n\r\n".encode()
        )
        buf = io.BytesIO()
        req.sendall.side_effect = buf.write
        with patch.object(api, "TOKEN", "x" * 30):
            api.Handler(req, ("127.0.0.1", 5000), Mock())
        return buf.getvalue()

    def test_auth(self):
        self.assertIn(b"401 Unauthorized", self.request("/api/status"))
        self.assertIn(b"401 Unauthorized", self.request("/api/status", "x" * 29))
        self.assertIn(b"200 OK", self.request("/api/status", "x" * 30))

    def test_allowlist(self):
        for path in ("/.env", "/../README.md", "/data/latest.json", "/api/status/../"):
            self.assertIn(b"404 Not Found", self.request(path, "x" * 30))
        for path in ("/", "/ui.js", "/ui.css"):
            self.assertIn(b"200 OK", self.request(path))

    def test_data(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(
            api, "DATA", Path(folder)
        ), patch.object(api, "DEVICE", Path(folder) / "device.txt"):
            self.assertIsNone(api.snapshot()["device"])
            api.DEVICE.write_text(
                "timestamp=1234567890\nproductversion=7.4.1\nbuildnumber=90080\nsmallfixnumber=2\nsocket=tcp,1389\npackage=Photos,1.0\nignored=secret"
            )
            snap = api.snapshot()
            self.assertEqual(snap["device"]["sockets"], [["tcp", 5001]])
            self.assertEqual(snap["device"]["smallfixnumber"], 2)
            self.assertNotIn("secret", json.dumps(snap))
            (api.DATA / "latest.json").write_text("{")
            self.assertIn("report", api.snapshot()["errors"])
