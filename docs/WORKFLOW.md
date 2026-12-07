# Teardown workflow

The steps of a teardown, for any coding agent: install each named app on the connected iPhone, walk its onboarding from first launch to the paywall recording every screen, analyze each flow for the eight patterns, then write the synthesis and the boards. In Claude Code the plugin's `/onboarding-teardown:teardown` skill runs this file; any other agent reads it from [AGENTS.md](../AGENTS.md).

Terms used below:

- `<root>`: the folder that holds this repository (its `docs/`, `scripts/`, and `persona.json`). In Claude Code it is the plugin's root.
- `<out>`: the output folder, `./teardown/` in the current directory unless the user names another.
- Phone tools are named as iphone-control names them (`iphone_status`). An agent that registered iphone-control's MCP server under the name `iphone` sees them with its own prefix; in Claude Code that is `mcp__iphone__iphone_status`.
- The **main agent** is the one the user talks to. The **walker** and the **analyst** are roles; in Claude Code they are the plugin's subagents `onboarding-teardown:walker` and `onboarding-teardown:analyst`, and an agent without subagents plays each role itself, following the same file.

## Rules for every step

- These prohibitions bind every step that touches the phone, the install step included:
  - never buy, subscribe, start a trial, or claim an offer;
  - never tap a purchase, subscribe, trial, claim, or paywall Continue button;
  - cancel Apple's payment sheet at once if it appears, and never confirm it;
  - never type an email address, a phone number, a password, a payment detail, or an address;
  - never tap Sign in with Apple, Sign in with Google, or an email or phone sign-up;
  - answer every system permission prompt with its most private option.

  The full rules are in [METHOD.md](METHOD.md), "Safety rules".
- Use only these 18 phone tools: `iphone_batch`, `iphone_launch_app`, `iphone_list_apps`, `iphone_list_devices`, `iphone_list_elements`, `iphone_long_press`, `iphone_open_url`, `iphone_press_button`, `iphone_screenshot`, `iphone_scroll_collect`, `iphone_select_device`, `iphone_status`, `iphone_swipe`, `iphone_tap`, `iphone_tap_element`, `iphone_terminate_app`, `iphone_type_text`, and `iphone_wait_for`. Never use iphone-control's developer tools (`iphone_install_app`, `iphone_uninstall_app`, `iphone_web_eval`, `iphone_web_targets`, `iphone_app_logs`, `iphone_crash_reports`), even when they are listed.
- One phone runs one walk at a time: walk the apps one after another, never in parallel.
- Anything only the user can do (confirming an install, signing in, choosing at an account wall) is asked of the user, and the step waits for the answer.

## 1. Check the phone connection

Before anything touches the phone:

1. Check that the phone tools are available to you (for example, that `iphone_status` is a tool you can call).
2. Call `iphone_status`. It reports whether the phone is ready, locked or not, the foreground app, and the screen size.
3. If several devices are connected (`iphone_list_devices`), ask the user which to use and select it with `iphone_select_device`.
4. Check that `bun --version` runs in the shell.

