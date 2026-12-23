import { readFileSync } from "node:fs";

export function samplePayload() {
  const read = (file) => readFileSync(file, "utf8");
  const sample = {
    ...JSON.parse(read("preview.json")),
    report: JSON.parse(read("report.sample")),
  };
  return JSON.stringify(sample).replaceAll("<", "\\u003c");
}
