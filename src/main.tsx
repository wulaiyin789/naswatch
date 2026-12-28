import { Containers } from "./components/Containers";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  ShieldCheck,
  LayoutDashboard,
  Bug,
  Server,
  Network,
  Languages,
  Sun,
  Moon,
  RefreshCw,
  Download,
  ChevronRight,
  ArrowUpRight,
  Search,
  Clock3,
  HardDrive,
  Cpu,
  MemoryStick,
  AlertTriangle,
  X,
  Plus,
  Trash2,
  Database,
  LockKeyhole,
  ChevronDown,
  ChevronUp,
  LogOut,
  ExternalLink,
} from "lucide-react";
import { History } from "./components/History";
import type { Snapshot, Device, Finding, Advisory, Rule } from "./types";
import { Boxes, PanelLeft, type LucideIcon } from "lucide-react";
import { assess, linked, packageEvidence } from "./risk";
import "./style.css";
import { Topology, Operations, Dashboard } from "./components/Operations";
import { Activity, Archive, Bell, Sparkles } from "lucide-react";
const demo = window.__sample;
if (!demo && "serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker
    .register("/sw.js")
    .catch(() => console.warn("Offline interface unavailable"));
}
const save = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
const read = <T,>(k: string, f: T): T => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "null") ?? f;
  } catch {
    return f;
  }
};
const pct = (v: number | null) =>
  v == null ? "—" : (100 * v).toFixed(2) + "%";
const gb = (v: number) =>
  v > 1073741824
    ? (v / 1073741824).toFixed(1) + " TiB"
    : (v / 1048576).toFixed(1) + " GiB";
const link = (s: string) =>
  /^https:\/\/www\.synology\.com\/[\w/-]+$/.test(s) ? s : undefined;
