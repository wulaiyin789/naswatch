# NASwatch Security Monitoring Panel

Open **NASwatch-preview.html** locally to explore the dashboard without credentials. The preview combines seven public CVE records from the dated partial replay with a **fictional device snapshot**. It never loads NAS data. Use the installed dashboard for real checks.

直接開啟 **NASwatch-preview.html** 即可試用。預覽使用七筆公開漏洞資料及模擬裝置數據，並不代表你的 NAS 狀態。請安裝正式版以檢查實際資料。

## Preview
![Preview](./NASwatch-wireframe.png)
Open [NASwatch-preview.html](./NASwatch-preview.html) in a browser. The device, history and container readings are simulated. Use the sidebar or press Cmd/Ctrl + K to search findings.

## Install on DSM

1. Back up the existing project. Stop the old watcher before replacing its files. Extract this archive into a separate folder first. Copy the contents to /volume1/docker/nas-vuln-watch, adjusting the volume if necessary. Preserve the old data and .env, including state.json. Include dist, .dockerignore, data and telemetry. The prebuilt React/Tailwind interface needs no Node installation on the NAS.
2. Give a dedicated non-root account access to the project, write permissions on data, telemetry and history (create these three folders before starting Compose), and read access to the collection script. Restrict the folder to trusted users. Check the account UID and GID using `id username`. Sample values are placeholders.
3. Copy .env.example to .env only if you have no .env yet. Set NAS_USER to the numeric UID:GID and DSM_VERSION to your release. Generate a unique random token locally with a password manager or `openssl rand -hex 32`. Set DASHBOARD_TOKEN to that value. The API requires at least 24 ASCII characters. Keep this file private. Never use your DSM password. Keep optional webhook and NVD values private.
4. In Container Manager → Project, select this folder and compose.yaml. If required, rename it docker-compose.yml. Rebuild both services, including when upgrading an existing project. From a trusted shell in the project directory, the equivalent is `docker compose up -d --build`. Confirm both services are running. The first report can take several minutes. See WATCHER.md for feed and webhook settings.
5. For automatic device status, in Control Panel → Task Scheduler create a scheduled user-defined script under the **same account** every five minutes. Use this command, adapting the path.

```sh
/bin/sh /volume1/docker/nas-vuln-watch/collect.sh
```

Run it once manually and verify telemetry/device.txt is updated. To inspect output without replacing the snapshot, append `--dry-run`. The collector runs on DSM outside Docker. It reads the DSM version file, selected /proc values, volume space and readable package metadata. No process names, remote addresses, credentials or packet contents are collected. Missing permissions, DSM changes or a different host layout can leave fields empty. Do not elevate the task to root. If you skip collection, use Device → Manual build check and enter the actual update suffix, including zero only for a confirmed base release.

6. The dashboard maps to **127.0.0.1:8787 on the NAS**. On a trusted Mac with existing authorized SSH access, run the following with your account and private NAS address. Keep the terminal open. Use a private LAN or VPN and verify the SSH host key. Do not forward SSH or 8787 on the ASUS router.

```sh
ssh -N -L 127.0.0.1:8787:127.0.0.1:8787 your-user@your-nas-lan-address
```

