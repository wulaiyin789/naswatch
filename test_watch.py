import ast
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import entrypoint as e
import nas_vuln_watch as w


class Watch(unittest.TestCase):
    def test_thresholds(self):
        for risk, score, p, expected in [
            (True, None, None, 0),
            (False, 9, 0, 1),
            (None, 2, 0.5, 1),
            (False, 7, 0.499, 2),
            (False, None, None, 3),
        ]:
            self.assertEqual(w.priority(dict(kev=risk, cvss=score, epss=p)), expected)

    def test_version(self):
        self.assertTrue(w.matches("DSM 7.4", "7.4.1"))
        self.assertFalse(w.matches("DSM 7.2.2", "7.2.1"))
        self.assertTrue(w.matches("DSM 7.2.1", "7.2.1"))

    def test_html(self):
        raw = b"<script>CVE-2024-1234</script><h2>Affected Products</h2><table><tr><td>DSM 7.4</td><td>Critical</td><td>Upgrade</td></tr></table><h2>Mitigation</h2><p>Turn off</p><h2>Detail</h2>CVE-2026-120382 CVSS3 Base Score: 9.8"
        a = w.parse_page(raw)
        self.assertEqual(a["fixed_versions"]["DSM 7.4"], "Upgrade")
        self.assertEqual(a["mitigation"], "Turn off")
        self.assertEqual(list(a["records"]), ["CVE-2026-120382"])
        self.assertNotIn("<", w.esc("<img> | [x](y)"))
        self.assertFalse(w.ID.fullmatch("CVE-2026-1234/"))
        for file in ("entrypoint.py", "nas_vuln_watch.py"):
            tree = ast.parse(Path(file).read_text())
            self.assertFalse(
                any(
                    isinstance(n, ast.Call)
                    and getattr(n.func, "id", "") in ("exec", "eval")
                    for n in ast.walk(tree)
                )
            )

    def test_blocked(self):
        with patch.object(w, "NVD", "bad://blocked"), patch.object(
            w.time, "sleep"
        ), patch.object(
            w, "feed", return_value={"Synology_SA_24_20": "DSM"}
        ), patch.object(
            w, "kev_map", return_value={"CVE-2024-10441": {"vendorProject": "Synology"}}
        ), patch.object(
            w, "epss_batch", return_value={}
        ), patch.object(
            w, "parse_page", return_value=None
        ), patch.object(
            w, "BASE", "bad://vendor/"
        ):
            doc = w.collect(90, w.DEFAULT_CPES, "7.2.1")
            self.assertEqual(doc["cves"][0]["priority"], "P0")
            self.assertIn("Incomplete coverage", w.markdown(doc))

    def test_alert(self):
        row = dict(cve="CVE-2024-10441", kev=True, priority="P0", cvss=9.8)
        with tempfile.TemporaryDirectory() as d, patch.object(
            e, "URL", "https://example.invalid"
        ), patch.object(e, "notify") as post:
            path = Path(d) / "state.json"
            post.side_effect = TimeoutError()
            with self.assertRaises(TimeoutError):
                e.send_new([row], path)
            self.assertFalse(path.exists())
            post.side_effect = None
            e.send_new([row], path)
            e.send_new([row], path)
            self.assertEqual(post.call_count, 2)
            self.assertEqual(json.loads(path.read_text()), [row["cve"]])

    def test_exit(self):
        with tempfile.TemporaryDirectory() as d, patch.object(
            w, "collect"
        ) as collect, patch.object(w, "markdown", return_value="report"), patch(
            "builtins.print"
        ):
            path = Path(d) / "report.json"
            for rows, warns, code in [
                ([], [], 0),
                ([], ["failed"], 1),
                ([dict(kev=True)], [], 2),
            ]:
                path.unlink(missing_ok=True)
                collect.return_value = dict(cves=rows, warnings=warns)
                with patch("sys.argv", ["watch", "--json", str(path), "--dry-run"]):
                    self.assertEqual(w.main(), code)
                    self.assertFalse(path.exists())
                with patch("sys.argv", ["watch", "--json", str(path)]):
                    self.assertEqual(w.main(), code)
                    self.assertEqual(json.loads(path.read_text())["cves"], rows)
