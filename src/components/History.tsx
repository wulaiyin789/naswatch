import React, { useEffect, useState, useMemo } from "react";
export type Translate = (en: string, zh: string) => string;
type Point = { timestamp: number; [key: string]: number };
type Series = { points: Point[]; step: number; failed?: boolean };
type Props = {
  revision: object;
  node: string;
  t: Translate;
  demo: boolean;
  timestamp?: number;
  volumes: { name: string }[];
  zh: boolean;
};
const ranges = [1, 6, 24, 168, 720];
function simulated(start: number, end: number, anchor: number): Series {
  const step = Math.max(300, Math.ceil((end - start) / 300));
  const points: Point[] = [];
  for (
    let timestamp = start;
    timestamp <= Math.min(anchor, end);
    timestamp += step
  ) {
    const i = (timestamp - anchor) / 300;
    const cpu = Math.round(
      18 +
        9 * Math.sin(i * 0.21) +
        6 * Math.sin(i * 0.74) +
        38 * Math.pow(Math.sin(i * 0.12), 16),
    );
    points.push({
      timestamp,
      cpu,
      memory: Math.round(43 + 4 * Math.sin(i * 0.1)),
      rx: cpu * 12000,
      tx: cpu * 3200,
      "/volume1": 62 + Math.max(-10, i / 2000),
    });
  }
  return { points, step };
}
export function History({
  node,
  revision,
  t,
  demo,
  timestamp,
  volumes,
  zh,
}: Props) {
  const [hours, range] = useState(24),
    [metric, choose] = useState("cpu"),
    [result, set] = useState<Series>(),
    [cursor, hover] = useState<number>(),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const custom = !hours;
  const anchor = useMemo(
    () => (demo ? timestamp! : Math.floor(Date.now() / 1000)),
    [demo, timestamp, revision],
  );
  const end = custom ? Date.parse(to) / 1000 : anchor;
  const start = custom ? Date.parse(from) / 1000 : end - hours * 3600;
  const valid =
    start >= 0 && end > start && end <= anchor && end - start <= 366 * 86400;
  useEffect(() => {
    set(undefined);
    hover(undefined);
    if (!valid) return;
    if (demo) {
      set(simulated(start, end, anchor));
      return;
    }
    const controller = new AbortController();
    fetch(
      "/api/history?start=" +
        start +
        "&end=" +
        end +
        "&node=" +
        encodeURIComponent(node),
      {
        headers: { Authorization: "Bearer " + sessionStorage.getItem("token") },
        signal: controller.signal,
      },
    )
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (!Array.isArray(data.points)) throw Error();
        if (!controller.signal.aborted) set(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          set({ points: [], step: 1, failed: true });
      });
    return () => controller.abort();
  }, [start, end, demo, valid, anchor, node]);
  const network = metric === "network";
  const keys = network
    ? ["rx", "tx"]
    : metric === "cpu"
      ? ["cpu", "memory"]
      : [metric];
  const names: Record<string, string> = {
    cpu: "CPU",
    memory: t("Memory", "記憶體"),
    rx: t("Receive", "接收"),
    tx: t("Send", "傳送"),
  };
  const points = result?.points || [];
  const scale = network
    ? points.reduce((m, p) => Math.max(m, p.rx || 0, p.tx || 0), 1)
    : 100;
  const x = (p: Point) =>
    Math.max(0, (1000 * (p.timestamp - start)) / (end - start));
  const fmt = (v: number) =>
    v == null
      ? "—"
      : network
        ? (v / 1024).toFixed(1) + " KiB/s"
        : +v.toFixed(1) + "%";
  const date = (v: number) =>
    new Date(v * 1000).toLocaleString(zh ? "zh-TW" : "en-AU", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  const pos =
    cursor === undefined
      ? points.at(-1)
      : points.reduce<Point | undefined>(
          (best, p) =>
            !best || Math.abs(x(p) - cursor) < Math.abs(x(best) - cursor)
              ? p
              : best,
          undefined,
        );
  const has = points.some((p) => keys.some((k) => p[k] != null));
  return (
    <section className="history">
      <div className="tools">
        <h2>{t("Resource history", "資源歷史")}</h2>
        <select
          aria-label={t("Metric", "指標")}
          value={metric}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="cpu">{t("CPU & memory", "CPU 與記憶體")}</option>
          <option value="network">{t("Network", "網絡")}</option>
          {volumes.map((v) => (
            <option key={v.name}>{v.name}</option>
          ))}
        </select>
        <div className="ranges">
          {[...ranges, 0].map((h, i) => (
            <button key={h} aria-pressed={hours === h} onClick={() => range(h)}>
              {["1h", "6h", "24h", "7d", "30d", t("Custom", "自訂")][i]}
            </button>
          ))}
        </div>
      </div>
      {custom && (
        <div className="flex gap-2 flex-wrap">
          <input
            aria-label={t("From", "開始")}
            type="datetime-local"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
          <input
            aria-label={t("To", "結束")}
            type="datetime-local"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
      )}
      {result?.failed && (
        <p role="alert">
          {t(
            "History unavailable or recorder interrupted. Check history permissions.",
            "歷史資料無法讀取或記錄中斷，請檢查權限。",
          )}
        </p>
      )}
      {!valid ? (
        <p>
          {t(
            "Choose a past range up to 366 days.",
            "請選擇過去的時段，最多 366 天。",
          )}
        </p>
      ) : !result ? (
        <p>{t("Loading…", "載入中…")}</p>
      ) : !has ? (
        <p>{t("No measurements in this range.", "此時段沒有測量資料。")}</p>
      ) : (
        <>
          <div className="readout">
            {keys.map((k, i) => (
              <b key={k} className={i ? "blue" : "mint"}>
                {names[k] || k} {fmt(pos?.[k]!)}
              </b>
            ))}
            <small>{pos && date(pos.timestamp)}</small>
          </div>
          <svg
            className="plot"
            viewBox="0 0 1000 124"
            preserveAspectRatio="none"
            role="img"
            aria-label={t("Measurements over time", "歷史測量值")}
            onPointerMove={(e) => {
              const b = e.currentTarget.getBoundingClientRect();
              hover((1000 * (e.clientX - b.left)) / b.width);
            }}
            onPointerLeave={() => hover(undefined)}
          >
            {keys.map((k, i) => {
              let prev = 0,
                path = "";
              for (const p of points) {
                if (p[k] == null) {
                  prev = 0;
                  continue;
                }
                const gap =
                  p.timestamp - prev > Math.max(450, result.step * 1.5);
                path +=
                  (gap || !prev ? "M" : "L") +
                  x(p) +
                  " " +
                  (121 - (p[k] * 118) / scale) +
                  "h0.1 ";
                prev = p.timestamp;
              }
              return (
                <path
                  key={k}
                  d={path}
                  className={i ? "blue" : "mint"}
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="2.5"
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
            {pos && cursor !== undefined && (
              <path
                d={"M" + x(pos) + " 0v124"}
                stroke="currentColor"
                opacity=".5"
              />
            )}
          </svg>
          <div className="flex justify-between">
            <small>{date(start)}</small>
            <small>{date(end)}</small>
          </div>
          {network && (
            <small>
              {t(
                "All non-loopback interfaces, including virtual links.",
                "所有非迴路介面，包含虛擬網絡。",
              )}
            </small>
          )}
        </>
      )}
    </section>
  );
}
