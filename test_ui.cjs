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
  await click(".rule button");
  assert.equal(all(".rule").length, 0);
  await click(all("nav button")[4]);
  assert.equal(all("details").length, 4);
  await click(all("nav button")[0]);
  assert.equal(all("tbody tr").length, 7);
  console.log("UI interactions passed");
  w.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
