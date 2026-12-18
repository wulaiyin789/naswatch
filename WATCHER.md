# Watcher reference · follow README.md first for dashboard installation

Runs immediately and every six hours. Reads public feeds only. It never logs in to DSM, probes your network, installs updates or changes your ASUS router. No Python dependencies beyond Python 3.10+ and its standard library.

## Install on DSM 7.2.1 or 7.4.1

1. Install Container Manager. Extract the archive into /volume1/docker/nas-vuln-watch (adjust the volume as needed). Keep the empty data folder and .dockerignore. The project folder must contain Dockerfile, compose.yaml and both Python programs directly.
2. Use a dedicated unprivileged DSM account. Replace the example NAS_USER value in .env with its numeric UID and GID. Check with `id username` in a trusted local administrator session. Grant that account traversal on the parent and write access to data. Restrict other users. Never mount the Docker socket.
3. Set DSM_VERSION to the release only, initially 7.2.1. This highlights matching rows. The query already covers all DSM releases, even after upgrades. After moving to 7.4.1, change that one value to 7.4.1 and recreate the project. Preserve data. No code edits required. The dashboard can also read the locally collected release from the telemetry directory.
4. Optional alerts use WEBHOOK_TYPE ntfy, discord or generic. Supply WEBHOOK_URL through a private project .env or injected environment, and optionally NVD_API_KEY. Keep .env owner-only, outside shared backups and commits. Container administrators can inspect environment variables. Use a direct HTTPS endpoint without redirects. For ntfy, subscribe to a long random private topic on your phone and use its HTTPS URL. An empty URL means reports only.
5. Open Container Manager → Project → Create. Choose /docker/nas-vuln-watch and the existing Compose file. If the picker requires docker-compose.yml, rename compose.yaml to docker-compose.yml. Build and start. Equivalent terminal command in that folder is `docker compose up -d --build`.
6. Check the project log and data/latest.md and data/latest.json. Allow several minutes for rate limits and retries. Confirm the timestamp advances and investigate all incomplete coverage warnings. A stale report may indicate a stopped watcher. The watcher requires no inbound ports. The separate dashboard uses a loopback port. Allow outbound HTTPS to services.nvd.nist.gov, www.cisa.gov, api.first.org, www.synology.com and any configured push endpoint. Image builds also need registry access.

## Usage and tests

From the extracted folder, run these commands with Python 3.10 or later.

```sh
python3 -m unittest -v
python3 nas_vuln_watch.py --days 90 --dsm 7.2.1 --dry-run
python3 nas_vuln_watch.py --days 90 --dsm 7.4.1 --json data/latest.json --markdown data/latest.md
docker compose config -q
```

Dry runs read feeds and print to stdout without writing reports or delivering alerts. For DSM Task Scheduler without Docker, schedule the following every six hours as the unprivileged account. Use only one scheduler per data folder.

```sh
cd /volume1/docker/nas-vuln-watch || exit 1
RUN_ONCE=1 DATA_DIR="$PWD/data" DSM_VERSION=7.2.1 python3 entrypoint.py
```

Task Scheduler needs Python and its own environment. It does not load Compose .env. To test delivery without touching production state, use a separate temporary DATA_DIR and RUN_ONCE=1 with your webhook in the environment. This sends a real summary only if urgent candidates exist. Failed deliveries remain eligible next cycle if still present. A timeout after server acceptance can cause a duplicate. One summary per batch lists up to 15 IDs, with the complete set in the report. State tracks successfully notified IDs, so a later P1 to P0 change does not repeat an alert.

## Interpretation

- P0 means CISA KEV. Verify applicability and patch or mitigate today.
- P1 means CVSS at least 9 or EPSS at least 50%. P2 means CVSS at least 7 below P1. P3 includes unscored records. EPSS breaks priority ties before CVSS.
- One-shot exit codes are 2 for urgent findings even with warnings, 1 for failures or incomplete coverage without urgent findings, and 0 for complete runs without urgent findings. The continuously running scheduler logs results and keeps running.
- NVD uses last modification within 1–120 days. Repeat --cpe to replace the DSM search with other CPE prefixes. The independent Synology KEV and advisory checks remain active. The watcher includes vendor-wide candidates, including other products and packages. Confirm the exact installed version under Control Panel → Info Center and in Package Center. Bold rows show the closest matching branch in each advisory. They do not establish vulnerability or patch status.
- Vendor RSS and referenced pages supplement delayed NVD enrichment. At most 40 pages per run. NVD v4, v3.1 and v3.0 are preferred in that order. A higher parsed vendor score takes precedence. Missing scores or source outages can lower priority. Vendor table and mitigation extraction is best effort. Follow the original link to verify details. A missing mitigation field does not mean none exists.
- Review the dated verified-findings.md as a partial replay of published data. The live watcher never reads that file. Update data automatically every six hours. Separately refresh the base image and rebuild periodically with `docker compose build --pull && docker compose up -d`. Recheck the feed parsers after vendor site changes.

## Defence plan for the ASUS RT-AX86U Pro

1. Check DSM and packages today, enable important security updates and verify a restorable backup. Use the [Download selector](https://www.synology.com/en-global/support/download/) for the supported upgrade path.
2. From the LAN, review WAN → Virtual Server / Port Forwarding for every rule targeting the NAS, including unusual external ports. Confirm local access before removing direct DSM, SSH, SMB and unused forwards. Check IPv6 exposure separately. Disable UPnP, QuickConnect and packages you do not use. Test private remote access through WireGuard or Tailscale before retiring any remote access you depend on.
3. Allow trusted LAN and VPN sources in DSM Firewall. Verify access before applying default deny. Enable Auto Block and MFA, use a separate administrator and disable the default admin account.
4. If adding a separate gateway later, isolate the NAS on a VLAN using OPNsense. Start Suricata in alert mode and review false positives before blocking. Consider CrowdSec and send syslog to an independent Wazuh host.
5. Use protected Btrfs snapshots where supported, maintain an offline or immutable off-site copy, and test restores. A watcher on the NAS cannot report its own outage. Move monitoring off-device or add an independent heartbeat check later.
