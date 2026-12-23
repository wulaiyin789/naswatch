const { JSDOM } = require("jsdom"),
  fs = require("fs"),
  assert = require("node:assert/strict");
const { window: w } = new JSDOM('<div id="root"></div>', {
  runScripts: "outside-only",
  url: "https://localhost/",
});
const get = (s) => w.document.querySelector(s),
  wait = () => new Promise((r) => setTimeout(r, 80));
w.scrollTo = () => {};
w.fetch = async (url, opts) => {
  if (url.startsWith("/api/history?")) {
    assert.equal(opts.headers.Authorization, "Bearer test");
    return {
      ok: true,
      json: async () => ({
        step: 1,
        points: [
          {
            timestamp: Math.floor(Date.now() / 1000) - 300,
            cpu: 22,
            memory: 55,
          },
        ],
      }),
    };
  }
  assert.equal(url, "/api/status");
  assert.equal(opts.headers.Authorization, "Bearer test");
  const report = JSON.parse(fs.readFileSync("report.sample"));
  report.cves.forEach((row, i) => {
    row.published = ["", "2024-12-31", "2026-02-01", "2025-03-20"][i];
  });
  return {
    ok: true,
    json: async () => ({
      report,
      device: null,
      errors: [],
      branch: "7.2.1",
      interval: 6,
    }),
  };
};
w.eval(fs.readFileSync("dist/ui.js", "utf8"));
(async () => {
  await wait();
  get("input").value = "test";
  get("form button").click();
  await wait();
  assert.ok(get(".unknown"));
  assert.match(get(".readout").textContent, /22%/);
  const dates = () =>
    [...w.document.querySelectorAll("tbody td:nth-child(3)")].map(
      (td) => td.textContent,
    );
  const header = get("th:nth-child(3)");
  const descending = [
    "2026-02-01",
    "2025-03-20",
    "2024-12-31",
    "—",
    "—",
    "—",
    "—",
  ];
  assert.equal(header.getAttribute("aria-sort"), "descending");
  assert.deepEqual(dates(), descending);
  header.querySelector("button").click();
  await wait();
  assert.equal(header.getAttribute("aria-sort"), "ascending");
  assert.deepEqual(dates(), [
    "2024-12-31",
    "2025-03-20",
    "2026-02-01",
    "—",
    "—",
    "—",
    "—",
  ]);
  header.querySelector("button").click();
  await wait();
  assert.deepEqual(dates(), descending);
  get("nav button:nth-child(3)").click();
  await wait();
  get("[name=build]").value = "69057";
  get("[name=update]").value = "12";
  get("form button").click();
  await wait();
  get("nav button").click();
  await wait();
  assert.ok(get(".below"));
  assert.ok(get(".meets"));
  console.log("Login, manual comparison and missing telemetry passed");
  w.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
