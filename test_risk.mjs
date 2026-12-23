import assert from "node:assert/strict";
import { assess, linked } from "./src/risk.js";
const a = {
  vendor: [
    {
      fixed_versions: {
        "DSM 7.2": "Upgrade to 7.2.2-72806-11 or 7.2.1-69057-14",
        "DSM 7.4": "Upgrade to 7.4.1-90080 Update 2",
      },
    },
  ],
};
const d = { productversion: "7.2.1", buildnumber: 69057, smallfixnumber: 13 };
assert.equal(assess(a, d).status, "below");
assert.equal(assess(a, { ...d, smallfixnumber: 14 }).status, "meets");
assert.equal(assess(a, null, "7.2.1").status, "unknown");
assert.equal(
  assess(a, { productversion: "7.4.1", buildnumber: 90080, smallfixnumber: 1 })
    .status,
  "below",
);
assert.equal(
  assess(a, { productversion: "7.4.1", buildnumber: 90080, smallfixnumber: 2 })
    .status,
  "meets",
);
assert.equal(assess(a, { productversion: "7.3.2" }).status, "review");
assert.equal(
  linked({ proto: "tcp", inside: 5001 }, { sockets: [["udp", 5001]] }),
  false,
);
console.log("Branch and port checks passed");
import { packageEvidence } from "./src/risk.js";
const pkg = {
  vendor: [
    { fixed_versions: { "Synology Photos": "Upgrade to 1.7.0-111 or above." } },
  ],
};
const evidence = (v) =>
  packageEvidence(pkg, { packages: [["SynologyPhotos", v]] })[0];
assert.equal(evidence("1.7.0-99").status, "below");
assert.equal(evidence("1.7.0-111").status, "meets");
assert.equal(evidence("1.7.0").status, "review");
assert.equal(evidence("unknown").status, "review");
assert.equal(packageEvidence(pkg, { packages: [["Photos", "1.2"]] }).length, 0);
for (const text of [
  "Affected before 7.2.1-69057-1, except Update 3",
  "7.2.1-69057-3 or 7.2.1-69057-5",
  "7.2.1-69057-beta",
]) {
  assert.equal(
    assess({ vendor: [{ fixed_versions: { "DSM 7.2.1": text } }] }, d).status,
    "review",
  );
}
