// Writes <out>/screens-by-intent.whiteboard.json, a board file for the open-source Whiteboard app
// (https://github.com/kma300/whiteboard) to import. Each app is one row of its screens in walk
// order, and each run of consecutive screens with the same intent sits on one colored band. A
// screen's intent comes from its main stage through INTENT_OF_STAGE. Item shapes follow
// Whiteboard's src/model/types.ts, and the file follows what its src/persist/io.ts importer keeps.
// Validates first and writes nothing when validation fails.
// Usage: bun scripts/whiteboard.ts [out folder, default ./teardown]

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  type App,
  type Capture,
  type Shot,
  assertSameSet,
  dataUri,
  loadTeardown,
  outArg,
  stopOnProblems,
} from "./lib.ts";

type IntentKey =
  | "welcome"
  | "easy"
  | "problem"
  | "answer"
  | "heavier"
  | "commitment"
  | "praise"
  | "plan"
  | "sale"
  | "after"
  | "unclassified";

interface Intent {
  title: string;
  aim: string;
  color: string;
}

// In legend order. "after" is assigned by position (past an app's last sales screen), not by stage.
const INTENTS: Record<IntentKey, Intent> = {
  welcome: {
    title: "Welcome",
    aim: "Introduce the app and give a reason to trust it.",
    color: "#E8EEF9",
  },
  easy: {
    title: "Easy questions",
    aim: "Ask one-tap questions that keep the user moving.",
    color: "#DFF5EF",
  },
  problem: {
    title: "The problem",
    aim: "Point out what the user is missing or risking.",
    color: "#FBE4E6",
  },
  answer: {
    title: "The answer",
    aim: "Present the app as the way to get it back.",
    color: "#E3F4E1",
  },
  heavier: {
    title: "Heavier asks",
    aim: "Ask for typing, permissions, or an account.",
    color: "#DCEBF0",
  },
  commitment: {
    title: "Commitment",
    aim: "Have the user create, choose, or pledge something.",
    color: "#ECE3F7",
  },
  praise: {
    title: "Praise",
    aim: "Congratulate the user on progress so far.",
    color: "#FCF0D9",
  },
  plan: {
    title: "The plan",
    aim: "Show work being done, then a result made for the user.",
    color: "#FBE8DC",
  },
  sale: { title: "The sale", aim: "Sell the subscription.", color: "#E6E6EC" },
  after: {
    title: "After the sale",
    aim: "Screens past the last sales screen.",
    color: "#DDDDDD",
  },
  unclassified: {
    title: "Unclassified",
    aim: "Screens whose main stage is other.",
    color: "#F4F4F4",
  },
};

// The stage-to-intent rule. A quiz or info-ask screen is an easy question at friction 0 or 1 and a
// heavier ask above that. Every stage in docs/METHOD.md must appear here, or the script fails.
const INTENT_OF_STAGE: Record<string, IntentKey | "split-by-friction"> = {
  intro: "welcome",
  stat: "welcome",
  quiz: "split-by-friction",
  "info-ask": "split-by-friction",
  "take-away": "problem",
  "give-back": "answer",
  permission: "heavier",
  "account-wall": "heavier",
  ownership: "commitment",
  activity: "commitment",
  reward: "praise",
  "plan-build": "plan",
  "plan-reveal": "plan",
  paywall: "sale",
  "exit-offer": "sale",
  "post-paywall": "after",
  other: "unclassified",
};

function intentOf(c: Capture): IntentKey {
  const rule = INTENT_OF_STAGE[c.stages[0] ?? "other"] ?? "unclassified";
  if (rule !== "split-by-friction") return rule;
  return c.friction <= 1 ? "easy" : "heavier";
}

/** Consecutive screens grouped by intent; everything past the last sales screen is "after". */
function bands(app: App): { key: IntentKey; shots: Shot[] }[] {
  const keys = app.shots.map((shot) => intentOf(shot.capture));
  const lastSale = keys.lastIndexOf("sale");
  const out: { key: IntentKey; shots: Shot[] }[] = [];
  app.shots.forEach((shot, i) => {
    const key: IntentKey =
      lastSale >= 0 && i > lastSale ? "after" : (keys[i] ?? "unclassified");
    const open = out.at(-1);
    if (open?.key === key) open.shots.push(shot);
    else out.push({ key, shots: [shot] });
  });
  return out;
}

// Whiteboard item shapes (src/model/types.ts), limited to the fields this board sets.
interface Placed {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
}
type TextItem = Placed & {
  type: "text";
  text: string;
  fontSize: number;
  color: string;
  align: "left";
  bold?: true;
};
type StickyItem = Placed & {
  type: "sticky";
  text: string;
  fill: string;
  fontSize: number;
  align: "left";
};
type ImageItem = Placed & { type: "image"; src: string };
type ShapeItem = Placed & {
  type: "shape";
  shape: "roundRect";
  fill: string;
  stroke: "transparent";
  strokeWidth: 0;
  text: "";
  fontSize: number;
  color: string;
  align: "center";
};
type BoardItem = TextItem | StickyItem | ImageItem | ShapeItem;

const LAYOUT = {
  shotWidth: 200,
  shotGap: 16,
  bandPadding: 18,
  bandGap: 36,
  bandLabel: 64,
  caption: 60,
  rowGap: 140,
  rowLeft: 560,
  legendWidth: 700,
  legendGap: 40,
};

const shotHeight = (shot: Shot): number =>
  Math.round((LAYOUT.shotWidth * shot.image.height) / shot.image.width);
