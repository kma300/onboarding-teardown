---
name: teardown
description: Installs the named apps on the connected iPhone, walks each onboarding from first launch to the paywall recording every screen, and analyzes the flows for eight cognitive patterns (framing, in-group, negativity bias, labor illusion, Von Restorff, sunk cost, IKEA, and pratfall). Needs iphone-control registered as the MCP server named iphone.
argument-hint: <App Store link> [more App Store links...] [--out <folder>]
disable-model-invocation: true
allowed-tools: Bash(bun "${CLAUDE_PLUGIN_ROOT}/scripts/validate.ts" *) Bash(bun "${CLAUDE_PLUGIN_ROOT}/scripts/counts.ts" *) Bash(bun "${CLAUDE_PLUGIN_ROOT}/scripts/board.ts" *) Bash(bun "${CLAUDE_PLUGIN_ROOT}/scripts/whiteboard.ts" *)
disallowed-tools: mcp__iphone__iphone_install_app mcp__iphone__iphone_uninstall_app mcp__iphone__iphone_web_eval mcp__iphone__iphone_web_targets mcp__iphone__iphone_app_logs mcp__iphone__iphone_crash_reports
---

Run an onboarding teardown for: $ARGUMENTS

Read `${CLAUDE_PLUGIN_ROOT}/docs/WORKFLOW.md` in full and follow it step by step, with these Claude Code specifics:

- `<root>` is `${CLAUDE_PLUGIN_ROOT}`. Run each script as `bun "${CLAUDE_PLUGIN_ROOT}/scripts/<name>.ts" <out>`.
- `<out>` is the folder after `--out` in the arguments, or `./teardown/` in the current directory.
- The phone tools come from iphone-control's MCP server registered as `iphone`, so each is `mcp__iphone__<tool>`. Use only these 18: `mcp__iphone__iphone_batch`, `mcp__iphone__iphone_launch_app`, `mcp__iphone__iphone_list_apps`, `mcp__iphone__iphone_list_devices`, `mcp__iphone__iphone_list_elements`, `mcp__iphone__iphone_long_press`, `mcp__iphone__iphone_open_url`, `mcp__iphone__iphone_press_button`, `mcp__iphone__iphone_screenshot`, `mcp__iphone__iphone_scroll_collect`, `mcp__iphone__iphone_select_device`, `mcp__iphone__iphone_status`, `mcp__iphone__iphone_swipe`, `mcp__iphone__iphone_tap`, `mcp__iphone__iphone_tap_element`, `mcp__iphone__iphone_terminate_app`, `mcp__iphone__iphone_type_text`, and `mcp__iphone__iphone_wait_for`. Never use iphone-control's developer tools (`mcp__iphone__iphone_install_app`, `mcp__iphone__iphone_uninstall_app`, `mcp__iphone__iphone_web_eval`, `mcp__iphone__iphone_web_targets`, `mcp__iphone__iphone_app_logs`, `mcp__iphone__iphone_crash_reports`), even when they are listed, because this skill's `disallowed-tools` restriction clears once the user sends a message after the turn that invoked the skill ends.
- If no `mcp__iphone__` tool is available, or `mcp__iphone__iphone_status` does not report a ready phone, stop before anything else. Tell the user what failed, point them to the "Set up iphone-control" section of the plugin's README (https://github.com/kma300/onboarding-teardown#set-up-iphone-control), and ask them to run `/onboarding-teardown:teardown` again after restarting Claude Code.
- For an app named without an App Store link, ask the user for its link; never search for it on the phone.
- Ask the user every question the workflow names (an app's App Store link, confirming the inputs, confirming an install on the phone, choosing at an account wall) with the AskUserQuestion tool, and wait for the answer.
- The walker is the subagent `onboarding-teardown:walker`, and the analyst is `onboarding-teardown:analyst`. Brief each with what WORKFLOW.md lists for its step, with absolute paths. Start one walker at a time and wait for its report before anything else touches the phone.
- These prohibitions bind you during the install step and every other phone action:
  - never buy, subscribe, start a trial, or claim an offer;
  - never tap a purchase, subscribe, trial, claim, or paywall Continue button;
  - cancel Apple's payment sheet at once if it appears, and never confirm it;
  - never type an email address, a phone number, a password, a payment detail, or an address;
  - never tap Sign in with Apple, Sign in with Google, or an email or phone sign-up;
  - answer every system permission prompt with its most private option.

  The full rules are in `${CLAUDE_PLUGIN_ROOT}/docs/METHOD.md`, "Safety rules".
