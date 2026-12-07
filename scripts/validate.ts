// Validates an output folder against docs/METHOD.md: the persona file, and every app folder's
// screens.ndjson records and screen images. Exits 1, listing each problem, when anything is wrong.
// Writes nothing.
// Usage: bun scripts/validate.ts [out folder, default ./teardown]

import { loadTeardown, outArg, personaPath, stopOnProblems } from "./lib.ts";

const teardown = loadTeardown(outArg());
stopOnProblems(teardown, false);
const captures = teardown.apps.reduce((sum, app) => sum + app.shots.length, 0);
console.log(
  `valid: ${teardown.apps.length} apps, ${captures} captures, persona ${personaPath(teardown.out)}`,
);
for (const warning of teardown.warnings) console.log(`note: ${warning}`);