If the tools are missing, the phone is not ready, or bun is missing, stop. Tell the user what failed, point them to the "Set up iphone-control" section of [README.md](../README.md#set-up-iphone-control) (or its "Requirements" for bun), and ask them to run the teardown again after restarting their agent. Never try to install or set up iphone-control yourself.

## 2. Gather the inputs

1. **Apps**: the user gives each app's App Store link (`https://apps.apple.com/...`). For an app named without a link, ask the user for its App Store link; never search for it on the phone. Give each app a slug, as [METHOD.md](METHOD.md), "Recording", defines it.
2. **Output folder**: create `<out>` if it does not exist.
3. **Persona**: `<out>/persona.json` if the user put one there, otherwise `<root>/persona.json`. Run `bun <root>/scripts/validate.ts <out>`; it checks the persona file and any records already in `<out>`. Stop on any problem it lists.
4. **Confirm**: show the user the apps, the output folder, and the persona's values, and say that the phone will be driven app by app and that nothing is bought or signed into. Ask them to keep the phone unlocked and on, and to leave it alone during each walk. Go on only on their yes.

## 3. For each app, in turn

### 3a. Install (main agent)

The install runs in the main agent, not the walker, because the user has to confirm it on the phone.

Opening the App Store page here is the only time a teardown opens a link on the phone.

1. Open the app's App Store page with `iphone_open_url` and its App Store link, with `then: "screenshot"`. If the page did not open in the App Store, stop and ask the user to open the app's App Store page on the phone, then continue.
2. Read the page's main button:
   - **Open**: the app is installed. Go to step 5.
   - **Get**, or the download icon of an app the account owned before: go to step 3.
   - **Anything else** (a price, Subscribe, Pre-order, or another label): skip the app and never tap the button. Report it as skipped, with the label it showed, and go to the next app.
3. Tap Get (or the download icon). Ask the user to confirm the install on the phone with Face ID or the side button, and wait for their answer. If an App Store password or sign-in sheet appears, stop and ask the user to finish it themselves on the phone; never type a credential.
4. Wait for the install: `iphone_wait_for` on the text `Open`, repeated until it appears (each wait lasts at most 30 seconds).
5. Call `iphone_list_apps` and note the app's bundle id.
6. Return to the Home Screen with `iphone_press_button` (`home`).

### 3b. Walk (walker)

Give the walker:

- the app's name, slug, and bundle id;
- the absolute paths of `<out>`, `<root>/docs/METHOD.md`, and the persona file;
- whether it starts fresh or resumes (see 3c).

The walker follows [METHOD.md](METHOD.md): it launches the app with `iphone_launch_app`, walks from first launch to the paywall and what follows it, saves every screen to `<out>/<slug>/screens/`, records each in `screens.ndjson`, writes `walkthrough.md`, and runs `bun <root>/scripts/validate.ts <out>` until it passes. Its report names one outcome:

- **done**: it closed the last sales screen and captured the post-paywall screen;
- **hard paywall**: the paywall had no way to close;
- **account wall**: blocked at an account wall with no skip, at capture N;
- **safety stop**: a safety rule stopped the walk (for example, Apple's payment sheet appeared and was canceled);
- **not first launch**: the app opened past its onboarding, because it was used on this phone before;
- **cannot save screens**: the screenshot results named no image file to copy.

Wait for the walker's report before anything else touches the phone.

### 3c. After the walk (main agent)

- **Account wall**: ask the user to choose:
  - sign in by hand on the phone, then resume: start the walker again in resume mode, which rereads `screens.ndjson` and continues from the next capture number; or
  - record the flow as ending at the wall: add a line to the app's `walkthrough.md` saying the flow ends at the account wall at capture N, without signing in.
- **Not first launch**: tell the user that only a fresh install shows the onboarding, and that they can delete and reinstall the app themselves and run the teardown again for it. Never delete an app.
- **Cannot save screens**: stop the whole teardown and report it; see METHOD.md, "Saving a screenshot".
- Run `bun <root>/scripts/validate.ts <out>`. If it lists problems in this app's records, send them to the walker to fix (in resume mode); capture numbers never change.

### 3d. Analyze the app (analyst)

Give the analyst the app's slug and the absolute paths of `<out>` and `<root>/docs/ANALYST.md`. It writes `<out>/<slug>/analysis.md` as that file describes. This needs no phone, so it can run while the next app is walked.

## 4. Synthesis (analyst)

Once every app is walked and analyzed, give the analyst the absolute paths of `<out>` and `<root>/docs/ANALYST.md`, and ask for `<out>/SYNTHESIS.md`. It runs `bun <root>/scripts/counts.ts <out>` and builds each section on those counts.

## 5. Boards (main agent)

Run, in order:

1. `bun <root>/scripts/validate.ts <out>`
2. `bun <root>/scripts/board.ts <out>`, which writes `<out>/board.html`
3. `bun <root>/scripts/whiteboard.ts <out>`, which writes `<out>/screens-by-intent.whiteboard.json`

Each script validates first and writes nothing when validation fails; fix what it lists, then run it again.

## 6. Report to the user

List each app with its outcome, its capture count, and its folder (the layout is in [README.md](../README.md#output)); the paths of `SYNTHESIS.md`, `board.html`, and the Whiteboard file; every app skipped and why; and anything left open. Remind the user that the captured screens are third-party content to keep private.
