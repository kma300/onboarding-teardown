// Prints the plain counts the synthesis rests on, as Markdown, using the definitions in
// docs/ANALYST.md ("Definitions"). Validates first; writes no file.
// Usage: bun scripts/counts.ts [out folder, default ./teardown]

import {
  type App,
  type Shot,
  loadTeardown,
  outArg,
  stopOnProblems,
} from "./lib.ts";

const BUCKETS = [
  "first third",
  "middle third",
  "last third",
  "paywall and after",
] as const;
type Bucket = (typeof BUCKETS)[number];

const has = (shot: Shot, stage: string): boolean =>
  shot.capture.stages.includes(stage);
const nums = (shots: Shot[]): string =>
  shots.length === 0 ? "none" : shots.map((s) => s.capture.n).join(", ");

/** The index of the first paywall capture, or the capture count when the walk reached none. */
function flowLength(app: App): number {
  const i = app.shots.findIndex((s) => has(s, "paywall"));
  return i < 0 ? app.shots.length : i;
}

function bucketOf(index: number, flow: number): Bucket {
  if (index >= flow) return "paywall and after";
  const third = Math.min(3, Math.max(1, Math.ceil((3 * (index + 1)) / flow)));
  return BUCKETS[third - 1] ?? "first third";
}

function table(header: string[], rows: string[][]): string {
  return [
    `| ${header.join(" | ")} |`,
    `| ${header.map(() => "---").join(" | ")} |`,
    ...rows.map((r) => `| ${r.join(" | ")} |`),
  ].join("\n");
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const a = sorted[mid] ?? 0;
  return sorted.length % 2 === 1 ? a : (a + (sorted[mid - 1] ?? a)) / 2;
}

const teardown = loadTeardown(outArg());
stopOnProblems(teardown, true);
const { apps, vocabulary } = teardown;
const lines: string[] = [
  `# Counts for ${teardown.out}`,
  "",
  `${apps.length} apps. Definitions: docs/ANALYST.md, "Definitions".`,
];

const totals = new Map<string, Map<Bucket, number>>();
const appsWith = new Map<string, Set<string>>();
/** Per app, each stage's first position before the paywall, as a percent of the flow. */
const firstPositions = new Map<string, Map<string, number>>();

