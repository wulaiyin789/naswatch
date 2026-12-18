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
    const values = [
      ...String(fixes[key]).matchAll(
        /\b(\d+\.\d+(?:\.\d+)?)-(\d{4,})(?:-(\d+)|\s+Update\s+(\d+))?/gi,
      ),
    ].filter((m) => m[1] === release);
    if (!values.length) continue;
    const targets = values
      .map((m) => [Number(m[2]), Number(m[3] || m[4] || 0)])
      .sort((a, b) => b[0] - a[0] || b[1] - a[1]);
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
