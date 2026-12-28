import { useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Router,
  Server,
  Network,
  ShieldCheck,
  Check,
  Settings2,
} from "lucide-react";
import type { Device, Rule, Snapshot } from "../types";
import type { Translate } from "./History";
import { linked } from "../risk";

export function Topology({
  rules,
  device,
  t,
}: {
  rules: Rule[];
  device?: Device | null;
  t: Translate;
}) {
  const [index, pick] = useState(0);
  const matches = rules.filter((rule) => linked(rule, device));
  const stages = [
    [t("Forwarding", "轉送規則"), rules.length, Router],
    [t("Socket matches", "相符通訊埠"), matches.length, Network],
    [t("NAS listeners", "NAS 監聽埠"), device?.sockets?.length ?? "—", Server],
    [t("Containers", "容器"), device?.containers?.length ?? "—", ShieldCheck],
  ] as const;
  const rows =
    index < 2
      ? (index ? matches : rules).map(
          (r) =>
            r.service +
            " · " +
            r.proto.toUpperCase() +
            " " +
            r.outside +
            " → " +
            r.inside,
        )
      : index === 2
        ? device?.sockets?.map(([p, n]) => p.toUpperCase() + " · " + n)
        : device?.containers?.map((c) => c.name + " · " + c.state);
  return (
    <section>
      <h2>{t("Network map", "網絡拓撲")}</h2>
      <div className="map">
        {stages.map(([name, count, Icon], i) => (
          <button key={name} aria-pressed={index === i} onClick={() => pick(i)}>
            <Icon />
            <strong>{count}</strong>
            {name}
          </button>
        ))}
      </div>
      <h3>{stages[index][0]}</h3>
      <div className="inventory">
        {rows?.length
          ? rows.map((r, i) => <div key={i}>{r}</div>)
          : t("No records available", "沒有可用記錄")}
      </div>
      <p>
        {t(
          "Select a stage to inspect evidence. Matches use protocol and internal port only. Container ownership and public access are unverified.",
          "點選各項查看資料。僅核對協定及內部連接埠，未驗證容器歸屬或公網連線。",
        )}
      </p>
    </section>
  );
}

const widgets = ["summary", "history", "risk", "exposure"] as const;
type Widget = (typeof widgets)[number];
type Layout = { order: Widget[]; hidden: Widget[] };
const defaults: Layout = { order: [...widgets], hidden: [] };
export function Dashboard({
  t,
  children,
  storage,
}: {
  t: Translate;
  children: Record<Widget, ReactNode>;
  storage: string;
}) {
  const [edit, toggle] = useState(false);
  const [layout, set] = useState<Layout>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storage) || "null");
      if (
        saved?.order?.length === widgets.length &&
        widgets.every((w) => saved.order.includes(w)) &&
        Array.isArray(saved.hidden)
      )
        return saved;
    } catch {}
    return defaults;
  });
  const names = {
    summary: t("Resources", "資源"),
    history: t("History", "歷史"),
    risk: t("Device & risk", "裝置與風險"),
    exposure: t("Exposure", "對外曝露"),
  };
  function save(next: Layout) {
    set(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
    } catch {}
  }
  function move(w: Widget, i: number) {
    if (!widgets.includes(w) || i < 0 || i >= widgets.length) return;
    const order = layout.order.filter((v) => v !== w);
    order.splice(i, 0, w);
    save({ ...layout, order });
  }
  return (
    <>
      <div className="layoutTools">
        <button aria-expanded={edit} onClick={() => toggle(!edit)}>
          <Settings2 />
          {edit ? t("Done", "完成") : t("Edit layout", "編輯版面")}
        </button>
      </div>
      {edit && (
        <section className="editor">
          {layout.order.map((w, i) => (
            <div
              key={w}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("text/plain", w)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                move(e.dataTransfer.getData("text/plain") as Widget, i);
              }}
            >
              <GripVertical />
              <label>
                <input
                  type="checkbox"
                  checked={!layout.hidden.includes(w)}
                  onChange={(e) =>
                    save({
                      ...layout,
                      hidden: e.target.checked
                        ? layout.hidden.filter((h) => h !== w)
                        : [...layout.hidden, w],
                    })
                  }
                />
                {names[w]}
              </label>
              <button
                className="icon"
                aria-label={t("Move up ", "上移 ") + names[w]}
                disabled={!i}
                onClick={() => move(w, i - 1)}
              >
                <ArrowUp />
              </button>
              <button
                className="icon"
                aria-label={t("Move down ", "下移 ") + names[w]}
                disabled={i === widgets.length - 1}
                onClick={() => move(w, i + 1)}
              >
                <ArrowDown />
              </button>
            </div>
          ))}
          <button onClick={() => save(defaults)}>
            {t("Reset layout", "重設版面")}
          </button>
        </section>
      )}
      {layout.order
        .filter((w) => !layout.hidden.includes(w))
        .map((w) => (
          <div key={w} data-widget={w}>
            {children[w]}
          </div>
        ))}
    </>
  );
}

