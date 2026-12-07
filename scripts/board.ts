// Writes <out>/board.html: an overview strip per app, then every screen of every app in walk order
// with its stages, friction, text, patterns, and tactics. Validates first and writes nothing when
// validation fails.
// Usage: bun scripts/board.ts [out folder, default ./teardown]

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  type App,
  type Shot,
  assertSameSet,
  esc,
  loadTeardown,
  outArg,
  stopOnProblems,
} from "./lib.ts";

// A swatch per stage in docs/METHOD.md, "Stages". A stage missing here fails the script.
const STAGE_SWATCH: Record<string, string> = {
  intro: "#7d93b2",
  stat: "#4c6ef5",
  quiz: "#38c9b0",
  "info-ask": "#178a7c",
  "take-away": "#e5484d",
  "give-back": "#30a46c",
  ownership: "#8e4ec6",
  reward: "#f5a524",
  activity: "#d6409f",
  "plan-build": "#f76b15",
  "plan-reveal": "#b54708",
  permission: "#8b8d98",
  "account-wall": "#3f4450",
  paywall: "#1b1d24",
  "exit-offer": "#8f1d26",
  "post-paywall": "#c9ccd3",
  other: "#f2f2f2",
};

const SHOT_WIDTH = 180;
const STRIP_STEP = 10;
const STRIP_HEIGHT = 44;

const swatch = (stage: string): string => STAGE_SWATCH[stage] ?? "#f2f2f2";
const screenId = (app: App, shot: Shot): string =>
  `${app.slug}-${shot.capture.n}`;

/** One bar per screen: its color is the main stage and its height grows with friction. */
function strip(app: App): string {
  const bars = app.shots
    .map((shot, i) => {
      const c = shot.capture;
      const h = 10 + c.friction * 6;
      const tip = `${c.n}: ${c.stages.join(", ")}; friction ${c.friction}${c.headline ? `; ${c.headline}` : ""}`;
      return `<a href="#${screenId(app, shot)}"><rect x="${i * STRIP_STEP}" y="${STRIP_HEIGHT - h}" width="${STRIP_STEP - 2}" height="${h}" rx="1" fill="${swatch(c.stages[0] ?? "other")}"><title>${esc(tip)}</title></rect></a>`;
    })
    .join("");
  const width = Math.max(STRIP_STEP, app.shots.length * STRIP_STEP);
  return `<svg class="strip" width="${width}" height="${STRIP_HEIGHT}" viewBox="0 0 ${width} ${STRIP_HEIGHT}" role="img" aria-label="${esc(`${app.slug}: ${app.shots.length} screens`)}">${bars}</svg>`;
}

function overviewRow(app: App): string {
  const paywall = app.shots.find((s) => s.capture.stages.includes("paywall"));
  return `<tr><th scope="row"><a href="#${esc(app.slug)}">${esc(app.slug)}</a></th><td>${app.shots.length}</td><td>${paywall === undefined ? "none" : paywall.capture.n}</td><td>${strip(app)}</td></tr>`;
}

function tag(
  kind: "pattern" | "tactic",
  name: string,
  evidence: string,
): string {
  return `<mark class="${kind}" title="${esc(evidence)}">${esc(name)}</mark>`;
}

function screen(app: App, shot: Shot): string {
  const c = shot.capture;
  const height = Math.round(
    (SHOT_WIDTH * shot.image.height) / shot.image.width,
  );
  const stages = c.stages
    .map(
      (s) =>
        `<span class="stage" style="--swatch:${swatch(s)}">${esc(s)}</span>`,
    )
    .join("");
  const details = [
    c.headline ? `<p class="headline">${esc(c.headline)}</p>` : "",
    c.options.length > 0
      ? `<p class="small">Options: ${c.options.map(esc).join("; ")}</p>`
      : "",
    c.cta ? `<p class="small">Button: ${esc(c.cta)}</p>` : "",
    c.patterns.length > 0
      ? `<p class="tags">${c.patterns.map((t) => tag("pattern", t.pattern, t.evidence)).join("")}</p>`
      : "",
    c.tactics.length > 0
      ? `<p class="tags">${c.tactics.map((t) => tag("tactic", t.tactic, t.evidence)).join("")}</p>`
      : "",
    c.note ? `<p class="small note">${esc(c.note)}</p>` : "",
  ].join("");
  const seconds = c.seconds === null ? "" : `, ${c.seconds} s`;
  return `<li id="${screenId(app, shot)}">
<img src="${esc(`${app.slug}/${c.file}`)}" width="${SHOT_WIDTH}" height="${height}" alt="${esc(`${app.slug} screen ${c.n}`)}" loading="lazy">
<div class="meta"><strong>${c.n}</strong> ${stages}<span class="small">friction ${c.friction}${seconds}</span></div>
${details}
</li>`;
}

