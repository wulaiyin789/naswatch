const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const handlers = {};
vm.runInNewContext(fs.readFileSync("dist/sw.js", "utf8"), {
  URL,
  self: {
    location: { origin: "https://localhost" },
    addEventListener: (event, fn) => (handlers[event] = fn),
  },
  caches: { open: async () => ({ match: async () => "cached" }) },
});
async function check(path, opts = {}) {
  let result;
  handlers.fetch({
    request: new Request("https://localhost" + path, opts),
    respondWith: (r) => (result = r),
  });
  return await result;
}
(async () => {
  assert.equal(await check("/ui.js"), "cached");
  for (const url of [
    "/api/status",
    "/api/history?start=1&end=2",
    "/history/metrics.sqlite3",
    "/ui.js?x=1",
  ]) {
    assert.equal(await check(url), undefined);
  }
  assert.equal(
    await check("/ui.js", { headers: { Authorization: "Bearer sample" } }),
    undefined,
  );
  assert.equal(await check("/api/advice", { method: "POST" }), undefined);
  console.log("Static shell cache boundary passed");
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
