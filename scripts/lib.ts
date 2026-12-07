// Shared loading and validation for every script. The vocabulary (persona fields, record fields,
// input kinds, friction levels, stages, the eight patterns, and the other tactics) is read from the
// tables in docs/METHOD.md, its one home; a tag outside those tables is an error.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export const ROOT = join(import.meta.dir, "..");
const METHOD_PATH = join(ROOT, "docs", "METHOD.md");

export interface Vocabulary {
  personaFields: string[];
  forbiddenTopics: string[];
  recordFields: string[];
  inputs: string[];
  friction: number[];
  stages: string[];
  patterns: string[];
  tactics: string[];
}

export interface PatternTag {
  pattern: string;
  evidence: string;
}

export interface TacticTag {
  tactic: string;
  evidence: string;
}

export interface Capture {
  n: number;
  file: string;
  headline: string;
  body: string;
  options: string[];
  cta: string;
  input: string;
  friction: number;
  stages: string[];
  patterns: PatternTag[];
  tactics: TacticTag[];
  seconds: number | null;
  note: string;
}

export type ImageType = "png" | "jpeg" | "webp";

export interface ImageInfo {
  type: ImageType;
  width: number;
  height: number;
}

export interface Shot {
  capture: Capture;
  image: ImageInfo;
  path: string;
}

export interface App {
  slug: string;
  shots: Shot[];
}

export interface Teardown {
  out: string;
  vocabulary: Vocabulary;
  apps: App[];
  problems: string[];
  warnings: string[];
}

