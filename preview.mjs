import { samplePayload } from "./sample.mjs";
import { readFileSync, writeFileSync } from "node:fs";
const read = (file) => readFileSync(file, "utf8");
const payload = samplePayload();
writeFileSync(
  "NASwatch-preview.html",
  read("index.html")
    .replace(
      "</title>",
      " | Offline preview</title><style>" + read("dist/ui.css") + "</style>",
    )
    .replace(
      /<script.*<\/script>/,
      () =>
        "<script>window.__sample=" +
        payload +
        '</script><script type="module">' +
        read("dist/ui.js").replaceAll("</script", "<\\/script") +
        "</script>",
    ),
);
