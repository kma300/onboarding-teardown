// Self-test for the scripts, run by `bun run check`. Copies the invented records in test/fixture to
// a temporary folder, generates placeholder images for them there (no image is kept in the repo),
// runs every script on the copy, and checks the outputs. Then breaks a fresh copy in one way per
// case and checks that validation fails and that no script writes anything.

import {
  cpSync,
  existsSync,
  renameSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { deflateSync } from "node:zlib";
import { ROOT, imageInfo } from "./lib.ts";

const FIXTURE = join(ROOT, "test", "fixture");
const SCRIPTS = join(ROOT, "scripts");
const work = mkdtempSync(join(tmpdir(), "onboarding-teardown-selftest-"));
const failures: string[] = [];
let passed = 0;

function expect(ok: boolean, what: string): void {
  if (ok) passed += 1;
  else failures.push(what);
}

// ---------------------------------------------------------------------------------------------
// Placeholder images

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = (CRC_TABLE[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function u32(n: number): Uint8Array {
  return new Uint8Array([
    (n >>> 24) & 0xff,
    (n >>> 16) & 0xff,
    (n >>> 8) & 0xff,
    n & 0xff,
  ]);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const body = concat([new TextEncoder().encode(type), data]);
  return concat([u32(data.length), body, u32(crc32(body))]);
}

/** A solid-color RGB PNG that any browser renders. */
function png(
  width: number,
  height: number,
  rgb: [number, number, number],
): Uint8Array {
  const row = new Uint8Array(1 + width * 3);
  for (let x = 0; x < width; x++) row.set(rgb, 1 + x * 3);
  const raw = concat(Array.from({ length: height }, () => row));
  const ihdr = concat([
    u32(width),
    u32(height),
    new Uint8Array([8, 2, 0, 0, 0]),
  ]);
  return concat([
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", new Uint8Array(deflateSync(raw))),
    chunk("IEND", new Uint8Array()),
  ]);
}

/** A JPEG header (start of image, an APP0 segment, a start-of-frame segment), enough for the size reader. */
function jpegHeader(width: number, height: number): Uint8Array {
  const app0 = [
    0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00,
    0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
  ];
  const sof0 = [
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    0x03,
    1,
    0x22,
    0,
    2,
    0x11,
    1,
    3,
    0x11,
    1,
  ];
  return new Uint8Array([0xff, 0xd8, ...app0, ...sof0, 0xff, 0xd9]);
}

/** A WebP extended-format header (RIFF, WEBP, VP8X), enough for the size reader. */
function webpHeader(width: number, height: number): Uint8Array {
  const le24 = (n: number): number[] => [
    n & 0xff,
    (n >> 8) & 0xff,
    (n >> 16) & 0xff,
  ];
  const enc = (s: string): number[] => [...new TextEncoder().encode(s)];
  return new Uint8Array([
    ...enc("RIFF"),
    22,
    0,
    0,
    0,
    ...enc("WEBP"),
    ...enc("VP8X"),
    10,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    ...le24(width - 1),
    ...le24(height - 1),
  ]);
}

const SIZES: Record<string, [number, number]> = {
  "sample-planner": [39, 84],
  "sample-budget": [60, 80],
};

function fillImages(out: string): void {
  for (const app of readdirSync(out)) {
    const ndjson = join(out, app, "screens.ndjson");
    if (!existsSync(ndjson)) continue;
    const [w, h] = SIZES[app] ?? [40, 80];
    for (const line of readFileSync(ndjson, "utf8").split("\n")) {
      if (line.trim() === "") continue;
      const { n, file } = JSON.parse(line) as { n: number; file: string };
      const path = join(out, app, file);
      const bytes = file.endsWith(".jpg")
        ? jpegHeader(w, h)
        : file.endsWith(".webp")
          ? webpHeader(w, h)
          : png(w, h, [(n * 37) % 256, 120, 200]);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, bytes);
    }
  }
}

function freshCopy(name: string): string {
  const out = join(work, name);
  cpSync(FIXTURE, out, { recursive: true });
  fillImages(out);
  return out;
}

function run(
  script: string,
  out: string,
): { code: number; stdout: string; stderr: string } {
  const result = Bun.spawnSync([process.execPath, join(SCRIPTS, script), out]);
  return {
    code: result.exitCode,
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
  };
}

// ---------------------------------------------------------------------------------------------
// Whiteboard's importer rules (src/persist/io.ts): what it keeps, restated as checks.

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
const COLOR =
  /^(#[0-9a-fA-F]{3,8}|transparent|rgba?\(\s*[\d.]+%?(\s*,\s*[\d.]+%?){2,3}\s*\))$/;

function importerKeeps(item: unknown): boolean {
  if (
    !isObj(item) ||
    typeof item.id !== "string" ||
    item.id === "" ||
    !isNum(item.z)
  )
    return false;
  if (
    !isNum(item.x) ||
    !isNum(item.y) ||
    !isNum(item.w) ||
    !isNum(item.h) ||
    item.w <= 0 ||
    item.h <= 0
  )
    return false;
  for (const key of ["fill", "stroke", "color"]) {
    if (
      item[key] !== undefined &&
      !(typeof item[key] === "string" && COLOR.test(item[key]))
    )
      return false;
  }
  switch (item.type) {
    case "sticky":
    case "text":
    case "shape":
      return typeof item.text === "string";
    case "image":
      return typeof item.src === "string" && item.src.startsWith("data:image/");
    default:
      return false;
  }
}

// ---------------------------------------------------------------------------------------------
// The good fixture

const good = freshCopy("good");

const validated = run("validate.ts", good);
expect(
  validated.code === 0,
  `validate on the fixture exits 0 (got ${validated.code}: ${validated.stderr})`,
);
expect(
  validated.stdout.includes("valid: 2 apps, 22 captures"),
  `validate counts 2 apps and 22 captures (got ${validated.stdout})`,
);
expect(
  validated.stdout.includes("sample-planner/analysis.md: not written yet"),
  "validate notes a missing analysis.md",
);

const board = run("board.ts", good);
const html = existsSync(join(good, "board.html"))
  ? readFileSync(join(good, "board.html"), "utf8")
  : "";
expect(
  board.code === 0 && html !== "",
  `board writes board.html (got ${board.code}: ${board.stderr})`,
);
expect(
  html.includes('id="sample-planner-15"') &&
    html.includes('id="sample-budget-7"'),
  "board has an entry for every screen",
);
expect(
  html.includes(
    'src="sample-planner/screens/010.jpg" width="180" height="388"',
  ),
  "board sizes each image from its header",
);
expect(
  html.includes(
    '<mark class="pattern" title="&quot;We are a small team&quot;">pratfall</mark>',
  ),
  "board shows a pattern with its evidence",
);

const wb = run("whiteboard.ts", good);
const wbPath = join(good, "screens-by-intent.whiteboard.json");
expect(
  wb.code === 0 && existsSync(wbPath),
  `whiteboard writes its board file (got ${wb.code}: ${wb.stderr})`,
);
if (existsSync(wbPath)) {
  const doc = JSON.parse(readFileSync(wbPath, "utf8")) as Obj;
  expect(
    doc.kind === "whiteboard-board" && doc.version === 1 && isObj(doc.items),
    "whiteboard file has the board kind, version 1, and items",
  );
  const camera = doc.camera;
  expect(
    isObj(camera) &&
      isNum(camera.x) &&
      isNum(camera.y) &&
      isNum(camera.zoom) &&
      camera.zoom > 0,
    "whiteboard camera is renderable",
  );
  const items = isObj(doc.items) ? Object.entries(doc.items) : [];
  expect(
    items.every(([key, item]) => isObj(item) && item.id === key),
    "every item is stored under its own id",
  );
  const dropped = items
    .filter(([, item]) => !importerKeeps(item))
    .map(([key]) => key);
  expect(
    dropped.length === 0,
    `the importer keeps every item (would drop ${JSON.stringify(dropped)})`,
  );
  expect(
    items.filter(([, item]) => isObj(item) && item.type === "image").length ===
      22,
    "one image per capture",
  );
  const labels = (slug: string): string[] =>
    items
      .filter(([key]) => new RegExp(`^${slug}-band\\d+-title$`).test(key))
      .sort(
        ([a], [b]) =>
          Number(/band(\d+)/.exec(a)?.[1]) - Number(/band(\d+)/.exec(b)?.[1]),
      )
      .map(([, item]) =>
        isObj(item) && typeof item.text === "string" ? item.text : "",
      );
  const planner = [
    "Welcome",
    "Easy questions",
    "Heavier asks",
    "The problem",
    "The answer",
    "Heavier asks",
    "Commitment",
    "Praise",
    "The plan",
    "The sale",
    "After the sale",
  ];
  const budget = [
    "Welcome",
    "Easy questions",
    "Heavier asks",
    "Commitment",
    "Unclassified",
    "The sale",
    "After the sale",
  ];
  expect(
    JSON.stringify(labels("sample-planner")) === JSON.stringify(planner),
    `planner bands follow the stage rule (got ${JSON.stringify(labels("sample-planner"))})`,
  );
  expect(
    JSON.stringify(labels("sample-budget")) === JSON.stringify(budget),
    `budget bands follow the stage rule (got ${JSON.stringify(labels("sample-budget"))})`,
  );
}

const counts = run("counts.ts", good);
expect(
  counts.code === 0,
  `counts exits 0 (got ${counts.code}: ${counts.stderr})`,
);
expect(
  counts.stdout.includes("first paywall at 13, 12 captures before it"),
  "counts finds the planner's first paywall",
);
expect(
  counts.stdout.includes("| in-group | 2 | 1 | 1 | 0 | 0 |"),
  `counts puts in-group in the first third of the planner and the middle third of the budget app (got ${counts.stdout
    .split("\n")
    .filter((l) => l.startsWith("| in-group"))
    .join(" / ")})`,
);
expect(
  counts.stdout.includes("- Costly acts: 9") &&
    counts.stdout.includes("- Last info ask before the paywall: 5"),
  "counts places the costly act and the last info ask",
);
expect(
  counts.stdout.includes("intro 1, stat 2, quiz 3-4, info-ask 5"),
  "counts collapses the stage order into runs",
);

// ---------------------------------------------------------------------------------------------
// Broken copies: each must fail validation, and no script may write anything.

function editLine(
  out: string,
  app: string,
  n: number,
  change: (record: Obj) => void,
): void {
  const path = join(out, app, "screens.ndjson");
  const lines = readFileSync(path, "utf8").split("\n");
  const i = lines.findIndex(
    (line) => line.trim() !== "" && (JSON.parse(line) as { n: number }).n === n,
  );
  const record = JSON.parse(lines[i] ?? "{}") as Obj;
  change(record);
  lines[i] = JSON.stringify(record);
  writeFileSync(path, lines.join("\n"));
}

const broken: {
  name: string;
  expect: string;
  breakIt: (out: string) => void;
}[] = [
  {
    name: "unknown pattern",
    expect: "unknown pattern",
    breakIt: (out) =>
      editLine(
        out,
        "sample-planner",
        6,
        (r) => (r.patterns = [{ pattern: "scarcity", evidence: "a timer" }]),
      ),
  },
  {
    name: "a tactic tagged as a pattern",
    expect: "not one of the eight patterns",
    breakIt: (out) =>
      editLine(
        out,
        "sample-planner",
        2,
        (r) => (r.patterns = [{ pattern: "social-proof", evidence: "4.8" }]),
      ),
  },
  {
    name: "unknown tactic",
    expect: "unknown tactic",
    breakIt: (out) =>
      editLine(
        out,
        "sample-budget",
        5,
        (r) => (r.tactics = [{ tactic: "fomo", evidence: "x" }]),
      ),
  },
  {
    name: "unknown stage",
    expect: "unknown stage",
    breakIt: (out) =>
      editLine(out, "sample-budget", 2, (r) => (r.stages = ["questionnaire"])),
  },
  {
    name: "a pattern without evidence",
    expect: "has no evidence",
    breakIt: (out) =>
      editLine(
        out,
        "sample-planner",
        11,
        (r) => (r.patterns = [{ pattern: "labor-illusion", evidence: "" }]),
      ),
  },
  {
    name: "unknown record field",
    expect: "unknown field",
    breakIt: (out) =>
      editLine(out, "sample-planner", 3, (r) => (r.effects = [])),
  },
  {
    name: "missing image",
    expect: "missing image",
    breakIt: (out) => rmSync(join(out, "sample-planner", "screens", "007.png")),
  },
  {
    name: "image of another type than its extension",
    expect: "not what its extension names",
    breakIt: (out) =>
      writeFileSync(
        join(out, "sample-budget", "screens", "004.png"),
        jpegHeader(60, 80),
      ),
  },
  {
    name: "gap in the numbering",
    expect: "expected 4",
    breakIt: (out) =>
      editLine(
        out,
        "sample-budget",
        4,
        (r) => ((r.n = 5), (r.file = "screens/005.png")),
      ),
  },
  {
    name: "an image no record cites",
    expect: "no record cites this file",
    breakIt: (out) =>
      writeFileSync(
        join(out, "sample-budget", "screens", "099.png"),
        png(4, 4, [0, 0, 0]),
      ),
  },
  {
    name: "a persona field outside the method",
    expect: "unknown field",
    breakIt: (out) =>
      writeFileSync(
        join(out, "persona.json"),
        JSON.stringify({ firstName: "Pat", age: 30, email: "x" }),
      ),
  },
  ...personaCases(),
];

/**
 * A review's persona that once passed validation, one answer per case under its own topic, then
 * each value again under a neutral topic so the value rules are tested apart from the topic rule.
 */
function personaCases(): {
  name: string;
  expect: string;
  breakIt: (out: string) => void;
}[] {
  const reviewed: Record<string, string> = {
    password: "hunter2",
    "street address": "12 Oak Street",
    card: "4242 4242 4242 4242",
    phone: "(415) 555-0132",
    email: "pat at example dot com",
  };
  const persona = (answers: Record<string, string>) => (out: string) =>
    writeFileSync(
      join(out, "persona.json"),
      JSON.stringify({ firstName: "Pat", age: 30, answers }),
    );
  const topic = "names a credential or contact detail";
  const value =
    "looks like an email address, a phone number, or a card or account number";
  return [
    {
      name: "the reviewed persona as a whole",
      expect: topic,
      breakIt: persona(reviewed),
    },
    ...Object.entries(reviewed).map(([key, answer]) => ({
      name: `a persona answer under the topic ${key}`,
      expect: topic,
      breakIt: persona({ [key]: answer }),
    })),
    ...[
      "4242 4242 4242 4242",
      "(415) 555-0132",
      "pat at example dot com",
      "pat@example.com",
    ].map((answer) => ({
      name: `a persona answer ${answer} under a neutral topic`,
      expect: value,
      breakIt: persona({ note: answer }),
    })),
  ];
}

for (const c of broken) {
  const out = freshCopy(c.name.replace(/[^a-z0-9]+/gi, "-"));
  c.breakIt(out);
  const v = run("validate.ts", out);
  expect(
    v.code === 1 && v.stderr.includes(c.expect),
    `${c.name}: validate fails with "${c.expect}" (got ${v.code}: ${v.stderr.trim()})`,
  );
  const b = run("board.ts", out);
  expect(
    b.code === 1 && !existsSync(join(out, "board.html")),
    `${c.name}: board fails and writes nothing`,
  );
  const w = run("whiteboard.ts", out);
  expect(
    w.code === 1 && !existsSync(join(out, "screens-by-intent.whiteboard.json")),
    `${c.name}: whiteboard fails and writes nothing`,
  );
}

// ---------------------------------------------------------------------------------------------
// The slug fallback: an app whose name gives an empty slug is stored as app-<n>.

const fallback = freshCopy("slug-fallback");
renameSync(join(fallback, "sample-budget"), join(fallback, "app-2"));
const fallbackRun = run("validate.ts", fallback);
expect(
  fallbackRun.code === 0 && fallbackRun.stdout.includes("valid: 2 apps"),
  `an app folder named app-2 validates (got ${fallbackRun.code}: ${fallbackRun.stderr.trim()})`,
);

// ---------------------------------------------------------------------------------------------
// Header reader

const sizes: [string, Uint8Array, string][] = [
  ["png", png(7, 13, [1, 2, 3]), "png 7x13"],
  ["jpeg", jpegHeader(1179, 2556), "jpeg 1179x2556"],
  ["webp", webpHeader(640, 1386), "webp 640x1386"],
];
for (const [, bytes, want] of sizes) {
  const info = imageInfo(bytes);
  expect(
    info !== undefined && `${info.type} ${info.width}x${info.height}` === want,
    `the header reader reads ${want}`,
  );
}
expect(
  imageInfo(new TextEncoder().encode("not an image at all, just text")) ===
    undefined,
  "the header reader rejects text",
);

rmSync(work, { recursive: true, force: true });
if (failures.length > 0) {
  console.error(
    `self-test: ${failures.length} failed, ${passed} passed\n${failures.join("\n")}`,
  );
  process.exit(1);
}
console.log(`self-test: ${passed} checks passed`);