type Props = {
  page: number;
  data: Snapshot;
  t: Translate;
  node: string;
  demo: boolean;
  zh: boolean;
  refresh: () => void;
};
export function Operations({ page, data, t, node, demo, zh, refresh }: Props) {
  const [acked, mark] = useState<number[]>([]);
  const [filter, choose] = useState("all");
  const [busy, pending] = useState(false);
  const [result, show] = useState("");
  const [failed, error] = useState(false);
  const op = data.operations,
    b = data.backup;
  const labels: Record<string, string> = {
    telemetry: t("Snapshot missing or stale", "快照缺失或逾期"),
    space: t("Volume at least 90% full", "儲存空間已達 90%"),
    container: t("Container dead or restarting", "容器失效或重新啟動"),
    late: t("Backup overdue", "備份逾期"),
    failed: t("Backup failed", "備份失敗"),
    invalid: t("Invalid backup record", "備份記錄無效"),
    canary_changed: t("Canary file changed", "監測檔案被修改"),
    mass_changes: t("Bulk file changes reported", "偵測到大量檔案變動"),
    ok: t("Last job succeeded", "上次備份成功"),
    unknown: t("Unknown", "未知"),
  };
  const dates = (v?: number | null) =>
    v ? new Date(v * 1000).toLocaleString(zh ? "zh-TW" : "en-AU") : "—";
  const events = op?.incidents || [];
  const open = events.filter((e) => !e.closed);
  const acknowledged = (id: number) =>
    acked.includes(id) || !!events.find((e) => e.id === id)?.acknowledged;
  async function submit(id?: number) {
    error(false);
    pending(true);
    show("");
    try {
      if (!demo) {
        const endpoint = id ? "/api/incidents/" + id + "/ack" : "/api/advice";
        const res = await fetch(
          endpoint + "?node=" + encodeURIComponent(node) + "&zh=" + zh,
          {
            method: "POST",
            headers: {
              Authorization: "Bearer " + sessionStorage.getItem("token"),
            },
            signal: AbortSignal.timeout(15000),
          },
        );
        if (!res.ok) throw Error();
        if (!id) show((await res.json()).answer);
        else refresh();
      }
      if (id) mark((v) => [...v, id]);
    } catch {
      error(true);
    } finally {
      pending(false);
    }
  }
  const warning = failed && (
    <p role="alert">
      {t(
        "Request failed. Refresh and check the service.",
        "要求失敗，請重新整理並檢查服務。",
      )}
    </p>
  );
  if (page === 7)
    return (
      <>
        <section>
          <h2>{t("Backup status", "備份狀態")}</h2>
          <h3 className={b?.state === "ok" ? "mint" : "unknown"}>
            {labels[b?.state || "unknown"]}
          </h3>
          <p>
            {t("Last successful backup", "上次成功備份")} ·{" "}
            {dates(b?.last_success)}
          </p>
          <p>
            {t(
              "Source: backup.json from your backup job. Confirm recovery with a restore test.",
              "資料來自備份工作產生的 backup.json。請透過還原測試確認可復原。",
            )}
          </p>
        </section>
        <section>
          <h2>{t("Ransomware indicators", "勒索軟件指標")}</h2>
          <div className="kv">
            {(["canary_changed", "mass_changes"] as const).map((k) => (
              <div key={k}>
                {labels[k]}
                <strong>
                  {b?.[k] == null
                    ? labels.unknown
                    : b[k]
                      ? t("Investigate", "需要調查")
                      : t("No change reported", "未報告變動")}
                </strong>
              </div>
            ))}
          </div>
          <p>
            {t(
              "These are external signals, not a diagnosis. Check recent jobs and protect the last known good backup before investigating unusual changes.",
              "外部訊號僅供參考。請先保護最近一次正常備份，再核對近期工作與異常變動。",
            )}
          </p>
        </section>
      </>
    );
  if (!op)
    return (
      <section>
        {t(
          "Incident history unavailable. Check history permissions.",
          "無法讀取事件記錄，請檢查權限。",
        )}
      </section>
    );
  if (page === 8)
    return (
      <>
        <section>
          <h2>{t("Incident notifications", "事件通知")}</h2>
          <div className="kv">
            {["n8n", "telegram", "email"].map((c) => (
              <div key={c}>
                {c}
                <b>
                  {op.channels.includes(c)
                    ? t("Configured", "已設定")
                    : t("Off", "關閉")}
                </b>
              </div>
            ))}
          </div>
          <p>
            {t(
              "Configure channels on the server. New incidents are queued once per channel. Acknowledging an incident stops pending retries. CVE alerts are managed separately by the watcher.",
              "請於伺服器設定通知。每個新事件各通道排程一次。確認事件後停止重試。漏洞通知另由監控程式管理。",
            )}
          </p>
        </section>
        <section>
          <h2>{t("Delivery history", "傳送記錄")}</h2>
          {!op.deliveries.length && (
            <p>{t("No deliveries yet", "尚無傳送記錄")}</p>
          )}
          <div className="kv">
            {op.deliveries.map((d) => (
              <div key={d.channel + d.incident}>
                <span>
                  #{d.incident} · {d.channel} · {dates(d.stamp)}
                </span>
                <b>
                  {d.sent
                    ? t("Sent", "已發送")
                    : d.attempts >= 3
                      ? t("Failed", "失敗")
                      : acknowledged(d.incident) ||
                          !open.some((e) => e.id === d.incident)
                        ? t("Stopped", "已停止")
                        : t("Pending", "等待中")}{" "}
                  · {d.attempts}/3
                </b>
              </div>
            ))}
          </div>
        </section>
      </>
    );
  if (page === 9)
    return (
      <section>
        <h2>{t("Incident briefing", "事件摘要")}</h2>
        <p>
          {t("Open signals", "未結案訊號")} ·{" "}
          {open.map((e) => labels[e.kind]).join(" · ") || "—"}
        </p>
        <p>
          {t(
            "Only open signal categories and your language go to the configured AI service when you request a summary. Verify its suggestions before acting.",
            "只有在要求摘要時才將未結案的訊號類別和語言傳送至指定 AI 服務。採取行動前請核實建議。",
          )}
        </p>
        {op.ai && !demo ? (
          <button
            className="accent"
            disabled={busy || !open.length}
            onClick={() => submit()}
          >
            {busy ? "…" : t("Generate summary", "產生摘要")}
          </button>
        ) : (
          <p>
            {t(
              "AI is off. Configure an HTTPS chat endpoint and model on the server to enable it.",
              "AI 已關閉。請在伺服器設定 HTTPS 對話端點和模型。",
            )}
          </p>
        )}
        {warning}
        <p style={{ whiteSpace: "pre-wrap" }}>{result}</p>
      </section>
    );
  const view = events.filter(
    (e) => filter === "all" || (filter === "closed" ? e.closed : !e.closed),
  );
  return (
    <>
      {" "}
      <section>
        <div className="tools">
          <h2>
            {t("Incident log", "事件記錄")} · {open.length}{" "}
            {t("open", "未結案")}
          </h2>
          <select
            aria-label={t("Incident status", "事件狀態")}
            value={filter}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="all">{t("All", "全部")}</option>
            <option value="open">{t("Open", "未結案")}</option>
            <option value="closed">{t("Recovered", "已恢復")}</option>
          </select>
        </div>
        {warning}
        {!view.length && <p>{t("No matching incidents", "沒有相符事件")}</p>}
        {view.map((e) => (
          <div className="incident" key={e.id}>
            <div>
              <b>
                #{e.id} · {labels[e.kind]}
              </b>
              <small>
                {dates(e.opened)}{" "}
                {e.acknowledged &&
                  " · " +
                    t("Acknowledged", "已確認") +
                    " " +
                    dates(e.acknowledged)}
              </small>
            </div>
            {e.closed ? (
              <span className="mint">
                {t("Recovered", "已恢復")} · {dates(e.closed)}
              </span>
            ) : acknowledged(e.id) ? (
              <span>{t("Acknowledged · still open", "已確認 · 未結案")}</span>
            ) : (
              <button disabled={busy} onClick={() => submit(e.id)}>
                <Check />
                {t("Acknowledge", "確認")}
              </button>
            )}
          </div>
        ))}
      </section>
      <section>
        <h2>{t("Device changes", "裝置變動")}</h2>
        {!op.changes?.length && (
          <p>
            {t(
              "No DSM build or container count changes recorded.",
              "未記錄 DSM 組建或容器數量變動。",
            )}
          </p>
        )}
        {op.changes?.map((c, i) => (
          <div className="incident" key={i}>
            <b>
              {c.kind === "DSM"
                ? "DSM"
                : t("Running containers", "運行中的容器")}{" "}
              · {c.previous} → {c.current}
            </b>
            <small>{dates(c.stamp)}</small>
          </div>
        ))}
      </section>
    </>
  );
}
