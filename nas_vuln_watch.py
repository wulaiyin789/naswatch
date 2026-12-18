#!/usr/bin/env python3
"""nas-vuln-watch: pull public CVE data for a Synology NAS and rank it.

Sources (all public, no API key required; an NVD key only raises rate limits):
  - NVD CVE API 2.0   -> CVE id, description, CVSS v3.1/v4.0 score + vector
  - CISA KEV catalog  -> "is it exploited in the wild / used by ransomware"
  - FIRST EPSS API    -> 30-day exploitation probability
  - Synology advisory RSS -> vendor severity and fixed DSM builds

Usage:
  python3 nas_vuln_watch.py --days 90                # report to stdout
  python3 nas_vuln_watch.py --days 30 --json out.json --markdown out.md
  python3 nas_vuln_watch.py --cpe cpe:2.3:o:synology:diskstation_manager
Exit code 2 if any KEV-listed, EPSS>=50% or CVSS>=9.0 item is found (handy for cron/CI alerts).
"""
import argparse
import datetime as dt
import html
import json
import os
import re
import sys
import tempfile
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path

NVD = "https://services.nvd.nist.gov/rest/json/cves/2.0"
KEV = "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json"
EPSS = "https://api.first.org/data/v1/epss"
SYN_RSS = "https://www.synology.com/api/rssfeed/security/en-global"
DEFAULT_CPES = [
    "cpe:2.3:o:synology:diskstation_manager",
]

ID = re.compile(r"CVE-[0-9]{4}-[0-9]{4,}")
SA = re.compile(r"Synology[_-]SA[_-]([0-9]{2})[_:]([0-9]{2,3})", re.I)
BASE = "https://www.synology.com/en-global/security/advisory/"
warnings = []
last_nvd = 0


def warn(msg):
    if msg not in warnings:
        warnings.append(msg)
        print("[warning]", msg, file=sys.stderr)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


http = urllib.request.build_opener(NoRedirect)


def get(url, retries=3):
    global last_nvd
    headers = {"User-Agent": "nas-vuln-watch/2.0"}
    nvd = url.startswith(NVD + "?")
    if nvd and os.getenv("NVD_API_KEY"):
        headers["apiKey"] = os.environ["NVD_API_KEY"]
    for attempt in range(retries):
        if nvd:
            time.sleep(max(0, last_nvd + 6.2 - time.monotonic()))
            last_nvd = time.monotonic()
        try:
            with http.open(
                urllib.request.Request(url, headers=headers), timeout=20
            ) as response:
                data = response.read(8000001)
                if not data or len(data) > 8000000:
                    raise ValueError("size")
                return data
        except Exception:
            if attempt + 1 == retries:
                raise
            time.sleep(2**attempt)


def guarded(name, fn, default):
    try:
        return fn()
    except Exception as exc:
        warn(f"{name} unavailable or invalid ({type(exc).__name__})")
        return default


def atomic(path, body):
    path = Path(path)
    with tempfile.NamedTemporaryFile(
        dir=path.parent, delete=False, mode="w", encoding="utf8"
    ) as f:
        try:
            f.write(body)
            f.close()
            os.replace(f.name, path)
        finally:
            Path(f.name).unlink(missing_ok=True)


def best_cvss(cve):
    m = cve.get("metrics", {})
    for key in ("cvssMetricV40", "cvssMetricV31", "cvssMetricV30"):
        if m.get(key):
            x = sorted(m[key], key=lambda i: i.get("type") != "Primary")[0]["cvssData"]
            return x["baseScore"], x.get("baseSeverity"), x.get("vectorString")
    return None, None, None


def priority(r):
    if r["kev"]:
        return 0
    if (r["cvss"] or 0) >= 9.0 or (r["epss"] or 0) >= 0.5:
        return 1
    if (r["cvss"] or 0) >= 7.0:
        return 2
    return 3


def nvd_query(params, out, allowed=None):
    start = 0
    while True:
        params.update(startIndex=start, resultsPerPage=100)
        doc = json.loads(get(NVD + "?" + urllib.parse.urlencode(params)))
        batch = doc["vulnerabilities"]
        for item in batch:
            c = item["cve"]
            cid = c["id"]
            if ID.fullmatch(cid) and (allowed is None or cid in allowed):
                out[cid] = c
        start += len(batch)
        if start >= doc["totalResults"]:
            return
        if not batch or start >= 5000:
            raise ValueError("pagination")


def kev_map():
    doc = json.loads(get(KEV))
    items = doc["vulnerabilities"]
    if not items or len(items) != doc.get("count", len(items)):
        raise ValueError("partial catalog")
    return {k["cveID"]: k for k in items if ID.fullmatch(k["cveID"])}


def epss_batch(ids):
    data = json.loads(get(EPSS + "?cve=" + ",".join(ids)))["data"]
    result = {}
    for x in data:
        p, q = float(x["epss"]), float(x["percentile"])
        if x["cve"] in ids and 0 <= p <= 1 and 0 <= q <= 1:
            result[x["cve"]] = (p, q)
    if len(result) != len(ids):
        warn("FIRST EPSS missing for some IDs")
    return result


