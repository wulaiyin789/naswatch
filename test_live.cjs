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
  assert.equal(url, "/api/status");
  assert.equal(opts.headers.Authorization, "Bearer test");
  return {
    ok: true,
    json: async () => ({
      report: JSON.parse(fs.readFileSync("report.sample")),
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