Open [http://127.0.0.1:8787](http://127.0.0.1:8787) on that Mac and enter the dashboard token. It stays in session storage until logout or tab closure. When SSH is unavailable, an existing private HTTPS reverse proxy with access controls can point to the NAS loopback address. Do not publish a public proxy. On older Docker engines, loopback publishing alone may not isolate the same LAN. Limit access with your firewall and trusted network. [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/)

## History and optional containers

- The dashboard polls the saved snapshot every minute even with the browser closed. Duplicate timestamps are ignored. It keeps about 30 days of detailed readings and hourly averages up to 365 days. Back up the history directory with the dashboard stopped. No existing watcher state migration is required.
- Select CPU and memory, network or a volume on Overview or Device health. Longer ranges use averages. Gaps between missing buckets stay blank. Network rates sample approximately one second across all non-loopback interfaces, so virtual links can double count activity.
- Container collection is off by default. Only if the scheduled account already has Docker access, prefix the existing scheduled command with `COLLECT_CONTAINERS=1`. Names, state and uptime appear after the next snapshot. CPU and memory require working Docker stats and the timeout utility. Do not grant extra privileges or mount the Docker socket. Names and readings will be included in the private JSON export.
- This upgrade needs the updated dashboard image. Building that image requires access to Python packages. Roll back by restoring your previous project and configuration while keeping the separate history folder.

## Reading the results

- The dashboard mounts data/latest.json and telemetry/device.txt read-only. It writes metrics to history/metrics.sqlite3. The browser reloads every minute. Refresh rereads saved results. The watcher updates public feeds every six hours. A snapshot older than 15 minutes or a report overdue by an hour is flagged. Verify timestamps before relying on them.
- The most specific matching DSM row is used. Only an exact release in a recognizable fixed build is compared. “Below fix” is a reason to investigate. “Meets build” refers only to that threshold. “Review” covers unsupported, ambiguous and package-specific cases. “Check build” means the installed build is incomplete. No patch is installed. For matching package names (case and whitespace ignored), numeric versions of the same format are compared only against a single explicit threshold. Check the vendor link for applicability, package versions and workarounds. English advisory text is preserved.
- The dashboard prefers complete collector data. After upgrading to DSM 7.4.1, verify the snapshot, update DSM_VERSION in .env and recreate both services for consistent report highlighting. Clear outdated manual overrides. Priority counts and webhook alerts include vendor-wide candidates even when a build meets the threshold.
- Under Exposure, record each enabled ASUS rule targeting this NAS and its translated internal port. Add TCP and UDP separately. Example only — TCP WAN 8443 to NAS 5001. A matching protocol and port indicates a possible path, even when a firewall prevents traffic. No match does not rule out reverse proxies, IPv6, UPnP, Docker NAT or QuickConnect. No external probes, automated router access or host changes are performed. Local sockets can be incomplete. A version match alone does not establish vulnerability or public reachability.
- Manual entries, UI preferences and rules stay in the current browser profile. Remove records or clear site data on shared machines. Export contains private package, port and build information, plus all records and the filtered selection. It omits the login token. Treat exports as sensitive. The storage card shows the first visible volume. For SMART, RAID and real drive health use DSM Storage Manager.

## 繁體中文安裝與使用

1. 先備份並停止舊專案。解壓縮到 /volume1/docker/nas-vuln-watch，保留原本的 data、state.json 及 .env。確認 dist、telemetry 和隱藏檔都已複製。NAS 不需要安裝 Node.js。
2. 使用非 root 帳戶，先建立 data、telemetry、history 三個資料夾，確認帳戶有寫入權限。將 .env.example 複製為 .env，已有設定則合併。填寫實際的 NAS_USER（UID:GID）、DSM_VERSION 及隨機 DASHBOARD_TOKEN。可用密碼管理器或上方 openssl 指令產生。請勿使用 DSM 密碼。
3. 在 Container Manager 的「專案」選擇此目錄及 compose.yaml，重新建置並啟動兩個服務。監控程式預設每六小時更新漏洞資料。
4. 在「控制台 → 工作排程器」使用相同帳戶，每五分鐘執行上方 collect.sh 指令。先手動執行一次，檢查 telemetry/device.txt。若沒有收集器，請在「裝置 → 手動核對版本」輸入完整版本、組建及更新編號。
5. 透過已獲授權的內網或 VPN，使用上方 SSH 通道指令，替換帳戶及 NAS 內網位址。開啟 http://127.0.0.1:8787，輸入面板憑證。按「繁中」切換語言，太陽或月亮切換主題。請勿在 ASUS 路由器對外轉送 SSH 或 8787。
6. 在「對外曝露」輸入 ASUS 指向 NAS 的轉送規則。相符只代表可能曝露，不能確認公網可連線。另行檢查 IPv6、防火牆、反向代理、UPnP 及 QuickConnect。規則只保存在此瀏覽器，不會更改路由器。匯出的 JSON 含敏感系統資料，請妥善保管。
7. 「低於修補版本」表示應優先核對公告。達到某個組建要求並不保證整台 NAS 安全。升級 DSM 後請核對快照，更新 .env 的 DSM_VERSION 並重建服務。套件漏洞須另行比對，硬碟及 RAID 健康狀態請查看「儲存空間管理員」。

8. 歷史資料儲存於 history/metrics.sqlite3。保留約 30 天詳細記錄及最長 365 天的每小時平均值。網絡流量包含虛擬介面，可能重複計算。容器收集預設關閉。只有排程帳戶已有 Docker 權限時，才可在排程指令前加入 `COLLECT_CONTAINERS=1`。請勿為此提升權限。匯出檔也會包含容器名稱及數據。

## Monitoring and incident response

Try `yarn dev` with the simulated **primary** and **studio** devices. For production, keep the existing .env, telemetry, data and history folders, copy the updated project including dist, and rebuild the dashboard with `docker compose up -d --build dashboard`. The dashboard adds tables to its SQLite database automatically. Back up history with the dashboard stopped before upgrading. No additional channels or AI integrations are enabled by default.

- **Overview → Edit layout** lets you show, hide, drag or move four widgets with arrows. Preferences, manual DSM versions and forwarding rules are separate per device in the current browser.
- **Exposure → Network map** shows the forwarding, socket and container records available locally. Select a stage for details. Dotted lines indicate review order only. There is no automatic container-to-port mapping or public connectivity check.
- **Incidents** records missing or stale telemetry (15 minutes), 90% volume usage, dead or restarting containers, backup errors and change indicators. Each category opens once per device and closes when a later observation clears it. Acknowledging updates local history and stops pending retries. It does not repair the underlying problem. Device changes track the DSM build and running container count. Closed records and changes are retained for 90 days. The dashboard shows the latest 200 incidents, 50 changes and 50 deliveries.
- **Backups** reads telemetry/backup.json. Without a job report, the last backup is unknown. NASwatch does not start backups or restore files. Confirm usable recovery with a separate restore test.

### Reporting backup outcomes

Run the included Python 3 helper from a trusted backup completion hook with the actual job result. Choose only the matching command. Running the success command manually will report a successful backup even if no backup ran.

```sh
python3 /volume1/docker/naswatch/backup_status.py ok
python3 /volume1/docker/naswatch/backup_status.py failed
```

Use the actual install path. The helper preserves the last success timestamp on failure. Optionally add `--canary REFERENCE LIVE` to compare a small trusted reference with a monitored copy, and `--changes COUNT --threshold 1000` for a changed-file count reported by the backup software. Missing or different live files raise a canary warning. Counts at or above the threshold raise a bulk change warning. These are signals for investigation. They cannot establish whether ransomware is present.

A job can instead atomically replace telemetry/backup.json with the same schema. Set last_success to the actual Unix timestamp in seconds, or null for a failure without a previous success. Omit unmeasured indicators. The default maximum age is 48 hours, configurable with BACKUP_MAX_HOURS.

```json
{"state":"failed","last_success":null,"canary_changed":true}
```

### Optional integrations

Set desired values in the deployment .env only and recreate the dashboard after changes. The existing watcher WEBHOOK_URL is independent and continues to handle urgent CVE alerts.

| Feature | Configuration |
| --- | --- |
| n8n | N8N_WEBHOOK with an HTTPS production webhook URL accepting JSON fields device, kind, incident and opened |
| Telegram | TELEGRAM_TOKEN and TELEGRAM_CHAT for a bot and chat you control |
| Email | SMTP_HOST, SMTP_PORT (default 465, implicit TLS), SMTP_FROM, SMTP_TO and optionally SMTP_USER and SMTP_PASSWORD |
| AI briefing | AI_CHAT_URL with a full HTTPS chat-completions-compatible endpoint, AI_MODEL and optionally AI_KEY |

New incidents queue one message per configured channel. Failed requests retry after at least five minutes, up to three attempts total. Acknowledged and recovered incidents stop retrying. Notification payloads include the device alias, incident type and ID. Use the alias and ID together for deduplication. The **Assistant** only requests a briefing when clicked. It sends open incident category names and the language preference, without telemetry, CVE descriptions or device names. It displays plain text and cannot execute actions. Verify recommendations independently.

### Multiple devices and mobile installation

Set `NAS_NODES=studio,office` for additional devices (up to seven aliases with letters, digits, underscores or hyphens). Use unique names. The primary device keeps telemetry/device.txt. Use an existing trusted sync process to deliver each other collector snapshot to telemetry/studio/device.txt or telemetry/office/device.txt, with an optional backup.json alongside each. Replace files atomically. The dashboard never connects to the other NAS devices. All devices share the same advisory feed and dashboard token. Metrics and incident history use separate SQLite files under history. Private JSON exports include the selected device's incident and delivery history.

The installed dashboard includes a manifest, icons and service worker. On a trusted HTTPS origin or local loopback, use the browser's install or Add to Home Screen option if available. Only static application files are cached. Live monitoring, acknowledgements and AI require connectivity. Close all app tabs and reopen after upgrading to activate the new shell. The standalone preview and Vite sample do not register a worker.

### 繁體中文快速指南

- 在「總覽 → 編輯版面」拖曳或用箭頭調整小工具。於「對外曝露」點選網絡拓撲各項查看本機記錄。相符的通訊埠不代表可以從公網連線。
- 「事件」列出警示和裝置變動。確認事件會停止待處理的通知重試，問題消失後才會結案。歷史資料儲存於各裝置的 SQLite 資料庫。
- 「備份」讀取 telemetry/backup.json。只可於備份工作完成後按實際結果執行 backup_status.py。沒有資料時顯示未知。檔案異常僅供調查，請另外測試還原。
- 於 .env 設定通知或 AI，然後重建面板。預設不啟用。額外裝置用 NAS_NODES 設定，並自行同步每台裝置的快照至對應子目錄。所有裝置共用登入憑證與漏洞報告。
- 在受信任的 HTTPS 網址可使用瀏覽器的「加入主畫面」。離線只保留介面，監控資料需連線取得。

## Local preview

Run `yarn install` once on a fresh checkout, then `yarn dev`. Open the local URL printed by Vite (usually http://127.0.0.1:5173). The development server uses the same sample report and simulated device as the offline preview. No NAS, Python server or token is needed. Save frontend changes to refresh the page. Press Ctrl+C to stop.

## Developers

React + TypeScript + Tailwind CSS + Vite, FastAPI and SQLite. Install Python dependencies in a virtual environment with `python3 -m pip install -r requirements.txt httpx`. Production assets are in dist. With Node 22.12+ run `npm install`, `npm run build` and `npm test`. The build regenerates the standalone preview from preview.json and report.sample. Its interaction test uses that file. The login and manual build test uses dist and a mocked API. Run `python3 -m unittest -v` with Python 3.10+. The sample report is never copied into the image. Running `python3 api.py` outside Docker requires DASHBOARD_TOKEN in the environment. No .env is read directly by Python.

## .env.example

See [.env.example](.env.example) for the full configuration template.