function article(app: App): string {
  return `<article id="${esc(app.slug)}"><h2>${esc(app.slug)}</h2><ol class="screens">${app.shots.map((s) => screen(app, s)).join("\n")}</ol></article>`;
}

function page(apps: App[], stages: string[]): string {
  const screens = apps.reduce((sum, a) => sum + a.shots.length, 0);
  const legend = stages
    .map(
      (s) =>
        `<li><span class="stage" style="--swatch:${swatch(s)}">${esc(s)}</span></li>`,
    )
    .join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Onboarding teardown</title>
<style>
  :root { color-scheme: light; --ink: #1b1d24; --muted: #5d606b; --line: #dfe1e6; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 28px 32px 64px; font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; color: var(--ink); background: #f7f7f9; }
  h1 { margin: 0; font-size: 22px; }
  h2 { margin: 40px 0 14px; font-size: 18px; }
  a { color: inherit; cursor: pointer; }
  .lede { margin: 6px 0 18px; color: var(--muted); }
  .legend { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 24px; padding: 0; list-style: none; }
  .stage { display: inline-block; margin-right: 4px; padding: 0 7px; border-radius: 6px; font-size: 12px; border-left: 6px solid var(--swatch); background: #fff; box-shadow: inset 0 0 0 1px var(--line); }
  table { border-collapse: collapse; background: #fff; box-shadow: 0 0 0 1px var(--line); border-radius: 8px; }
  th, td { padding: 8px 12px; text-align: left; vertical-align: middle; border-bottom: 1px solid var(--line); }
  thead th { font-size: 12px; color: var(--muted); font-weight: 600; }
  .strip { display: block; }
  .screens { display: grid; grid-template-columns: repeat(auto-fill, ${SHOT_WIDTH + 24}px); gap: 14px; margin: 0; padding: 0; list-style: none; }
  .screens li { padding: 12px; background: #fff; border-radius: 12px; box-shadow: 0 0 0 1px var(--line); }
  .screens img { display: block; width: ${SHOT_WIDTH}px; height: auto; border-radius: 8px; background: var(--line); }
  .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin: 8px 0 4px; }
  .screens p { margin: 4px 0; }
  .headline { font-weight: 600; }
  .small { font-size: 12px; color: var(--muted); }
  .tags { display: flex; flex-wrap: wrap; gap: 4px; }
  mark { padding: 1px 6px; border-radius: 6px; font-size: 11px; cursor: help; }
  mark.pattern { background: var(--ink); color: #fff; }
  mark.tactic { background: transparent; color: var(--ink); box-shadow: inset 0 0 0 1px var(--muted); }
</style>
</head>
<body>
<h1>Onboarding teardown</h1>
<p class="lede">${apps.length} apps and ${screens} screens. In each strip a bar is one screen: its color is the main stage and its height is the friction (docs/METHOD.md). Dark tags are the eight patterns and outlined tags are other tactics; hover a tag to read its evidence.</p>
<ul class="legend">${legend}</ul>
<table>
<thead><tr><th>App</th><th>Screens</th><th>First paywall</th><th>Flow</th></tr></thead>
<tbody>${apps.map(overviewRow).join("\n")}</tbody>
</table>
${apps.map(article).join("\n")}
</body>
</html>
`;
}

const teardown = loadTeardown(outArg());
assertSameSet(
  "Stage swatches",
  teardown.vocabulary.stages,
  Object.keys(STAGE_SWATCH),
);
stopOnProblems(teardown, true);
const path = join(teardown.out, "board.html");
writeFileSync(path, page(teardown.apps, teardown.vocabulary.stages));
console.log(
  `${path}: ${teardown.apps.length} apps, ${teardown.apps.reduce((s, a) => s + a.shots.length, 0)} screens`,
);