/** The backticked names in the first column of the table under `## <heading>` in METHOD.md. */
function tableNames(method: string, heading: string): string[] {
  const lines = method.split("\n");
  const start = lines.findIndex(
    (line) =>
      line.trim() === `## ${heading}` || line.trim() === `### ${heading}`,
  );
  if (start < 0) throw new Error(`docs/METHOD.md: no "${heading}" heading`);
  const names: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("#")) break;
    const match = /^\|\s*`([^`]+)`\s*\|/.exec(line);
    if (match?.[1] !== undefined) names.push(match[1]);
  }
  if (names.length === 0)
    throw new Error(
      `docs/METHOD.md: the "${heading}" table has no backticked names`,
    );
  return names;
}

export function loadVocabulary(): Vocabulary {
  const method = readFileSync(METHOD_PATH, "utf8");
  return {
    personaFields: tableNames(method, "Persona"),
    forbiddenTopics: tableNames(method, "Forbidden answer topics"),
    recordFields: tableNames(method, "Record fields"),
    inputs: tableNames(method, "Input kinds"),
    friction: tableNames(method, "Friction").map(Number),
    stages: tableNames(method, "Stages"),
    patterns: tableNames(method, "The eight patterns"),
    tactics: tableNames(method, "Other tactics"),
  };
}

/** Fails loudly when a table in METHOD.md and a list in a script disagree. */
export function assertSameSet(
  what: string,
  fromMethod: readonly string[],
  inCode: readonly string[],
): void {
  const missing = fromMethod.filter((name) => !inCode.includes(name));
  const extra = inCode.filter((name) => !fromMethod.includes(name));
  if (missing.length > 0 || extra.length > 0) {
    throw new Error(
      `${what}: docs/METHOD.md and the script disagree (missing in the script: ${JSON.stringify(missing)}; not in METHOD.md: ${JSON.stringify(extra)})`,
    );
  }
}

// Each record field's check. A field in METHOD.md's "Record fields" table without a check here
// (or the reverse) fails loudly in loadTeardown.
const FIELD_CHECKS = [
  "n",
  "file",
  "headline",
  "body",
  "options",
  "cta",
  "input",
  "friction",
  "stages",
  "patterns",
  "tactics",
  "seconds",
  "note",
] as const;

// ---------------------------------------------------------------------------------------------
// Image headers

function readU16BE(b: Uint8Array, at: number): number {
  return ((b[at] ?? 0) << 8) | (b[at + 1] ?? 0);
}

function readU32BE(b: Uint8Array, at: number): number {
  return (
    (((b[at] ?? 0) << 24) >>> 0) +
    (((b[at + 1] ?? 0) << 16) | ((b[at + 2] ?? 0) << 8) | (b[at + 3] ?? 0))
  );
}

function readU16LE(b: Uint8Array, at: number): number {
  return (b[at] ?? 0) | ((b[at + 1] ?? 0) << 8);
}

function readU24LE(b: Uint8Array, at: number): number {
  return (b[at] ?? 0) | ((b[at + 1] ?? 0) << 8) | ((b[at + 2] ?? 0) << 16);
}

function ascii(b: Uint8Array, at: number, length: number): string {
  return String.fromCharCode(...b.subarray(at, at + length));
}

// JPEG start-of-frame markers: C0 to CF, except C4 (Huffman tables), C8 (reserved), and CC
// (arithmetic coding conditioning).
const JPEG_SOF = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

/** The type and pixel size from an image's header, or undefined when it is not a PNG, JPEG, or WebP. */
export function imageInfo(b: Uint8Array): ImageInfo | undefined {
  // PNG: 8-byte signature, then the IHDR chunk with width and height as big-endian u32.
  if (
    b.length >= 24 &&
    b[0] === 0x89 &&
    ascii(b, 1, 3) === "PNG" &&
    ascii(b, 12, 4) === "IHDR"
  ) {
    return { type: "png", width: readU32BE(b, 16), height: readU32BE(b, 20) };
  }
  // JPEG: walk the marker segments to the first start-of-frame, which holds height then width.
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let at = 2;
    while (at + 9 < b.length) {
      if (b[at] !== 0xff) return undefined;
      const marker = b[at + 1] ?? 0;
      if (marker === 0xff) {
        at += 1;
        continue;
      }
      if (
        marker === 0xd8 ||
        marker === 0x01 ||
        (marker >= 0xd0 && marker <= 0xd7)
      ) {
        at += 2;
        continue;
      }
      const length = readU16BE(b, at + 2);
      if (JPEG_SOF.has(marker)) {
        return {
          type: "jpeg",
          height: readU16BE(b, at + 5),
          width: readU16BE(b, at + 7),
        };
      }
      if (length < 2) return undefined;
      at += 2 + length;
    }
    return undefined;
  }
  // WebP: a RIFF container whose first chunk is VP8 (lossy), VP8L (lossless), or VP8X (extended).
  if (
    b.length >= 30 &&
    ascii(b, 0, 4) === "RIFF" &&
    ascii(b, 8, 4) === "WEBP"
  ) {
    const chunk = ascii(b, 12, 4);
    if (chunk === "VP8 ") {
      return {
        type: "webp",
        width: readU16LE(b, 26) & 0x3fff,
        height: readU16LE(b, 28) & 0x3fff,
      };
    }
    if (chunk === "VP8L" && b[20] === 0x2f) {
      const bits =
        ((b[21] ?? 0) |
          ((b[22] ?? 0) << 8) |
          ((b[23] ?? 0) << 16) |
          ((b[24] ?? 0) << 24)) >>>
        0;
      return {
        type: "webp",
        width: (bits & 0x3fff) + 1,
        height: ((bits >>> 14) & 0x3fff) + 1,
      };
    }
    if (chunk === "VP8X") {
      return {
        type: "webp",
        width: readU24LE(b, 24) + 1,
        height: readU24LE(b, 27) + 1,
      };
    }
  }
  return undefined;
}

const EXTENSION_TYPE: Record<string, ImageType> = {
  png: "png",
  jpg: "jpeg",
  jpeg: "jpeg",
  webp: "webp",
};

export function mimeOf(type: ImageType): string {
  return `image/${type}`;
}

// ---------------------------------------------------------------------------------------------
// Validation

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isStringList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");

export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function pad(n: number): string {
  return String(n).padStart(3, "0");
}

function exactKeys(
  raw: Obj,
  keys: readonly string[],
  where: string,
  problems: string[],
): void {
  const extra = Object.keys(raw).filter((k) => !keys.includes(k));
  const missing = keys.filter((k) => !Object.hasOwn(raw, k));
  if (extra.length > 0)
    problems.push(`${where}: unknown field ${JSON.stringify(extra)}`);
  if (missing.length > 0)
    problems.push(`${where}: missing field ${JSON.stringify(missing)}`);
}

function parseTags<K extends "pattern" | "tactic">(
  raw: unknown,
  key: K,
  allowed: readonly string[],
  where: string,
  problems: string[],
): { name: string; evidence: string }[] {
  const field = `${key}s`;
  if (!Array.isArray(raw)) {
    problems.push(`${where}: ${field} is not a list`);
    return [];
  }
  const tags: { name: string; evidence: string }[] = [];
  raw.forEach((tag, i) => {
    const at = `${where} ${field}[${i}]`;
    if (!isObj(tag)) {
      problems.push(`${at}: not an object`);
      return;
    }
    exactKeys(tag, [key, "evidence"], at, problems);
    const name = tag[key];
    const evidence = tag.evidence;
    if (typeof name !== "string" || !allowed.includes(name)) {
      const hint =
        key === "pattern"
          ? "not one of the eight patterns"
          : "not one of the other tactics";
      problems.push(
        `${at}: unknown ${key} ${JSON.stringify(name)} (${hint} in docs/METHOD.md)`,
      );
      return;
    }
    if (typeof evidence !== "string" || evidence.trim() === "") {
      problems.push(`${at}: ${key} ${name} has no evidence`);
      return;
    }
    if (tags.some((t) => t.name === name))
      problems.push(`${at}: ${key} ${name} is tagged twice`);
    tags.push({ name, evidence });
  });
  return tags;
}

function parseCapture(
  raw: unknown,
  v: Vocabulary,
  where: string,
  problems: string[],
): Capture | undefined {
  if (!isObj(raw)) {
    problems.push(`${where}: not a JSON object`);
    return undefined;
  }
  const before = problems.length;
  exactKeys(raw, v.recordFields, where, problems);
  const {
    n,
    file,
    headline,
    body,
    options,
    cta,
    input,
    friction,
    stages,
    seconds,
    note,
  } = raw;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1)
    problems.push(`${where}: n is not a whole number from 1`);
  if (typeof file !== "string") problems.push(`${where}: file is not a string`);
  for (const [name, value] of Object.entries({ headline, body, cta, note })) {
    if (typeof value !== "string")
      problems.push(`${where}: ${name} is not a string`);
  }
  if (!isStringList(options))
    problems.push(`${where}: options is not a list of strings`);
  if (typeof input !== "string" || !v.inputs.includes(input)) {
    problems.push(`${where}: unknown input ${JSON.stringify(input)}`);
  }
  if (typeof friction !== "number" || !v.friction.includes(friction)) {
    problems.push(`${where}: unknown friction ${JSON.stringify(friction)}`);
  }
  if (!isStringList(stages) || stages.length === 0) {
    problems.push(`${where}: stages is not a non-empty list of strings`);
  } else {
    const unknown = stages.filter((s) => !v.stages.includes(s));
    if (unknown.length > 0)
      problems.push(`${where}: unknown stage ${JSON.stringify(unknown)}`);
    if (new Set(stages).size !== stages.length)
      problems.push(`${where}: a stage is repeated`);
  }
  const patterns = parseTags(
    raw.patterns,
    "pattern",
    v.patterns,
    where,
    problems,
  );
  const tactics = parseTags(raw.tactics, "tactic", v.tactics, where, problems);
  if (seconds !== null && (typeof seconds !== "number" || seconds < 0)) {
    problems.push(`${where}: seconds is neither null nor a number from 0`);
  }
  if (problems.length > before) return undefined;
  return {
    n: n as number,
    file: file as string,
    headline: headline as string,
    body: body as string,
    options: options as string[],
    cta: cta as string,
    input: input as string,
    friction: friction as number,
    stages: stages as string[],
    patterns: patterns.map((t) => ({ pattern: t.name, evidence: t.evidence })),
    tactics: tactics.map((t) => ({ tactic: t.name, evidence: t.evidence })),
    seconds: seconds as number | null,
    note: note as string,
  };
}

/** The persona file that applies to an output folder: its own, or the repository default. */
export function personaPath(out: string): string {
  const own = join(out, "persona.json");
  return existsSync(own) ? own : join(ROOT, "persona.json");
}

export function validatePersona(
  path: string,
  v: Vocabulary,
  problems: string[],
): void {
  const where = path;
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    problems.push(`${where}: not readable JSON`);
    return;
  }
  if (!isObj(raw)) {
    problems.push(`${where}: not a JSON object`);
    return;
  }
  const extra = Object.keys(raw).filter((k) => !v.personaFields.includes(k));
  if (extra.length > 0)
    problems.push(
      `${where}: unknown field ${JSON.stringify(extra)} (see docs/METHOD.md, "Persona")`,
    );
  if (typeof raw.firstName !== "string" || raw.firstName.trim() === "")
    problems.push(`${where}: firstName is missing`);
  const hasYear = Object.hasOwn(raw, "birthYear");
  const hasAge = Object.hasOwn(raw, "age");
  if (hasYear === hasAge)
    problems.push(`${where}: give birthYear or age, exactly one`);
  if (
    hasYear &&
    (typeof raw.birthYear !== "number" || !Number.isInteger(raw.birthYear))
  ) {
    problems.push(`${where}: birthYear is not a whole number`);
  }
  if (
    hasAge &&
    (typeof raw.age !== "number" || !Number.isInteger(raw.age) || raw.age < 1)
  ) {
    problems.push(`${where}: age is not a whole number from 1`);
  }
  const answers = raw.answers;
  if (
    answers !== undefined &&
    (!isObj(answers) ||
      !Object.values(answers).every((a) => typeof a === "string"))
  ) {
    problems.push(`${where}: answers is not an object of text answers`);
  }
  const topics = isObj(answers) ? Object.keys(answers) : [];
  for (const topic of topics) {
    const named = topicWords(topic).filter((word) =>
      v.forbiddenTopics.includes(word),
    );
    if (named.length > 0) {
      problems.push(
        `${where}: answer topic ${JSON.stringify(topic)} names a credential or contact detail (${named.join(", ")}), which a persona may not hold`,
      );
    }
  }
  const values: [string, unknown][] = [
    ["firstName", raw.firstName],
    ...(isObj(answers) ? Object.entries(answers) : []),
  ];
  for (const [name, value] of values) {
    if (typeof value === "string" && looksPrivate(value)) {
      problems.push(
        `${where}: ${JSON.stringify(name)} looks like an email address, a phone number, or a card or account number, which a persona may not hold`,
      );
    }
  }
}

/** The lower-case words of an answer topic, split on every character that is not a letter or a digit. */
function topicWords(topic: string): string[] {
  return topic
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== "");
}

/**
 * The value rule in docs/METHOD.md, "Persona": seven or more digits once spaces, hyphens, dots, and
 * parentheses are removed; an `@`; or both " at " and " dot ".
 */
function looksPrivate(value: string): boolean {
  const lower = ` ${value.toLowerCase()} `;
  return (
    /\d{7,}/.test(value.replace(/[\s\-.()]/g, "")) ||
    value.includes("@") ||
    (lower.includes(" at ") && lower.includes(" dot "))
  );
}

function loadApp(
  out: string,
  slug: string,
  v: Vocabulary,
  problems: string[],
  warnings: string[],
): App {
  const dir = join(out, slug);
  if (!SLUG.test(slug))
    problems.push(
      `${slug}: the folder name is not a slug (lower case, digits, single hyphens)`,
    );
  const lines = readFileSync(join(dir, "screens.ndjson"), "utf8").split("\n");
  const shots: Shot[] = [];
  const cited = new Set<string>();
  let expected = 1;
  lines.forEach((line, i) => {
    if (line.trim() === "") return;
    const where = `${slug}/screens.ndjson line ${i + 1}`;
    let raw: unknown;
    try {
      raw = JSON.parse(line);
    } catch {
      problems.push(`${where}: not valid JSON`);
      expected += 1;
      return;
    }
    const capture = parseCapture(raw, v, where, problems);
    if (capture === undefined) {
      expected += 1;
      return;
    }
    if (capture.n !== expected)
      problems.push(`${where}: n is ${capture.n}, expected ${expected}`);
    expected = capture.n + 1;
    const match = /^screens\/(\d{3,})\.([a-z]+)$/.exec(capture.file);
    const type =
      match?.[2] === undefined ? undefined : EXTENSION_TYPE[match[2]];
    if (match === null || match[1] !== pad(capture.n) || type === undefined) {
      problems.push(
        `${where}: file ${JSON.stringify(capture.file)} is not screens/${pad(capture.n)}.png, .jpg, .jpeg, or .webp`,
      );
      return;
    }
    cited.add(capture.file);
    const path = join(dir, capture.file);
    if (!existsSync(path)) {
      problems.push(`${where}: missing image ${capture.file}`);
      return;
    }
    const image = imageInfo(new Uint8Array(readFileSync(path)));
    if (image === undefined || image.width === 0 || image.height === 0) {
      problems.push(
        `${where}: ${capture.file} is not a readable PNG, JPEG, or WebP image`,
      );
      return;
    }
    if (image.type !== type) {
      problems.push(
        `${where}: ${capture.file} holds a ${image.type} image, not what its extension names`,
      );
      return;
    }
    shots.push({ capture, image, path });
  });
  if (shots.length === 0 && !problems.some((p) => p.startsWith(`${slug}/`))) {
    problems.push(`${slug}/screens.ndjson: no records`);
  }
  const screens = join(dir, "screens");
  if (existsSync(screens)) {
    for (const name of readdirSync(screens)) {
      if (name.startsWith(".")) continue;
      if (!cited.has(`screens/${name}`))
        problems.push(`${slug}/screens/${name}: no record cites this file`);
    }
  }
  for (const doc of ["walkthrough.md", "analysis.md"]) {
    if (!existsSync(join(dir, doc)))
      warnings.push(`${slug}/${doc}: not written yet`);
  }
  return { slug, shots };
}

/** Loads and validates an output folder. Scripts write nothing when `problems` is non-empty. */
export function loadTeardown(out: string): Teardown {
  const vocabulary = loadVocabulary();
  assertSameSet('"Record fields"', vocabulary.recordFields, FIELD_CHECKS);
  const problems: string[] = [];
  const warnings: string[] = [];
  if (!existsSync(out) || !statSync(out).isDirectory()) {
    return {
      out,
      vocabulary,
      apps: [],
      problems: [`${out}: no such folder`],
      warnings,
    };
  }
  validatePersona(personaPath(out), vocabulary, problems);
  const apps = readdirSync(out, { withFileTypes: true })
    .filter(
      (d) => d.isDirectory() && existsSync(join(out, d.name, "screens.ndjson")),
    )
    .map((d) => d.name)
    .sort()
    .map((slug) => loadApp(out, slug, vocabulary, problems, warnings));
  return { out, vocabulary, apps, problems, warnings };
}

/** The output folder named on the command line, or the default `./teardown`. */
export function outArg(): string {
  return process.argv[2] ?? "teardown";
}

/** Prints the problems and exits 1 when there are any, so the caller writes nothing. */
export function stopOnProblems(t: Teardown, needApps: boolean): void {
  const problems = [...t.problems];
  if (needApps && problems.length === 0 && t.apps.length === 0) {
    problems.push(`${t.out}: no app folder holds a screens.ndjson`);
  }
  if (problems.length > 0) {
    console.error(
      `${problems.length} problem(s); nothing written:\n${problems.join("\n")}`,
    );
    process.exit(1);
  }
}

export function esc(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function dataUri(shot: Shot): string {
  return `data:${mimeOf(shot.image.type)};base64,${readFileSync(shot.path).toString("base64")}`;
}