def codes(text):
    return list(
        dict.fromkeys("Synology_SA_" + a + "_" + b for a, b in SA.findall(text))
    )


def feed():
    raw = get(SYN_RSS)
    if b"<!DOCTYPE" in raw.upper():
        raise ValueError("DTD")
    result = {}
    for item in ET.fromstring(raw).iter("item"):
        title = item.findtext("title") or ""
        for code in codes((item.findtext("link") or "") + " " + title):
            result[code] = title[:180]
    if not result:
        raise ValueError("unrecognized RSS")
    return result


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.skip = False

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.skip = True
        elif tag in (
            "tr",
            "p",
            "li",
            "div",
            "br",
            "h2",
            "h3",
            "h4",
            "h5",
            "section",
        ) and not getattr(self, "in_row", False):
            self.in_row = tag == "tr"
            self.parts.append("\n")
        elif tag in ("td", "th"):
            self.parts.append(" | ")

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.skip = False
        elif tag == "tr" or (
            tag in ("p", "li", "div", "h2", "h3", "h4", "h5", "section")
            and not getattr(self, "in_row", False)
        ):
            self.in_row = False
            self.parts.append("\n")

    def handle_data(self, s):
        if not self.skip:
            self.parts.append(" ".join(s.split()) + " ")


def parse_page(raw):
    page = Page()
    page.feed(raw.decode("utf8"))
    lines = [" ".join(s.split()).strip(" |") for s in "".join(page.parts).splitlines()]
    body = " ".join(lines)
    if "Affected Products" not in body and "Mitigation" not in body:
        raise ValueError("unrecognized advisory")
    fixes = {}
    for line in lines:
        cells = [x.strip() for x in line.split("|")]
        if len(cells) >= 3 and cells[0] not in ("Product", "Severity", "---"):
            fixes[cells[0][:100]] = cells[2][:400]
    if not fixes:
        warn("Some vendor tables could not be parsed. Check advisory links.")
    m = re.search(
        r"\bMitigation\s*:?\s*(.+?)\s+(?:Details?|References?|Revision History)\b",
        body,
        re.I,
    )
    records = {}
    parts = re.split(r"\b(" + ID.pattern + r")\b", body)
    for cid, chunk in zip(parts[1::2], parts[2::2]):
        row = records.setdefault(cid, {})
        score = re.search(r"CVSS[\d. ]*Base Score:\s*([\d.]+)", chunk, re.I)
        vector = re.search(r"CVSS:[0-9.]+/[A-Za-z0-9:/.-]+", chunk)
        sev = re.search(r"Severity:\s*([A-Za-z]+)", chunk)
        if score and 0 <= float(score[1]) <= 10:
            row.update(
                cvss=float(score[1]),
                vector=vector[0] if vector else None,
                severity=sev[1] if sev else None,
            )
    return dict(
        fixed_versions=fixes, mitigation=m[1][:1500] if m else None, records=records
    )


def collect(days, cpes, branch):
    warnings.clear()
    now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    kev = guarded("CISA KEV", kev_map, None)
    targets = {
        cid: k
        for cid, k in (kev or {}).items()
        if "synology" in k.get("vendorProject", "").lower()
    }
    nvd = {}
    for cpe in cpes:
        params = dict(
            virtualMatchString=cpe,
            lastModStartDate=(now - dt.timedelta(days=days)).isoformat(),
            lastModEndDate=now.isoformat(),
        )
        guarded("NVD search " + cpe, lambda: nvd_query(params, nvd), None)
    titles = guarded("Synology RSS", feed, {})
    if not titles:
        index = guarded(
            "Synology index", lambda: codes(get(BASE.rstrip("/")).decode()), []
        )
        titles = {code: code for code in index[:20]}
    wanted = []
    for k in targets.values():
        wanted.extend(codes(k.get("notes", "")))
    for c in nvd.values():
        for ref in c.get("references", []):
            wanted.extend(codes(ref.get("url", "")))
    wanted = list(dict.fromkeys(wanted + list(titles)))
    if len(wanted) > 40:
        warn("Advisory page limit reached")
    pages, by_id = [], {}
    for code in wanted[:40]:
        link = BASE + code
        page = dict(title=titles.get(code, code), link=link)
        pages.append(page)
        info = guarded(code, lambda: parse_page(get(link)), None)
        if info:
            page.update(info)
            for cid, metric in info["records"].items():
                by_id.setdefault(cid, []).append((page, metric))
        time.sleep(0.4)
    missing = sorted((targets.keys() | by_id.keys()) - nvd.keys())
    for i in range(0, len(missing), 50):
        ids = missing[i : i + 50]
        guarded(
            "NVD details", lambda: nvd_query(dict(cveIds=",".join(ids)), nvd, ids), None
        )
    ids = sorted(nvd.keys() | targets.keys() | by_id.keys())
    epss = {}
    for i in range(0, len(ids), 50):
        epss.update(guarded("FIRST EPSS", lambda: epss_batch(ids[i : i + 50]), {}))
    rows = []
    for cid in ids:
        c, k = nvd.get(cid, {}), (kev or {}).get(cid)
        if c.get("vulnStatus") == "Rejected" and not k:
            continue
        score, sev, vec = guarded(
            "NVD metrics", lambda: best_cvss(c), (None, None, None)
        )
        source = "NVD" if score is not None else None
        refs = []
        for page, metric in by_id.get(cid, []):
            if metric.get("cvss") is not None and (
                score is None or metric["cvss"] > score
            ):
                score, sev, vec, source = (
                    metric["cvss"],
                    metric["severity"],
                    metric["vector"],
                    "Synology",
                )
            refs.append(
                {key: page[key] for key in ("link", "fixed_versions", "mitigation")}
            )
        p, q = epss.get(cid, (None, None))
        desc = next(
            (d["value"] for d in c.get("descriptions", []) if d.get("lang") == "en"),
            (k or {}).get("shortDescription", ""),
        )
        row = dict(
            cve=cid,
            cvss=score,
            severity=sev,
            vector=vec,
            score_source=source,
            epss=p,
            epss_percentile=q,
            kev=bool(k) if kev is not None else None,
            kev_added=k and k.get("dateAdded"),
            ransomware=k and k.get("knownRansomwareCampaignUse"),
            published=c.get("published", "")[:10],
            status=c.get("vulnStatus", "Unknown"),
            description=desc[:500],
            url="https://nvd.nist.gov/vuln/detail/" + cid,
            vendor=refs,
        )
        row["priority"] = "P" + str(priority(row))
        rows.append(row)
    rows.sort(key=lambda r: (priority(r), -(r["epss"] or 0), -(r["cvss"] or 0)))
    return dict(
        generated=now.isoformat(),
        days=days,
        branch=branch,
        warnings=warnings.copy(),
        cves=rows,
        advisories=pages,
    )


