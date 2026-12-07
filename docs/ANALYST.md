# The analyst's guide

How the records from the walks become each app's `analysis.md` and the cross-app `SYNTHESIS.md`. The analyst follows this file. The records, the vocabulary, and the eight patterns are defined in [METHOD.md](METHOD.md); the workflow that runs the analyst is [WORKFLOW.md](WORKFLOW.md).

## Rules

- Work only from the output folder: each app's `screens.ndjson`, `walkthrough.md`, and screen images, and the output of `bun <root>/scripts/counts.ts <out>`. Never touch the phone.
- Tie every claim to a screen record, cited as `<app-slug> <n>` (for example `sample-planner 13`), or to a line of the counts output.
- Quote evidence verbatim from the record's text or its tag evidence, in quotation marks. Say what a visual shows only when the image or the record's evidence shows it.
- Report plain counts ("3 of 5 apps", "4 captures"), not rates or adjectives.
- Keep the eight patterns and the other tactics apart: the patterns get their own sections, and the other tactics are reported after them, never mixed in.
- Read the tags as the walker's judgments. When a record's text does not support its tag, say so and cite it; never retag a record.
- Use neutral, gender-neutral wording: "the user", "they".

## Definitions

`scripts/counts.ts` computes these, so the synthesis and the counts agree.

- **The flow**: the captures before an app's first capture tagged `paywall`. When the walk reached no paywall, the flow is every capture.
- **Thirds**: capture `k` of a flow of `N` captures is in third `ceil(3k / N)`: the first, middle, or last third. Captures from the first paywall on are in a fourth part, "paywall and after".
- **Costly act**: a capture tagged `ownership` or `activity` with friction 2 or more (a hold, a pledge, a signature, or a commitment).
- **Last info ask**: the last capture tagged `info-ask` before the first paywall.
- **Permission asks** and **account walls**: captures tagged `permission` and `account-wall`.
- **Sales screens**: captures tagged `paywall` or `exit-offer`.

## analysis.md

One per app, at `<out>/<app-slug>/analysis.md`:

1. A first line: the capture count, and how the walk ended (from `walkthrough.md`).
2. One section per pattern, in the order of METHOD.md's "The eight patterns" table, each with:
   - **Where**: the screen numbers, and which part of the flow each falls in; or "Not seen".
   - **Evidence**: for each screen, the quote or visual the tag rests on.
   - **How it works on the user**: two or three sentences on what the screen leads the user to feel, believe, or do, and why the pattern has that effect.
3. **Other tactics**: each tactic seen, with its screen numbers and one line of evidence.
4. **Paywall framing**: how the paywall presents the offer (the default plan, the price units, anchors, trial terms, close delay, exit offers), from the sales screens and the walkthrough's paywall teardown.

## SYNTHESIS.md

One file at `<out>/SYNTHESIS.md`, across every app with records. Run `bun <root>/scripts/counts.ts <out>` first and build each section on its tables. Each section answers its question in its first line, then gives the counts and the screen records behind them.

1. **Apps**: a table of each app with its capture count, its first paywall, and how its walk ended.
2. **Where each pattern sits**: for each of the eight patterns, in each app's flow, by thirds and the paywall part: the counts, with the screen numbers.
3. **The common stage order**: the stages in order of their median first position, with how many apps show each, and where single apps depart from that order.
4. **Friction toward the paywall**: whether friction rises from the first third to the last, per app and across apps, from the friction counts by part.
5. **The costly act**: where each app's costly acts sit relative to its last info ask and its first paywall (before or after, and how many captures apart), and how many apps have none.
6. **Permission asks and account walls**: where they sit in each flow, how each was answered or passed, and how many apps have each.
7. **How each paywall is framed**: per app, the framing of the offer, then what the apps share, by count.
8. **Limits**: walks that ended early (an account wall, a hard paywall, a safety stop), persona mismatches, anything left uncaptured, and that every tag is one walker's judgment.
