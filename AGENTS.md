# AGENTS.md

Instructions for coding agents working in this repository. Claude Code is the supported client: its `/onboarding-teardown:teardown` skill and its agents follow the same files. Another agent can follow the workflow below, with the limits stated here, and only when it was started inside a clone of this repository.

## Project overview

onboarding-teardown records and analyzes app onboarding flows on a connected iPhone: it installs each named app, walks its onboarding from first launch to the paywall saving every screen, and analyzes each flow for eight cognitive patterns. It drives the phone through iphone-control's MCP tools.

## Running a teardown

When the user asks for a teardown, follow [docs/WORKFLOW.md](docs/WORKFLOW.md) step by step. `<root>` in that file is this repository's folder, the clone you were started in, and `<out>` defaults to `teardown/` inside it, which git ignores.

- **The phone tools** come from iphone-control's MCP server, registered under the name `iphone`. Step 1 of the workflow checks that they are available and that `iphone_status` reports a ready phone. If not, stop and point the user to the "Set up iphone-control" section of [README.md](README.md#set-up-iphone-control); they install and set it up themselves, then restart you and ask again. Never install or set up iphone-control yourself.
- **The walker and the analyst** are roles. If you cannot start subagents, play each role yourself when the workflow reaches it, following [docs/METHOD.md](docs/METHOD.md) for the walk and [docs/ANALYST.md](docs/ANALYST.md) for the analysis.
- **The safety rules** in [docs/METHOD.md](docs/METHOD.md#safety-rules) bind every action on the phone: never buy, subscribe, start a trial, or sign in; never type an email address, a phone number, a password, a payment detail, or an address; never use iphone-control's developer tools.
- **Saving screens** depends on your client saving each MCP image result to a file you can read, and telling you its path ([docs/METHOD.md](docs/METHOD.md#saving-a-screenshot)). The workflow was written for Claude Code's interactive sessions, and this is unverified for any other client. Before the first walk, take one `iphone_screenshot` and check that you can find the saved file; if you cannot, stop and tell the user that screens cannot be recorded with this client.
- **Questions for the user** (confirming the inputs, confirming an install on the phone, choosing at an account wall) are asked in your chat, and the step waits for the answer.

## Build and test commands

```bash
bun install
bun run check
```

`bun run check` type-checks `scripts/` and runs `scripts/selftest.ts` against the invented fixture in `test/fixture`.

## Code style

- TypeScript run by Bun, with no runtime dependencies; the only dev dependencies are `typescript` and `@types/bun`.
- The vocabulary (record fields, input kinds, friction levels, stages, the eight patterns, the other tactics, the persona fields, and the forbidden answer topics) has one home: the tables in `docs/METHOD.md`, which `scripts/lib.ts` reads. A script list that disagrees with a table fails loudly.
- Every script validates the output folder first and writes nothing when validation fails.
- American English, gender-neutral wording ("the user", "they"), and no em dash glyph.