def esc(value):
    text = html.escape(" ".join(str(value if value is not None else "?").split()))
    return re.sub(r"([\\`*_{}\[\]()#+!|~])", r"\\\1", text)


def matches(product, branch):
    return product.startswith("DSM ") and (branch + ".").startswith(product[4:] + ".")


def markdown(doc):
    branch = doc["branch"]
    lines = [
        "# DSM " + esc(branch),
        "",
        doc["generated"] + " · NVD modified within " + str(doc["days"]) + " days",
        "",
        "Candidate findings across Synology products. Verify installed packages and build. NVD can lag. Unknown scores can lower priority.",
        "",
    ]
    if doc["warnings"]:
        lines += (
            ["**Incomplete coverage**"]
            + ["- " + esc(w) for w in doc["warnings"]]
            + [""]
        )
    lines += [
        "| Priority | CVE | CVSS | EPSS | KEV | Ransomware | Published | NVD status |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for r in doc["cves"]:
        p = "?" if r["epss"] is None else f"{100*r['epss']:.2f}%"
        k = (
            "Yes " + (r["kev_added"] or "")
            if r["kev"]
            else ("?" if r["kev"] is None else "No")
        )
        cells = [
            r["priority"],
            f"[{r['cve']}]({r['url']})",
            esc(r["cvss"]) + " " + (r["score_source"] or ""),
            p,
            esc(k),
            esc(r["ransomware"]),
            esc(r["published"] or None),
            esc(r["status"]),
        ]
        lines.append("| " + " | ".join(cells) + " |")
    if not doc["cves"]:
        lines.append("\nNo records returned. This does not establish safety.")
    lines += ["", "## Synology advisories and mitigations"]
    for a in doc["advisories"]:
        lines += [
            "",
            f"### [{esc(a['title'])}]({a['link']})",
            ", ".join(a.get("records", {})),
            "",
        ]
        fixes = a.get("fixed_versions", {})
        selected = max((k for k in fixes if matches(k, branch)), key=len, default=None)
        for product, fix in sorted(fixes.items(), key=lambda x: x[0] != selected):
            mark = "**" if product == selected else ""
            lines.append("- " + mark + esc(product) + " — " + esc(fix) + mark)
        lines.append(
            "- Mitigation — " + esc(a.get("mitigation") or "Check advisory directly")
        )
    return "\n".join(lines) + "\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=90)
    ap.add_argument("--cpe", action="append")
    ap.add_argument("--dsm", default=os.getenv("DSM_VERSION", "7.2.1"))
    ap.add_argument("--json")
    ap.add_argument("--markdown")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    if not 1 <= a.days <= 120 or not re.fullmatch(
        r"[0-9]+\.[0-9]+(?:\.[0-9]+)?", a.dsm
    ):
        print("Use 1–120 days and a release like 7.2.1", file=sys.stderr)
        return 1
    doc = collect(a.days, a.cpe or DEFAULT_CPES, a.dsm)
    body = markdown(doc)
    print(body)
    if not a.dry_run:
        if a.markdown:
            atomic(a.markdown, body)
        if a.json:
            atomic(a.json, json.dumps(doc, indent=2, allow_nan=False))
    if any(priority(r) <= 1 for r in doc["cves"]):
        return 2
    return int(bool(doc["warnings"]))


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:
        print("Watch failed:", type(e).__name__, file=sys.stderr)
        sys.exit(1)
