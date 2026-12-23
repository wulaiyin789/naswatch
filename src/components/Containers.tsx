import type { Device } from "../types";
import type { Translate } from "./History";

export function Containers({
  items,
  t,
}: {
  items: Device["containers"];
  t: Translate;
}) {
  return (
    <section>
      <h2>{t("Container inventory", "容器清單")}</h2>
      {!items ? (
        <p>
          {t(
            "Inventory unavailable. Optional collection requires COLLECT_CONTAINERS=1 and existing Docker access.",
            "未能取得容器資料。選用收集功能需要 COLLECT_CONTAINERS=1 和現有 Docker 權限。",
          )}
        </p>
      ) : (
        <>
          <p>
            {items.filter((c) => c.state === "running").length} / {items.length}{" "}
            {t("running at last snapshot", "個容器於上次收集時運行中")}
          </p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    t("Container", "容器"),
                    t("State", "狀態"),
                    "CPU",
                    t("Memory", "記憶體"),
                    t("Uptime", "運行時間"),
                  ].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.name}>
                    <td>{c.name}</td>
                    <td className={c.state === "running" ? "mint" : "unknown"}>
                      {c.state}
                    </td>
                    <td>{c.cpu || "—"}</td>
                    <td>{c.memory || "—"}</td>
                    <td>{c.uptime || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
