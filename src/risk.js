export function assess(row, d, branch) {
  const release = d?.productversion || branch;
  const build = d?.buildnumber,
    patch = d?.smallfixnumber;
  const results = [];
  for (const a of row.vendor || []) {
    const fixes = a.fixed_versions || {};
    const key = Object.keys(fixes)
      .filter(
        (k) =>
          k.startsWith("DSM ") && (release + ".").startsWith(k.slice(4) + "."),
      )
      .sort((a, b) => b.length - a.length)[0];
    if (!key) continue;
    const instruction = String(fixes[key]).trim();
    if (
      !/^(?:(?:upgrade|update) to )?\d+\.\d+(?:\.\d+)?-\d{4,}(?:-\d+| Update \d+)?(?: or \d+\.\d+(?:\.\d+)?-\d{4,}(?:-\d+| Update \d+)?)*(?: or above)?\.?$/i.test(
        instruction,
      )
    )
      return { status: "review" };
    const values = [
      ...String(fixes[key]).matchAll(
        /\b(\d+\.\d+(?:\.\d+)?)-(\d{4,})(?:-(\d+)|\s+Update\s+(\d+))?/gi,
      ),
    ].filter((m) => m[1] === release);
    if (!values.length) continue;
    const targets = values
      .map((m) => [Number(m[2]), Number(m[3] || m[4] || 0)])
      .sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    if (
      targets.some(
        ([b, u]) =>
          !Number.isSafeInteger(b) ||
          !Number.isSafeInteger(u) ||
          b !== targets[0][0] ||
          u !== targets[0][1],
      )
    )
      return { status: "review" };
    results.push(targets[0]);
  }
  const goal = results.sort((a, b) => b[0] - a[0] || b[1] - a[1])[0];
  if (!goal) return { status: "review" };
  const fixed = release + "-" + goal.join("-");
  if (!d?.productversion || !build || patch == null)
    return { status: "unknown", fixed };
  return {
    status:
      build < goal[0] || (build === goal[0] && patch < goal[1])
        ? "below"
        : "meets",
    fixed,
  };
}
export function linked(rule, d) {
  return !!d?.sockets?.some(
    ([p, n]) => p.startsWith(rule.proto) && n === Number(rule.inside),
  );
}

// Only a complete package name and simple vendor threshold qualify for comparison.
// Product editions, version ranges and partial package names stay unresolved.
export function packageEvidence(row, device) {
  const normalize = (name) => name.toLowerCase().replace(/\s+/g, "");
  const results = [];
  for (const advisory of row.vendor || []) {
    for (const [name, text] of Object.entries(advisory.fixed_versions || {})) {
      if (/^DSM\b/i.test(name)) continue;
      const matches = (device?.packages || []).filter(
        ([id]) => normalize(id) === normalize(name),
      );
      if (matches.length !== 1) continue;
      const installed = matches[0][1];
      const fixed =
        /^(?:upgrade to )?(\d+(?:\.\d+){1,3}(?:-\d+)?)(?: or above)?\.?$/i.exec(
          String(text).trim(),
        )?.[1];
      let status = "review";
      if (
        fixed &&
        /^\d+(?:\.\d+){1,3}(?:-\d+)?$/.test(installed) &&
        installed.replace(/\d+/g, "#") === fixed.replace(/\d+/g, "#")
      ) {
        const a = installed.split(/[.-]/).map(Number),
          b = fixed.split(/[.-]/).map(Number);
        const i = a.findIndex((v, i) => v !== b[i]);
        if (a.every(Number.isSafeInteger) && b.every(Number.isSafeInteger))
          status = i >= 0 && a[i] < b[i] ? "below" : "meets";
      }
      results.push({ name, installed, fixed, status });
    }
  }
  return results;
}