const colors = ["#ff697b", "#ffab56", "#ecce61", "#8294b5"];
function Nas() {
  return (
    <svg className="nas" viewBox="0 0 200 150" aria-label="DSM" role="img">
      <defs>
        <linearGradient id="lid" x2="0.3" y2="1">
          <stop stopColor="#69737c" />
          <stop offset="1" stopColor="#282e36" />
        </linearGradient>
        <linearGradient id="bay" x2="0.8" y2=".4">
          <stop stopColor="#464c53" />
          <stop offset=".4" stopColor="#282c32" />
          <stop offset="1" stopColor="#171a1f" />
        </linearGradient>
        <linearGradient id="side">
          <stop stopColor="#252a30" />
          <stop offset="1" stopColor="#101316" />
        </linearGradient>
      </defs>
      <path fill="#090b0f" d="M14 122l44 18h123l-37-19z" />
      <path fill="url(#lid)" d="M12 26L52 9h132l-36 19z" />
      <path fill="url(#side)" d="M148 27l36-18v101l-36 20z" />
      <g transform="translate(155 52) skewY(-27)" fill="#080b0f">
        {Array.from({ length: 10 }, (_, i) => (
          <rect key={i} x={i * 2.4} width="1.1" height="36" rx=".6" />
        ))}
      </g>
      <rect
        x="12"
        y="26"
        width="137"
        height="104"
        rx="3"
        fill="#171a1f"
        stroke="#555d67"
      />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={"translate(" + (17 + i * 27) + " 31)"}>
          <rect width="26" height="94" rx="3" fill="#090b0e" />
          <rect
            x="1.5"
            y="1.5"
            width="23"
            height="91"
            rx="2"
            fill="url(#bay)"
            stroke="#4d535a"
            strokeWidth=".6"
          />
          <rect x="3" y="5" width="1" height="76" fill="#555a62" />
          <circle cx="13" cy="76" r="5" fill="#131519" stroke="#50565d" />
          <path d="M13 73v6" stroke="#808489" />
          <rect x="4" y="86" width="18" height="2" rx="1" fill="#0b0e11" />
        </g>
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <rect
            x="135"
            y={38 + 8 * i}
            width="6"
            height="2"
            rx="1"
            fill="#86efad"
          />
          <rect x="127" y={38 + 8 * i} width="5" height="1.5" fill="#646a74" />
        </g>
      ))}
      <rect x="130" y="94" width="12" height="6" fill="#070a0c" />
      <path d="M132 96h8" stroke="#4a83bf" />
      <circle cx="136" cy="115" r="7" stroke="#50565a" fill="#0e1215" />
      <circle cx="136" cy="115" r="3" stroke="#58bcff" fill="none" />
    </svg>
  );
}
function Ring({
  counts,
  total,
  label,
}: {
  counts: number[];
  total: number;
  label: string;
}) {
  let offset = 0;
  return (
    <div className="ring">
      <svg viewBox="0 0 120 120">
        <circle
          cx="60"
          cy="60"
          r="50"
          stroke="var(--line)"
          strokeWidth="11"
          fill="none"
        />
        {counts.map((n, i) => {
          const length = total ? (n / total) * 100 : 0,
            at = offset;
          offset += length;
          return (
            n > 0 && (
              <circle
                key={i}
                transform="rotate(-90 60 60)"
                cx="60"
                cy="60"
                r="50"
                fill="none"
                pathLength="100"
                stroke={colors[i]}
                strokeWidth="11"
                strokeDasharray={Math.max(0.2, length - 1) + " 100"}
                strokeDashoffset={-at}
              />
            )
          );
        })}
      </svg>
      <div>
        <strong>{total}</strong>
        <small>{label}</small>
      </div>
    </div>
  );
}
function Root() {
  const [node, switchTo] = useState("primary");
  return <App key={node} node={node} switchTo={switchTo} />;
}
function App({
  node,
  switchTo,
}: {
  node: string;
  switchTo: (n: string) => void;
}) {
  const scoped = (key: string) => (node === "primary" ? key : key + "." + node);
  const sample =
    demo && node !== "primary"
      ? {
          ...demo,
          device: demo.device
            ? { ...demo.device, cpu: 32, containers: [], buildnumber: 69058 }
            : null,
          backup: { state: "unknown" },
          operations: {
            incidents: [],
            deliveries: [],
            channels: [],
            ai: false,
          },
        }
      : demo;
  const [zh, lang] = useState(read("zh", false)),
    [mode, theme] = useState(
      read<string>("theme", read("dark", true) ? "dark" : "light"),
    ),
    [compact, collapse] = useState(read("compact", false)),
    [system, preferDark] = useState(
      window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true,
    ),
    [page, go] = useState(0),
    [data, set] = useState<Snapshot | null | undefined>(sample),
    [err, error] = useState(""),
    [busy, load] = useState(false),
    [filter, setFilter] = useState("all"),
    [q, query] = useState(""),
    [sel, select] = useState<Finding | null>(null),
    [sort, order] = useState<"priority" | "cvss" | "epss" | "published">(
      "published",
    ),
    [oldestFirst, setOldestFirst] = useState(false),
    [rules, change] = useState(
      read<Rule[]>(scoped(demo ? "demoRules" : "rules"), []),
    ),
    [searchPkg, findPkg] = useState(""),
    [notice, say] = useState(""),
    [limit, more] = useState(20);
  const dark =
    mode === "dark" || mode === "black" || (mode === "system" && system);
  const t = (a: string, b: string) => (zh ? b : a);
  const pages: [LucideIcon, string][] = [
    [LayoutDashboard, t("Overview", "總覽")],
    [Bug, t("Vulnerabilities", "漏洞")],
    [Server, t("Device health", "裝置健康")],
    [Network, t("Exposure", "對外曝露")],
    [Database, t("Sources", "資料來源")],
    [Boxes, t("Containers", "容器")],
    [Activity, t("Incidents", "事件")],
    [Archive, t("Backups", "備份")],
    [Bell, t("Notifications", "通知")],
    [Sparkles, t("Assistant", "助理")],
  ];
  const labels: Record<string, string> = {
    below: t("Below fix", "低於修補版本"),
    meets: t("Meets build", "已達版本要求"),
    unknown: t("Check build", "核對版本"),
    review: t("Review", "待確認"),
  };
  const priorities = [
    t("Exploited", "已遭利用"),
    t("Urgent", "緊急"),
    t("High", "高風險"),
    t("Other", "其他"),
  ];
  const status = (type: string) => (
    <span className={"badge " + type}>{labels[type]}</span>
  );
  const date = (v?: string | number) =>
    v
      ? new Date(v).toLocaleString(zh ? "zh-TW" : "en-AU", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
      : "—";
  const flash = (s: string) => {
    say(s);
    setTimeout(() => say(""), 3000);
  };
  async function refresh(manual = false) {
    if (demo) {
      if (manual)
        flash(t("Offline preview · snapshot only", "離線預覽 · 僅顯示快照"));
      return;
    }
    const token = sessionStorage.getItem("token");
    if (!token) {
      error("auth");
      return;
    }
    load(true);
    try {
      const res = await fetch(
        node === "primary"
          ? "/api/status"
          : "/api/status?node=" + encodeURIComponent(node),
        {
          headers: { Authorization: "Bearer " + token },
          signal: AbortSignal.timeout(9000),
        },
      );
      if (res.status === 401) {
        sessionStorage.removeItem("token");
        set(null);
        error("invalid");
        return;
      }
      if (res.status === 404 && node !== "primary") {
        switchTo("primary");
        return;
      }
      if (!res.ok) throw Error();
      set(await res.json());
      error("");
      if (manual) flash(t("Latest saved data loaded", "已載入最新儲存資料"));
    } catch {
      error("offline");
    } finally {
      load(false);
    }
  }
  useEffect(() => {
    refresh();
    const id = setInterval(() => refresh(), 60000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const sync = () => preferDark(!!media?.matches);
    media?.addEventListener("change", sync);
    return () => media?.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    document.documentElement.className =
      mode === "black" ? "dark black" : dark ? "dark" : "";
    document.documentElement.lang = zh ? "zh-Hant" : "en";
    save("theme", mode);
    save("compact", compact);
    save("zh", zh);
  }, [zh, dark, mode, compact]);
  useEffect(() => {
    if (sel) {
      const el = document.querySelector("dialog")!;
      el.showModal();
      return () => el.close();
    }
  }, [sel]);
  function nav(n: number, f = "all") {
    go(n);
    query("");
    setFilter(f);
    more(20);
    window.scrollTo(0, 0);
  }
  function searchFindings() {
    nav(1);
    requestAnimationFrame(() =>
      document.querySelector<HTMLInputElement>(".search input")?.focus(),
    );
  }
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (
        data &&
        !sel &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        searchFindings();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [data, sel]);
  function saveRules(next: Rule[]) {
    change(next);
    save(scoped(demo ? "demoRules" : "rules"), next);
  }
  const [manual, manualSet] = useState(
    read<Pick<
      Device,
      "productversion" | "buildnumber" | "smallfixnumber"
    > | null>(scoped("manualBuild"), null),
  );
  const openCount =
    data?.operations?.incidents.filter((e) => !e.closed).length ?? 0;
  const auto = data?.device;
  const useManual =
    !demo &&
    manual &&
    (!auto?.productversion ||
      ((!auto?.buildnumber || auto?.smallfixnumber == null) &&
        auto.productversion === manual.productversion));
  const d = useManual ? { ...auto, ...manual } : auto,
    r = data?.report,
    rows = r?.cves || [],
    branch = d?.productversion || data?.branch || "7.2.1";
  const old = !demo && auto && Date.now() / 1000 - auto.timestamp > 900;
  const stale =
    !demo &&
    r &&
    Date.now() - Date.parse(r.generated) > (data.interval + 1) * 3600000;
  const assessments = new Map(rows.map((row) => [row, assess(row, d, branch)]));
  const check = (x: Finding) => assessments.get(x) ?? assess(x, d, branch);
  const evidence = new Map(
    rows.map((row) => [row, packageEvidence(row, auto)]),
  );
  const packages = (row: Finding) =>
    evidence.get(row) ?? packageEvidence(row, auto);
  const below = (row: Finding) =>
    check(row).status === "below" ||
    packages(row).some((p) => p.status === "below");
  const needsReview = (row: Finding) =>
    !!old ||
    !!stale ||
    below(row) ||
    check(row).status !== "meets" ||
    packages(row).some((p) => p.status === "review");
  const attention = rows.filter(needsReview);
  const containers = auto?.containers;
  const running = containers?.filter((c) => c.state === "running").length;
  const selected =
    sel &&
    rows.find(
      (row) =>
        row.cve === sel.cve && JSON.stringify(row) === JSON.stringify(sel),
    );

  const count = colors.map(
    (_, i) => rows.filter((x) => x.priority === "P" + i).length,
  );
  const displayed = rows
    .filter(
      (x) =>
        (filter === "all" ||
          filter === x.priority ||
          (filter === "attention" && needsReview(x)) ||
          (filter === "package" && packages(x).length > 0) ||
          (filter === "packageBelow" &&
            packages(x).some((p) => p.status === "below")) ||
          filter === check(x).status ||
          (filter === "urgent" && ["P0", "P1"].includes(x.priority))) &&
        [
          x.cve,
          x.description,
          x.vector,
          x.status,
          ...(x.vendor || []).flatMap((a) => [
            a.link,
            ...Object.keys(a.fixed_versions || {}),
          ]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .sort((a, b) => {
      if (sort === "published") {
        // The watcher supplies ISO calendar dates. Missing dates always go last.
        if (!a.published || !b.published)
          return Number(!!b.published) - Number(!!a.published);
        return a.published.localeCompare(b.published) * (oldestFirst ? 1 : -1);
      }
      return sort === "priority"
        ? a.priority.localeCompare(b.priority) ||
            Number(below(b)) - Number(below(a))
        : (b[sort] ?? -1) - (a[sort] ?? -1);
    });
  const vol = d?.volumes?.[0],
    disk = vol?.total ? Math.round((vol.used / vol.total) * 100) : null;
  const uptime =
    d?.uptime == null
      ? "—"
      : Math.floor(d.uptime / 86400) +
        t("d ", "天 ") +
        (Math.floor(d.uptime / 3600) % 24) +
        t("h", "小時");
  const version =
    branch +
    (d?.buildnumber
      ? "-" +
        d.buildnumber +
        (d.smallfixnumber != null ? " U" + d.smallfixnumber : "")
      : "");
  const settings = (
    <div className="flex items-center gap-2">
      <button className="plain" onClick={() => lang(!zh)}>
        <Languages />
        {zh ? "EN" : "繁中"}
      </button>
      <button
        className="icon"
        aria-label={t("Change theme", "切換主題")}
        onClick={() => theme(dark ? "light" : "dark")}
      >
        {dark ? <Sun /> : <Moon />}
      </button>
      <select
        className="mode"
        aria-label={t("Theme", "主題")}
        value={mode}
        onChange={(e) => theme(e.target.value)}
      >
        {["dark", "light", "black", "system"].map((m, i) => (
          <option key={m} value={m}>
            {
              [
                t("Midnight", "深藍"),
                t("Light", "淺色"),
                t("Black", "純黑"),
                t("System", "系統"),
              ][i]
            }
          </option>
        ))}
      </select>
      {!demo && data && (
        <button
          className="icon"
          aria-label={t("Sign out", "登出")}
          onClick={() => {
            sessionStorage.removeItem("token");
            location.reload();
          }}
        >
          <LogOut />
        </button>
      )}
    </div>
  );
  const logo = (
    <div className="logo">
      <ShieldCheck />
      NAS<span>watch</span>
    </div>
  );
  if (!data)
    return (
      <main className="login">
        <section>
          {logo}
          <h1>{t("Private dashboard", "私人監控面板")}</h1>
          <p>
            {t(
              "Enter the dashboard token from your .env file. Never enter a DSM password.",
              "請輸入 .env 檔案的監控面板憑證。請勿輸入 DSM 密碼。",
            )}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sessionStorage.setItem(
                "token",
                (
                  e.currentTarget.elements.namedItem(
                    "token",
                  ) as HTMLInputElement
                ).value,
              );
              refresh();
            }}
          >
            <input
              type="password"
              name="token"
              autoComplete="off"
              required
              placeholder={t("Dashboard token", "監控面板憑證")}
            />
            <button className="accent" disabled={busy}>
              <LockKeyhole />
              {t("Unlock", "解鎖")}
            </button>
          </form>
          {err === "invalid" && <p>{t("Token rejected.", "憑證無效。")}</p>}
          {err === "offline" && (
            <p>
              {t(
                "API unavailable. Check the container.",
                "無法連線到 API，請檢查容器。",
              )}
            </p>
          )}
          {settings}
        </section>
      </main>
    );
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              ...data,
              node,
              manualBuild: useManual ? manual : null,
              rules,
              filtered: displayed.map((x) => ({
                cve: x.cve,
                ...check(x),
                packages: packages(x),
              })),
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    a.download = (demo ? "preview-" : "") + "DSM-status.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const metrics: [LucideIcon, string, number | null | undefined][] = [
    [Cpu, "CPU", d?.cpu],
    [MemoryStick, t("Memory", "記憶體"), d?.memory],
    [HardDrive, t("Storage", "儲存空間"), disk],
  ];
  const device = (
    <section className="device">
      <div className="flex justify-between items-center">
        <h2>{t("Device status", "裝置狀態")}</h2>
        <button className="textbtn" onClick={() => nav(page === 2 ? 3 : 2)}>
          {page === 2
            ? t("Exposure", "對外曝露")
            : t("View device", "查看裝置")}
          <ArrowUpRight />
        </button>
      </div>
      <div className="deviceBody">
        <Nas />
        <div>
          <div className="flex gap-2 items-center flex-wrap">
            <h3>Synology DSM</h3>
            <span className={"dot " + (auto && !old ? "good" : "")} />
            {demo
              ? t("Sample", "示例")
              : old
                ? t("Stale", "資料過期")
                : auto
                  ? t("Reporting", "有回報")
                  : t("No data", "無資料")}
          </div>
          <p>
            DSM {version} {useManual && t("· Manual", "· 手動")}{" "}
            {!d?.buildnumber && t("· build unknown", "· 組建未知")}
          </p>
          <small className="flex items-center gap-1">
            <Clock3 />
            {t("Uptime", "運作時間")} {uptime}
          </small>
        </div>
      </div>
      <div className="meters">
        {metrics.map(([Icon, title, n]) => (
          <div key={title}>
            <div className="flex items-center gap-2">
              <Icon />
              {title}
              <b className="ml-auto">{n == null ? "—" : n + "%"}</b>
            </div>
            <div className="track">
              <i
                style={{
                  width: (n || 0) + "%",
                  background: (n ?? 0) > 89 ? colors[1] : undefined,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
  const advisory = (a: Advisory) => (
    <div key={a.link} className="advice">
      <a href={link(a.link)} target="_blank" rel="noreferrer">
        {a.title || a.link.split("/").pop()} <ExternalLink />
      </a>
      <p>
        {t("Vendor mitigation", "廠商緩解措施")} ·{" "}
        {a.mitigation || t("Check the advisory", "請參閱公告")}
      </p>
      {Object.entries(a.fixed_versions || {}).map(([k, v]) => (
        <div className="fix" key={String(k)}>
          <b>{k}</b>
          <span>{v}</span>
        </div>
      ))}
    </div>
  );
  return (
    <>
      <header className={compact ? "compact" : ""}>
        <div className="wrap">
          {logo}
          <button
            className="collapseNav"
            aria-label={t("Toggle sidebar", "切換側欄")}
            aria-expanded={!compact}
            onClick={() => collapse(!compact)}
          >
            <PanelLeft />
          </button>
          <nav>
            {pages.map(([Icon, s], i) => (
              <button
                key={i}
                title={s}
                aria-label={s}
                aria-current={page === i ? "page" : undefined}
                className={page === i ? "active" : ""}
                onClick={() => nav(i)}
              >
                <Icon />
                <span>{s}</span>
              </button>
            ))}
          </nav>
          {settings}
        </div>
      </header>
      <main className="wrap">
        <div className="title">
          {data.nodes && data.nodes.length > 1 && (
            <select
              className="deviceSelect"
              aria-label={t("NAS device", "NAS 裝置")}
              value={node}
              onChange={(e) => switchTo(e.target.value)}
            >
              {data.nodes.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          )}
          <div>
            <h1>
              {page === 0 ? t("Security overview", "安全總覽") : pages[page][1]}
            </h1>
            <div className="meta">
              {demo && (
                <span className="demo">
                  {t(
                    "Offline preview · simulated device",
                    "離線預覽 · 模擬裝置",
                  )}
                </span>
              )}
              {t("Snapshot", "快照")}{" "}
              {date(auto ? auto.timestamp * 1000 : undefined)} ·{" "}
              {t("Report", "報告")} {date(r?.generated)} ·{" "}
              {t(
                "Every " + data.interval + "h",
                "每 " + data.interval + " 小時",
              )}
            </div>
          </div>
          <div className="flex gap-2">
            <button
              className="quick"
              onClick={searchFindings}
              aria-label={t("Search findings", "搜尋漏洞")}
            >
              <Search />⌘ K
            </button>
            {!demo && (
              <button onClick={() => refresh(true)} disabled={busy}>
                <RefreshCw className={busy ? "animate-spin" : ""} />
                {t("Refresh", "重新整理")}
              </button>
            )}
            <button className="accent" onClick={download}>
              <Download />
              {t("Export JSON", "匯出 JSON")}
            </button>
          </div>
        </div>
        {(err || data.errors?.length > 0 || old || stale || !r || !auto) && (
          <div className="warning">
            <AlertTriangle />
            {[
              err &&
                t(
                  "API disconnected. Showing cached data.",
                  "API 已離線，顯示快取資料。",
                ),
              data.errors?.length > 0 && t("Unreadable input", "無法讀取資料"),
              old &&
                t("Device snapshot over 15 min old", "裝置快照已超過 15 分鐘"),
              stale && t("Report overdue", "報告逾期"),
              !auto && t("Awaiting DSM collector", "等待 DSM 收集器回報"),
              !r && t("No report yet", "尚未收到報告"),
            ]
              .filter(Boolean)
              .join(" · ")}
            <button onClick={() => nav(4)}>{t("Details", "詳情")}</button>
          </div>
        )}
        {page === 0 && (
          <>
            {r && (
              <button className="attention" onClick={() => nav(1, "attention")}>
                <div>
                  <strong>
                    {attention.length} {t("findings to review", "項待核對漏洞")}
                  </strong>
                  <small>
                    {rows.filter(below).length}{" "}
                    {t("below a fix threshold", "項低於修補版本")} ·{" "}
                    {count[0] + count[1]}{" "}
                    {t("urgent candidates overall", "項緊急候選漏洞")}
                  </small>
                </div>
                <span>{t("Review", "核對")} →</span>
              </button>
            )}
            {openCount > 0 && (
              <button className="incidentLink" onClick={() => nav(6)}>
                <Activity />
                {openCount}{" "}
                {t(
                  openCount === 1 ? "open incident" : "open incidents",
                  "項未結案事件",
                )}{" "}
                <ChevronRight />
              </button>
            )}
            <Dashboard t={t} storage={scoped("layout")}>
              {{
                summary: (
                  <div className="summary">
                    {[
                      ...metrics.map(([Icon, label, value]) => ({
                        Icon,
                        label,
                        value: value == null ? "—" : value + "%",
                        pct: value,
                        target: 2,
                      })),
                      {
                        Icon: Boxes,
                        label: t("Containers", "容器"),
                        value: containers
                          ? running + " / " + containers.length
                          : "—",
                        pct: containers?.length
                          ? (100 * running!) / containers.length
                          : null,
                        target: 5,
                      },
                    ].map(({ Icon, label, value, pct, target }) => (
                      <button key={label} onClick={() => nav(target)}>
                        <span>
                          <Icon />
                          {label}
                        </span>
                        <strong>{value}</strong>
                        <div className="track">
                          <i
                            style={{
                              width: (pct ?? 0) + "%",
                              background:
                                target === 5 && pct != null && pct < 100
                                  ? "var(--orange)"
                                  : undefined,
                            }}
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                ),
                history: (
                  <History
                    node={node}
                    revision={data}
                    demo={!!demo}
                    timestamp={auto?.timestamp}
                    volumes={auto?.volumes || []}
                    zh={zh}
                    t={t}
                  />
                ),
                risk: (
                  <div className="cards">
                    {device}
                    <section>
                      <div className="flex items-center justify-between">
                        <h2>{t("Risk breakdown", "風險分布")}</h2>
                        <button
                          className="textbtn"
                          onClick={() => nav(1, "urgent")}
                        >
                          {count[0] + count[1]} {t("urgent", "緊急項目")}
                          <ArrowUpRight />
                        </button>
                      </div>
                      <div className="breakdown">
                        <Ring
                          counts={count}
                          total={rows.length}
                          label={t("Candidates", "候選漏洞")}
                        />
                        <div className="legend">
                          {count.map((n, i) => (
                            <button key={i} onClick={() => nav(1, "P" + i)}>
                              <i style={{ background: colors[i] }} />P{i}
                              <span>{priorities[i]}</span>
                              <strong>{n}</strong>
                            </button>
                          ))}
                        </div>
                      </div>
                    </section>
                  </div>
                ),
                exposure: (
                  <button className="exposureBar" onClick={() => nav(3)}>
                    <Network />
                    <b>{t("Port forwarding", "連接埠轉送")}</b>
                    <span>
                      {rules.length
                        ? t(
                            rules.filter((x) => linked(x, d)).length +
                              " socket matches · " +
                              rules.length +
                              " rules",
                            rules.length +
                              " 條規則 · " +
                              rules.filter((x) => linked(x, d)).length +
                              " 個相符通訊埠",
                          )
                        : t("No rules recorded", "尚未記錄規則")}
                    </span>
                    <span className="ml-auto">
                      {t(
                        "Internet reachability unverified",
                        "尚未驗證對外連線",
                      )}
                    </span>
                    <ChevronRight />
                  </button>
                ),
              }}
            </Dashboard>
          </>
        )}
        {page === 2 && (
          <History
            node={node}
            revision={data}
            demo={!!demo}
            timestamp={auto?.timestamp}
            volumes={auto?.volumes || []}
            zh={zh}
            t={t}
          />
        )}
        {page === 5 && <Containers items={containers} t={t} />}
        {page >= 6 && (
          <Operations
            page={page}
            node={node}
            demo={!!demo}
            zh={zh}
            t={t}
            data={data}
            refresh={() => refresh()}
          />
        )}
        {page <= 1 && (
          <section className="tablecard">
            <div className="tools">
              <h2>
                {page === 0
                  ? t("Review queue", "核對清單")
                  : t("Vulnerability findings", "漏洞清單")}{" "}
                <em>{displayed.length}</em>
              </h2>
              <div className="flex gap-2 flex-wrap">
                <label className="search">
                  <Search />
                  <input
                    aria-label="Search CVE"
                    placeholder={t("Search CVEs…", "搜尋 CVE…")}
                    value={q}
                    onChange={(e) => query(e.target.value)}
                  />
                </label>
                <select
                  aria-label="Filter"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">
                    {t("All priorities", "所有優先級")}
                  </option>
                  <option value="attention">
                    {t("Needs review", "需要核對")}
                  </option>
                  <option value="package">
                    {t("Package matches", "套件相符")}
                  </option>
                  <option value="packageBelow">
                    {t("Package below fix", "套件低於修補版本")}
                  </option>
                  <option value="urgent">P0 + P1</option>
                  {priorities.map((s, i) => (
                    <option key={i} value={"P" + i}>
                      P{i} · {s}
                    </option>
                  ))}
                  {Object.entries(labels).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      ["priority", t("Priority", "優先級")],
                      ["", t("Vulnerability", "漏洞編號")],
                      ["published", t("Published", "發佈日期")],
                      ["cvss", "CVSS"],
                      ["epss", "EPSS"],
                      ["", "CISA KEV"],
                      ["", t("DSM build", "DSM 組建")],
                      ["", t("Fixed build", "修補版本")],
                      ["", ""],
                    ].map(([k, v], i) => (
                      <th
                        key={i}
                        aria-sort={
                          sort !== k
                            ? undefined
                            : k === "priority" || oldestFirst
                              ? "ascending"
                              : "descending"
                        }
                      >
                        {k ? (
                          <button
                            onClick={() => {
                              setOldestFirst(
                                k === "published" && sort === k && !oldestFirst,
                              );
                              order(k as typeof sort);
                            }}
                          >
                            {v}
                            {sort === k && oldestFirst ? (
                              <ChevronUp className="mint" />
                            ) : (
                              <ChevronDown
                                className={sort === k ? "mint" : ""}
                              />
                            )}
                          </button>
                        ) : (
                          v
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {displayed.slice(0, limit).map((x) => (
                    <tr key={x.cve} onClick={() => select(x)}>
                      <td>
                        <span className={"badge " + x.priority}>
                          {x.priority}
                        </span>
                      </td>
                      <td>
                        <button className="cve">{x.cve}</button>
                        {packages(x).map((p, i) => (
                          <div key={i}>
                            {p.name} {status(p.status)}
                          </div>
                        ))}
                      </td>
                      <td>{x.published || "—"}</td>
                      <td>
                        <b className={(x.cvss ?? 0) >= 9 ? "red" : ""}>
                          {x.cvss ?? "—"}
                        </b>
                      </td>
                      <td>{pct(x.epss)}</td>
                      <td>
                        {x.kev ? (
                          <span className="red">{t("Listed", "已列入")}</span>
                        ) : x.kev === false ? (
                          t("No", "否")
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>{status(check(x).status)}</td>
                      <td>{check(x).fixed || "—"}</td>
                      <td>
                        <ChevronRight />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!displayed.length && (
              <p className="empty">
                {t(
                  "No matching records. Check source coverage.",
                  "沒有相符記錄，請檢查資料來源。",
                )}
              </p>
            )}
            {limit < displayed.length && (
              <button onClick={() => more(limit + 20)}>
                {t("Load more", "載入更多")}
              </button>
            )}
            <div className="foot">
              <span>
                {t(
                  "Select a CVE to review affected builds and mitigations.",
                  "選取 CVE 查看受影響的版本及緩解措施。",
                )}
              </span>
              <button className="textbtn" onClick={() => nav(4)}>
                {r?.warnings?.length ? (
                  <>
                    <AlertTriangle />
                    {t("Partial coverage", "資料不完整")}
                  </>
                ) : (
                  t("Check sources", "檢查資料來源")
                )}
                <ChevronRight />
              </button>
            </div>
          </section>
        )}
        {page === 2 && (
          <>
            <div className="cards">
              {device}
              <section>
                <h2>{t("System snapshot", "系統快照")}</h2>
                <div className="kv">
                  {[
                    [
                      t("Collected", "收集時間"),
                      date(d?.timestamp ? d.timestamp * 1000 : undefined),
                    ],
                    [
                      t("Installed memory", "已安裝記憶體"),
                      d?.ram ? gb(d.ram) : "—",
                    ],
                    [
                      t("Visible packages", "可見套件"),
                      d?.packages?.length || "—",
                    ],
                    [
                      t("Socket records", "通訊埠記錄"),
                      d?.sockets?.length ?? "—",
                    ],
                    [
                      t("Disk health", "磁碟健康狀況"),
                      t("Check Storage Manager", "請檢查儲存空間管理員"),
                    ],
                  ].map(([k, v]) => (
                    <div key={String(k)}>
                      {k}
                      <b>{v}</b>
                    </div>
                  ))}
                </div>
              </section>
            </div>
            {!demo &&
              (!auto?.productversion ||
                !auto.buildnumber ||
                auto.smallfixnumber == null) && (
                <section>
                  <h2>{t("Manual build check", "手動核對版本")}</h2>
                  <p>
                    {t(
                      "Use the complete release, build and update from DSM Info Center. Saved only in this browser until cleared. Complete collector data takes precedence.",
                      "請輸入 DSM 資訊中心的完整版本、組建及更新編號。資料只會儲存在此瀏覽器，直至清除。完整的收集器資料優先。",
                    )}
                  </p>
                  <form
                    className="flex flex-wrap items-end gap-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = e.currentTarget
                        .elements as HTMLFormControlsCollection &
                        Record<
                          "release" | "build" | "update",
                          HTMLInputElement
                        >;
                      let obj = {
                        productversion: f.release.value,
                        buildnumber: Number(f.build.value),
                        smallfixnumber: Number(f.update.value),
                      };
                      save(scoped("manualBuild"), obj);
                      manualSet(obj);
                      flash(t("Build saved", "已儲存版本"));
                    }}
                  >
                    <label>
                      DSM
                      <input
                        name="release"
                        defaultValue={
                          auto?.productversion ||
                          manual?.productversion ||
                          branch
                        }
                        readOnly={!!auto?.productversion}
                        pattern="[0-9]+[.][0-9]+([.][0-9]+)?"
                        required
                      />
                    </label>
                    <label>
                      {t("Build", "組建")}
                      <input
                        name="build"
                        type="number"
                        min="1000"
                        max="9999999"
                        required
                        defaultValue={manual?.buildnumber}
                      />
                    </label>
                    <label>
                      {t("Update", "更新編號")}
                      <input
                        name="update"
                        type="number"
                        min="0"
                        max="999"
                        required
                        defaultValue={manual?.smallfixnumber}
                      />
                    </label>
                    <button className="accent">
                      {t("Save build", "儲存版本")}
                    </button>
                    {manual && (
                      <button
                        type="button"
                        onClick={() => {
                          manualSet(null);
                          save(scoped("manualBuild"), null);
                        }}
                      >
                        {t("Clear", "清除")}
                      </button>
                    )}
                  </form>
                </section>
              )}
            <section>
              <h2>{t("Storage volumes", "儲存空間")}</h2>
              {d?.volumes?.map((v) => (
                <div key={v.name} className="my-4">
                  <b>{v.name}</b> · {gb(v.used)} / {gb(v.total)} · {gb(v.free)}{" "}
                  {t("available", "可用")}
                  <div className="track">
                    <i style={{ width: (100 * v.used) / v.total + "%" }} />
                  </div>
                </div>
              ))}
              {!d?.volumes?.length && <p>—</p>}
            </section>
            <section>
              <div className="tools">
                <h2>{t("Package inventory", "套件清單")}</h2>
                <input
                  placeholder={t("Find a package", "搜尋套件")}
                  value={searchPkg}
                  onChange={(e) => findPkg(e.target.value)}
                />
              </div>
              <p>
                {t(
                  "Only exact package names with explicit fix thresholds are compared. Verify applicability with the vendor.",
                  "僅比較名稱相符且有明確修補版本的套件，請核對廠商公告。",
                )}
              </p>
              <div className="list">
                {d?.packages
                  ?.filter(([k]) =>
                    k.toLowerCase().includes(searchPkg.toLowerCase()),
                  )
                  .map(([k, v]) => (
                    <div key={String(k)}>
                      {k}
                      <b>{v}</b>
                    </div>
                  ))}
              </div>
            </section>
          </>
        )}
        {page === 3 && (
          <>
            <Topology rules={rules} device={auto} t={t} />
            <section>
              <h2>ASUS RT-AX86U Pro · {t("Port forwarding", "連接埠轉送")}</h2>
              <p>
                {t(
                  "Enter enabled rules pointing to this NAS from WAN → Virtual Server / Port Forwarding. Rules stay in this browser. A matching local socket means possible exposure. Internet reachability is unverified.",
                  "請從 WAN → 虛擬伺服器／連接埠轉送輸入指向此 NAS 的啟用規則。資料只保存在此瀏覽器。本機通訊埠相符代表可能對外曝露，尚未驗證網際網路能否連線。",
                )}
              </p>
              <form
                className="flex gap-3 flex-wrap items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  let f = e.currentTarget,
                    rule = Object.fromEntries(new FormData(f)) as Rule;
                  if (
                    rules.some(
                      (x) =>
                        x.proto === rule.proto && x.outside === rule.outside,
                    )
                  )
                    return flash(
                      t("External port already recorded", "已記錄此外部連接埠"),
                    );
                  saveRules([...rules, rule]);
                  f.reset();
                }}
              >
                <label>
                  {t("Service", "服務")}
                  <input
                    name="service"
                    required
                    maxLength={50}
                    placeholder="DSM HTTPS"
                  />
                </label>
                <label>
                  {t("Protocol", "通訊協定")}
                  <select name="proto">
                    <option value="tcp">TCP</option>
                    <option value="udp">UDP</option>
                  </select>
                </label>
                {[
                  ["outside", t("WAN port", "外部連接埠")],
                  ["inside", t("NAS port", "內部連接埠")],
                ].map(([name, title]) => (
                  <label key={name}>
                    {title}
                    <input
                      name={name}
                      type="number"
                      required
                      min="1"
                      max="65535"
                    />
                  </label>
                ))}
                <button className="accent">
                  <Plus />
                  {t("Add rule", "新增記錄")}
                </button>
              </form>
              {!rules.length && (
                <p>
                  {t(
                    "You reported port forwarding. No individual rules recorded yet.",
                    "你曾表示有使用連接埠轉送，目前尚未記錄個別規則。",
                  )}
                </p>
              )}
              {rules.map((x, i) => (
                <div className="rule" key={i}>
                  <b>{x.service}</b>
                  <span>
                    {x.proto.toUpperCase()} {x.outside} → {x.inside}
                  </span>
                  <span
                    className={"badge " + (linked(x, d) ? "below" : "review")}
                  >
                    {old
                      ? t("Stale snapshot", "快照過期")
                      : linked(x, d)
                        ? t("Possible exposure", "可能對外曝露")
                        : t("Unverified", "未驗證")}
                  </span>
                  <button
                    className="icon"
                    aria-label={t("Remove local record", "移除本機記錄")}
                    onClick={() => saveRules(rules.filter((_, j) => i !== j))}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </section>
            <section>
              <h2>{t("Local sockets", "本機通訊埠")}</h2>
              <p>
                {t(
                  "TCP listeners and unconnected UDP sockets from the last snapshot. No external probing. Check IPv6, UPnP, QuickConnect, reverse proxies and firewall rules separately.",
                  "上次快照的 TCP 監聽及未連線 UDP 通訊埠。沒有進行外部探測。請另外檢查 IPv6、UPnP、QuickConnect、反向代理及防火牆規則。",
                )}
              </p>
              <div className="flex gap-2 flex-wrap">
                {d?.sockets?.length
                  ? d.sockets.map(([p, n], i) => (
                      <span key={i} className="badge review">
                        {p.toUpperCase()} · {n}
                      </span>
                    ))
                  : t("No socket data", "沒有通訊埠資料")}
              </div>
            </section>
            <section>
              <h2>{t("Review priorities", "優先檢查事項")}</h2>
              <p>
                {t(
                  "If a forwarded service is DSM or a proxy to DSM, review these build gaps first. A port number alone cannot identify affected software. Test VPN and LAN access before removing direct management forwards.",
                  "若轉送服務為 DSM 或指向 DSM 的代理，請優先核對以下版本差距。單憑連接埠無法識別受影響的軟件。移除管理介面的直接轉送前，請先測試 VPN 及區域網絡存取。",
                )}
              </p>
              <div className="flex gap-2 flex-wrap">
                {rows
                  .filter((x) => ["below", "unknown"].includes(check(x).status))
                  .map((x) => (
                    <button key={x.cve} onClick={() => select(x)}>
                      {x.cve}
                      {status(check(x).status)}
                    </button>
                  ))}
              </div>
            </section>
          </>
        )}
        {page === 4 && (
          <>
            <section>
              <h2>{t("Collection health", "資料收集狀態")}</h2>
              <p>
                {t(
                  "The dashboard reloads saved data every minute. Feed updates run independently. Unknown scores may lower priority. Vendor text is shown in its original language.",
                  "面板每分鐘重新載入已儲存的資料，漏洞來源會獨立排程更新。缺少評分可能會降低優先級。廠商原文保留原來語言。",
                )}
              </p>
              {!auto && (
                <p>
                  {t(
                    "Schedule collect.sh on DSM every five minutes using the same project account.",
                    "請使用同一專案帳戶在 DSM 每五分鐘執行 collect.sh。",
                  )}
                </p>
              )}
              {!r && (
                <p>
                  {t(
                    "Waiting for data/latest.json. Check watcher logs.",
                    "等待 data/latest.json，請檢查監控程式日誌。",
                  )}
                </p>
              )}
              <div className="kv">
                {["NVD", "CISA KEV", "FIRST EPSS", "Synology"].map((k) => (
                  <div key={String(k)}>
                    {k}
                    <b>
                      {!r
                        ? "—"
                        : demo || r.warnings.some((w) => w.includes(k))
                          ? t("Partial / check warnings", "不完整／檢查警告")
                          : t("No warning logged", "未記錄警告")}
                    </b>
                  </div>
                ))}
              </div>
              {r?.warnings?.map((w, i) => (
                <p key={i}>{w}</p>
              ))}
            </section>
            <section>
              <h2>{t("Vendor advisories", "廠商安全公告")}</h2>
              {r?.advisories?.map((a) => (
                <details key={a.link}>
                  <summary>{a.title}</summary>
                  {advisory(a)}
                </details>
              ))}
            </section>
          </>
        )}
        <footer>
          NASwatch<span>{t("Read-only monitoring", "唯讀監控")}</span>
        </footer>
      </main>
      {sel && (
        <dialog
          onCancel={() => select(null)}
          onClick={(e) => {
            if (e.target === e.currentTarget) select(null);
          }}
        >
          <article>
            <div className="flex items-center gap-3">
              <span className={"badge " + sel.priority}>{sel.priority}</span>
              <h2>{sel.cve}</h2>
              <button
                className="icon ml-auto"
                aria-label="Close"
                onClick={() => select(null)}
              >
                <X />
              </button>
            </div>
            <p>
              {sel.description ||
                t("No description in this snapshot.", "此快照沒有漏洞說明。")}
            </p>
            <div className="kv">
              {[
                [
                  "CVSS",
                  String(sel.cvss ?? "—") + " · " + (sel.score_source || "—"),
                ],
                ["EPSS", pct(sel.epss)],
                [t("EPSS percentile", "EPSS 百分位"), pct(sel.epss_percentile)],
                [
                  "CISA KEV",
                  sel.kev
                    ? sel.kev_added || t("Listed", "已列入")
                    : sel.kev === false
                      ? t("No", "否")
                      : "—",
                ],
                [t("Ransomware", "勒索軟件"), sel.ransomware || "—"],
                [t("Published", "發佈日期"), sel.published || "—"],
                ["NVD", sel.status || "—"],
                ["DSM " + version, status(check(sel).status)],
                [t("Fixed build", "修補版本"), check(sel).fixed || "—"],
              ].map(([k, v]) => (
                <div key={String(k)}>
                  {k}
                  <b>{v}</b>
                </div>
              ))}
            </div>
            <div className="next">
              <h3>{t("Next step", "下一步")}</h3>
              {!selected
                ? t(
                    "Report changed. Reopen the finding.",
                    "報告已更新，請重新開啟。",
                  )
                : old || stale
                  ? t(
                      "Refresh overdue data before relying on version checks.",
                      "請先更新逾期資料。",
                    )
                  : below(sel)
                    ? t(
                        "Verify the affected service and plan the vendor update.",
                        "核對受影響服務並安排廠商更新。",
                      )
                    : check(sel).status === "unknown"
                      ? t(
                          "Enter the full DSM build and update number in Device health.",
                          "在裝置健康輸入完整 DSM 組建和更新編號。",
                        )
                      : t(
                          "Verify branch, package and service applicability in the advisory.",
                          "請核對公告中的分支、套件和服務。",
                        )}
            </div>
            {packages(sel).map((p, i) => (
              <div className="advice" key={i}>
                <b>{p.name}</b> · {p.installed} → {p.fixed || "—"}{" "}
                {status(p.status)}
              </div>
            ))}
            <p>
              {t(
                "Forwarding rules matching local sockets",
                "符合本機通訊埠的轉送規則",
              )}{" "}
              · {rules.filter((rule) => linked(rule, auto)).length} ·{" "}
              {t(
                "Device-wide only. Public access unverified.",
                "僅供全機參考，未驗證公網連線。",
              )}
            </p>
            <p>{sel.vector}</p>
            <p>
              {t(
                "Build comparison only. Verify package, affected branch and service exposure before deciding applicability.",
                "僅比較組建版本。請核對套件、受影響分支及服務曝露狀態，確認漏洞是否適用。",
              )}
            </p>
            <a
              target="_blank"
              rel="noreferrer"
              href={"https://nvd.nist.gov/vuln/detail/" + sel.cve}
            >
              {t("Open NVD record", "查看 NVD 記錄")} <ExternalLink />
            </a>
            {sel.vendor?.map(advisory)}
          </article>
        </dialog>
      )}
      {notice && <div className="toast">{notice}</div>}
    </>
  );
}
createRoot(document.querySelector("#root")!).render(<Root />);
