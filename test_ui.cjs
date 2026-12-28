const { JSDOM } = require("jsdom"),
  fs = require("fs"),
  assert = require("node:assert/strict");
const preview = fs
  .readFileSync("NASwatch-preview.html", "utf8")
  .replace('<script type="module">', "<script>");
const { window: w } = new JSDOM(preview, {
  runScripts: "dangerously",
  url: "https://localhost/",
});
const doc = w.document,
  wait = () => new Promise((resolve) => setTimeout(resolve, 75)),
  get = (s) => doc.querySelector(s),
  all = (s) => [...doc.querySelectorAll(s)];
w.scrollTo = () => {};
w.HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
w.HTMLDialogElement.prototype.close = function () {
  this.open = false;
};
async function click(s) {
  let b = typeof s === "string" ? get(s) : s;
  assert.ok(b);
  b.click();
  await wait();
}
(async () => {
  await wait();
  assert.equal(all("tbody tr").length, 7);
  await click(".layoutTools button");
  await click(".editor>div:first-child button:last-child");
  assert.equal(get("[data-widget]").dataset.widget, "history");
  await click(".editor input");
  assert.ok(!get(".history"));
  await click(".editor>button");
  assert.ok(get(".history"));
  await click(".layoutTools button");
  await click(".incidentLink");
  assert.equal(all(".incident").length, 2);
  await click(".incident button");
  assert.match(doc.body.textContent, /Acknowledged/);
  await click(all("nav button")[7]);
  assert.match(doc.body.textContent, /Backup overdue/);
  await click(all("nav button")[8]);
  assert.match(doc.body.textContent, /No deliveries yet/);
  await click(all("nav button")[9]);
  assert.match(doc.body.textContent, /AI is off/);
  function switchDevice(value) {
    const selector = get(".deviceSelect");
    selector.value = value;
    selector.dispatchEvent(new w.Event("change", { bubbles: true }));
    return wait();
  }
  await switchDevice("studio");
  assert.match(get(".summary").textContent, /32%/);
  assert.ok(!get(".incidentLink"));
  await switchDevice("primary");
  assert.match(get(".summary").textContent, /18%/);
  await click("button.cve");
  assert.ok(get("dialog").textContent.includes("CVE-2024-10441"));
  await click("dialog button");
  await click(".legend button");
  assert.equal(all("tbody tr").length, 1);
  await click("header .plain");
  assert.equal(get("h1").textContent, "漏洞");
  await click("header .icon");
  assert.equal(doc.documentElement.className, "");
  await click(all("nav button")[2]);
  assert.ok(doc.body.textContent.includes("ContainerManager"));
  await click(all("nav button")[3]);
  let form = get("form");
  form.elements.service.value = "DSM";
  form.elements.inside.value = "5001";
  form.elements.outside.value = "12345";
  await click("form button");
  assert.ok(get(".rule").textContent.includes("可能對外曝露"));
  await click(".map button:nth-child(2)");
  assert.match(get(".inventory").textContent, /12345 → 5001/);
  await click(".rule button");
  assert.equal(all(".rule").length, 0);
  await click(all("nav button")[4]);
  assert.equal(all("details").length, 4);
  await click(all("nav button")[0]);
  assert.equal(all("tbody tr").length, 7);
  await click(".ranges button");
  assert.equal(get(".ranges button").getAttribute("aria-pressed"), "true");
  const metric = get(".history select");
  metric.value = "network";
  metric.dispatchEvent(new w.Event("change", { bubbles: true }));
  await wait();
  assert.match(get(".readout").textContent, /KiB/);
  await click(".summary button:last-child");
  assert.match(doc.body.textContent, /48MiB/);
  const mode = get("header .mode");
  mode.value = "black";
  mode.dispatchEvent(new w.Event("change", { bubbles: true }));
  await wait();
  assert.equal(doc.documentElement.className, "dark black");
  await click(".collapseNav");
  assert.ok(get("header.compact"));
  await click("nav button");
  await click(".attention");
  assert.equal(get(".tools select").value, "attention");
  console.log("UI interactions passed");
  w.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