const clip = (s: string, max: number): string =>
  s.length > max ? `${s.slice(0, max - 3)}...` : s;

function buildBoard(apps: App[]): Record<string, BoardItem> {
  const items: Record<string, BoardItem> = {};
  let z = 0;
  const nextZ = (): number => {
    z += 1;
    return z;
  };
  const put = (item: BoardItem): void => {
    items[item.id] = item;
  };
  const label = (
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    fontSize: number,
    color: string,
    bold = false,
  ): void =>
    put({
      id,
      type: "text",
      z: nextZ(),
      x,
      y,
      w,
      h,
      text,
      fontSize,
      color,
      align: "left",
      ...(bold ? { bold: true } : {}),
    });

  const legendKeys = Object.keys(INTENTS) as IntentKey[];
  const width = legendKeys.length * (LAYOUT.legendWidth + LAYOUT.legendGap);
  label(
    "heading",
    0,
    -1500,
    width,
    100,
    "Onboarding screens, grouped by what each asks of the user",
    72,
    "#151515",
    true,
  );
  label(
    "how-to-read",
    0,
    -1390,
    width,
    140,
    "Each app is one row of its screens in walk order. A band groups consecutive screens with the same intent, set by the screen's main stage: intro and stat are Welcome; quiz and info-ask are Easy questions at friction 0 or 1 and Heavier asks above that, along with permissions and account walls; take-away is The problem; give-back is The answer; ownership and activity are Commitment; reward is Praise; plan-build and plan-reveal are The plan; paywall and exit-offer are The sale. Screens past an app's last sales screen are After the sale. Stage tags are the walker's judgments, with evidence in each app's screens.ndjson.",
    26,
    "#3A3A3A",
  );
  legendKeys.forEach((key, i) => {
    const intent = INTENTS[key];
    put({
      id: `legend-${key}`,
      type: "sticky",
      z: nextZ(),
      x: i * (LAYOUT.legendWidth + LAYOUT.legendGap),
      y: -1200,
      w: LAYOUT.legendWidth,
      h: 260,
      text: `${intent.title}\n${intent.aim}`,
      fill: intent.color,
      fontSize: 28,
      align: "left",
    });
  });

  let top = 0;
  for (const app of apps) {
    const tallest = Math.max(...app.shots.map(shotHeight));
    const bandHeight =
      LAYOUT.bandLabel + tallest + LAYOUT.caption + LAYOUT.bandPadding * 2;
    label(
      `${app.slug}-title`,
      0,
      top + LAYOUT.bandLabel,
      LAYOUT.rowLeft - 60,
      80,
      app.slug,
      52,
      "#151515",
      true,
    );
    label(
      `${app.slug}-size`,
      0,
      top + LAYOUT.bandLabel + 90,
      LAYOUT.rowLeft - 60,
      50,
      `${app.shots.length} screens`,
      28,
      "#555555",
    );

    let left = LAYOUT.rowLeft;
    bands(app).forEach((band, b) => {
      const intent = INTENTS[band.key];
      const w =
        band.shots.length * (LAYOUT.shotWidth + LAYOUT.shotGap) -
        LAYOUT.shotGap +
        LAYOUT.bandPadding * 2;
      put({
        id: `${app.slug}-band${b + 1}`,
        type: "shape",
        z: nextZ(),
        shape: "roundRect",
        x: left,
        y: top,
        w,
        h: bandHeight,
        fill: intent.color,
        stroke: "transparent",
        strokeWidth: 0,
        text: "",
        fontSize: 20,
        color: "#151515",
        align: "center",
      });
      label(
        `${app.slug}-band${b + 1}-title`,
        left + LAYOUT.bandPadding,
        top + 10,
        w - LAYOUT.bandPadding * 2,
        LAYOUT.bandLabel - 16,
        intent.title,
        22,
        "#151515",
        true,
      );
      band.shots.forEach((shot, s) => {
        const x =
          left + LAYOUT.bandPadding + s * (LAYOUT.shotWidth + LAYOUT.shotGap);
        const n = shot.capture.n;
        put({
          id: `${app.slug}-${n}`,
          type: "image",
          z: nextZ(),
          x,
          y: top + LAYOUT.bandLabel,
          w: LAYOUT.shotWidth,
          h: shotHeight(shot),
          src: dataUri(shot),
        });
        label(
          `${app.slug}-${n}-caption`,
          x,
          top + LAYOUT.bandLabel + tallest + 8,
          LAYOUT.shotWidth,
          LAYOUT.caption - 8,
          `${n} ${clip(shot.capture.headline, 52)}`,
          14,
          "#333333",
        );
      });
      left += w + LAYOUT.bandGap;
    });
    top += bandHeight + LAYOUT.rowGap;
  }
  return items;
}

const teardown = loadTeardown(outArg());
assertSameSet(
  "Stage intents",
  teardown.vocabulary.stages,
  Object.keys(INTENT_OF_STAGE),
);
stopOnProblems(teardown, true);
const items = buildBoard(teardown.apps);
const now = Date.now();
const json = JSON.stringify({
  kind: "whiteboard-board",
  version: 1,
  id: "onboarding-screens-by-intent",
  name: "Onboarding screens by intent",
  createdAt: now,
  updatedAt: now,
  items,
  camera: { x: 40, y: 120, zoom: 0.05 },
});
const path = join(teardown.out, "screens-by-intent.whiteboard.json");
writeFileSync(path, json);
console.log(
  `${path}: ${Object.keys(items).length} items, ${(json.length / 1e6).toFixed(1)} MB`,
);