for (const app of apps) {
  const flow = flowLength(app);
  const reached = flow < app.shots.length;
  const bucketed = app.shots.map((shot, i) => ({
    shot,
    bucket: bucketOf(i, flow),
  }));
  lines.push("", `## ${app.slug}`, "");
  lines.push(
    `${app.shots.length} captures; ${reached ? `first paywall at ${app.shots[flow]?.capture.n}, ${flow} captures before it` : "no paywall reached"}.`,
  );

  lines.push("", "### Patterns by part of the flow (capture numbers)", "");
  lines.push(
    table(
      ["pattern", ...BUCKETS],
      vocabulary.patterns.map((pattern) => [
        pattern,
        ...BUCKETS.map((bucket) => {
          const hits = bucketed
            .filter(
              (b) =>
                b.bucket === bucket &&
                b.shot.capture.patterns.some((t) => t.pattern === pattern),
            )
            .map((b) => b.shot);
          const byBucket = totals.get(pattern) ?? new Map<Bucket, number>();
          byBucket.set(bucket, (byBucket.get(bucket) ?? 0) + hits.length);
          totals.set(pattern, byBucket);
          if (hits.length > 0)
            appsWith.set(
              pattern,
              (appsWith.get(pattern) ?? new Set()).add(app.slug),
            );
          return hits.length === 0 ? "0" : `${hits.length} (${nums(hits)})`;
        }),
      ]),
    ),
  );

  lines.push("", "### Other tactics (capture numbers)", "");
  lines.push(
    table(
      ["tactic", "captures"],
      vocabulary.tactics.map((tactic) => {
        const hits = app.shots.filter((s) =>
          s.capture.tactics.some((t) => t.tactic === tactic),
        );
        return [
          tactic,
          hits.length === 0 ? "0" : `${hits.length} (${nums(hits)})`,
        ];
      }),
    ),
  );

  lines.push("", "### Stage order (main stage runs)", "");
  const runs: { stage: string; from: number; to: number }[] = [];
  for (const shot of app.shots) {
    const stage = shot.capture.stages[0] ?? "other";
    const last = runs[runs.length - 1];
    if (last !== undefined && last.stage === stage) last.to = shot.capture.n;
    else runs.push({ stage, from: shot.capture.n, to: shot.capture.n });
  }
  lines.push(
    runs
      .map(
        (r) => `${r.stage} ${r.from === r.to ? r.from : `${r.from}-${r.to}`}`,
      )
      .join(", "),
  );
  const firsts = new Map<string, number>();
  app.shots.slice(0, flow).forEach((shot, i) => {
    for (const stage of shot.capture.stages) {
      if (!firsts.has(stage))
        firsts.set(stage, Math.round((100 * (i + 1)) / flow));
    }
  });
  firstPositions.set(app.slug, firsts);

  lines.push(
    "",
    "### Friction by part of the flow (captures at each level)",
    "",
  );
  lines.push(
    table(
      ["part", "captures", ...vocabulary.friction.map((f) => `level ${f}`)],
      BUCKETS.map((bucket) => {
        const inBucket = bucketed
          .filter((b) => b.bucket === bucket)
          .map((b) => b.shot);
        return [
          bucket,
          String(inBucket.length),
          ...vocabulary.friction.map((f) =>
            String(inBucket.filter((s) => s.capture.friction === f).length),
          ),
        ];
      }),
    ),
  );

  const beforePaywall = app.shots.slice(0, flow);
  const costly = app.shots.filter(
    (s) =>
      (has(s, "ownership") || has(s, "activity")) && s.capture.friction >= 2,
  );
  const infoAsks = beforePaywall.filter((s) => has(s, "info-ask"));
  const lastInfo = infoAsks[infoAsks.length - 1];
  lines.push("", "### Positions", "");
  lines.push(`- Costly acts: ${nums(costly)}`);
  lines.push(
    `- Last info ask before the paywall: ${lastInfo === undefined ? "none" : lastInfo.capture.n}`,
  );
  lines.push(
    `- First paywall: ${reached ? app.shots[flow]?.capture.n : "none"}`,
  );
  lines.push(
    `- Permission asks: ${nums(app.shots.filter((s) => has(s, "permission")))}`,
  );
  lines.push(
    `- Account walls: ${nums(app.shots.filter((s) => has(s, "account-wall")))}`,
  );
  lines.push(
    `- Sales screens (paywall, exit offer): ${nums(app.shots.filter((s) => has(s, "paywall") || has(s, "exit-offer")))}`,
  );
  lines.push(
    `- Post-paywall: ${nums(app.shots.filter((s) => has(s, "post-paywall")))}`,
  );
}

lines.push(
  "",
  "## Across apps",
  "",
  "### Patterns: tagged captures by part of the flow",
  "",
);
lines.push(
  table(
    ["pattern", "apps", ...BUCKETS],
    vocabulary.patterns.map((pattern) => [
      pattern,
      String(appsWith.get(pattern)?.size ?? 0),
      ...BUCKETS.map((bucket) => String(totals.get(pattern)?.get(bucket) ?? 0)),
    ]),
  ),
);

lines.push(
  "",
  "### Stages before the paywall: apps, and median first position (% of the flow)",
  "",
);
const stageRows = vocabulary.stages
  .map((stage) => {
    const positions = apps.flatMap((app) => {
      const at = firstPositions.get(app.slug)?.get(stage);
      return at === undefined ? [] : [at];
    });
    return {
      stage,
      apps: positions.length,
      at: positions.length === 0 ? undefined : median(positions),
    };
  })
  .filter((row) => row.at !== undefined)
  .sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
lines.push(
  table(
    ["stage", "apps", "median first position"],
    stageRows.map((r) => [r.stage, String(r.apps), `${r.at}%`]),
  ),
);

console.log(lines.join("\n"));
