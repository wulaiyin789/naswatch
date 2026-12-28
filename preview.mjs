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

// Add the installable shell only to production, never to the standalone sample.
const { createHash } = await import("node:crypto");
const shell = read("dist/index.html").replace(
  "<title>",
  '<link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#151f30"><title>',
);
writeFileSync("dist/index.html", shell);
const hash = createHash("sha256")
  .update(shell)
  .update(read("dist/ui.js"))
  .update(read("dist/ui.css"));
for (const name of ["manifest.webmanifest", "icon-192.png", "icon-512.png"]) {
  const asset = readFileSync("pwa/" + name);
  hash.update(asset);
  writeFileSync("dist/" + name, asset);
}
const worker = read("pwa/sw.js");
writeFileSync(
  "dist/sw.js",
  worker.replace("__VERSION__", hash.update(worker).digest("hex").slice(0, 16)),
);
