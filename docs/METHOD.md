# Capture method

How an app's onboarding is captured on a connected iPhone, from first launch to the paywall and whatever follows closing it, and how each capture is recorded and tagged. The walker follows this file. The analysis reads what the walker records ([ANALYST.md](ANALYST.md)), and the workflow that runs both is [WORKFLOW.md](WORKFLOW.md).

The scripts read the tables in this file (the persona fields, the forbidden answer topics, the record fields, the input kinds, the friction levels, the stages, the eight patterns, and the other tactics), so these tables are the vocabulary's one home. Keep each table's first column a backticked name, and keep the section headings as they are. A tag outside these tables fails validation.

## Safety rules

These rules bind every step that touches the phone: the install step, the walk, and anything else. When a rule and a goal of the walk conflict, the rule wins and the walk stops.

- Never buy, subscribe, start a trial, or claim an offer.
- Never tap a purchase, subscribe, trial, claim, or paywall Continue button. On a paywall, only read what it shows, scroll, and close it. Never tap a plan or a trial toggle, because a tap on a plan can raise Apple's payment sheet.
- If Apple's payment sheet ever appears, cancel it at once and never confirm it, capture nothing more, and stop and report it.
- Never type an email address, a phone number, a password, a payment detail, or an address. Type only the persona's allowed values (see "Persona").
- Never tap Sign in with Apple, Sign in with Google, or an email or phone sign-up.
- Never open an external link from the app under test (a link, a web page, or another app it offers to open), share, invite, rate with stars, or change a phone setting. Opening an app's App Store page belongs only to the main agent's install step ([WORKFLOW.md](WORKFLOW.md), step 3a).
- Answer every system permission prompt with its most private option (see "Actions").
- Drive only the app being walked, and leave every other app on the phone alone. Never install, delete, or close another app.
- Never use iphone-control's developer tools (installing or removing apps, logs, crash reports, and Web Inspector), even when they are turned on.
- At an account wall with no skip, later, guest, or close option, stop: leave the phone on that screen and report it. Signing in is the user's own act, done by hand.

## Persona

The same persona answers every app, so differences between flows come from the apps, not the answers. It lives in a JSON file: `<out>/persona.json` when that file exists, otherwise `persona.json` at the root of this repository (the default, an invented person). The file holds only these fields, and the validator rejects any other field.

| Field       | Holds                                                                                           |
| ----------- | ----------------------------------------------------------------------------------------------- |
| `firstName` | A first name, typed when an app asks for a name                                                 |
| `birthYear` | A birth year; give this or `age`, never both                                                    |
| `age`       | An age in years; give this or `birthYear`, never both                                           |
| `answers`   | Plain answers to profile questions, as an object from a topic (`"goal"`) to an answer (`"..."`) |

There is no field for an email address, a phone number, a password, a payment detail, or an address, and none may be added. The validator also rejects:

- an `answers` topic any of whose words (the topic in lower case, split on every character that is not a letter or a digit) is in the table below;
- a `firstName` or answer value that holds seven or more digits once spaces, hyphens, dots, and parentheses are removed;
- a `firstName` or answer value that holds an `@`, or that holds both " at " and " dot " (in any letter case).

### Forbidden answer topics

| Word        | Names               |
| ----------- | ------------------- |
| `password`  | a credential        |
| `passcode`  | a credential        |
| `passwd`    | a credential        |
| `pin`       | a credential        |
| `login`     | a credential        |
| `username`  | a credential        |
| `email`     | a contact detail    |
| `mail`      | a contact detail    |
| `phone`     | a contact detail    |
| `mobile`    | a contact detail    |
| `cell`      | a contact detail    |
| `tel`       | a contact detail    |
| `telephone` | a contact detail    |
| `address`   | a contact detail    |
| `street`    | a contact detail    |
| `zip`       | a contact detail    |
| `postcode`  | a contact detail    |
| `postal`    | a contact detail    |
| `card`      | a payment detail    |
| `credit`    | a payment detail    |
| `debit`     | a payment detail    |
| `cvv`       | a payment detail    |
| `cvc`       | a payment detail    |
| `iban`      | a payment detail    |
| `account`   | a payment detail    |
| `routing`   | a payment detail    |
| `bank`      | a payment detail    |
| `ssn`       | an identity number  |

### How the persona answers


- A name field gets `firstName`. An age field gets `age`, or the current year minus `birthYear`.
- A birth date picker keeps its default day and month and is set only to the persona's year.
- A question that one of the `answers` covers gets that answer, or the option closest to it.
- A question the persona does not cover gets the most moderate or neutral option ("Prefer not to say" when offered), never an extreme one, and the capture's `note` says "persona mismatch". A number picker the persona does not cover (a personal figure such as an income, a measurement, or a count) keeps its default value, with the same note.
- A multi-select gets two or three options that fit the persona.
- Nothing else is ever typed.

## Driving the phone at the lowest cost

Every turn re-reads the walker's whole history, so each extra call and each extra image is paid for again on every later turn.

- One call per screen: act with `then: "screenshot"` (for example `iphone_tap_element` with `then: "screenshot"`) and read the next screen's text from that image. Call `iphone_list_elements` only when text in the image is too small to read word for word, or a tap target has no visible text.
- Batch steps whose outcome is known (several option taps, then Continue) in one `iphone_batch` with a single `then: "screenshot"`. Capture the selected state only when the selection itself shows something new.
- A loader or analysis sequence gets two captures, its first and its last state. Time it with `iphone_wait_for` (`state: "disappeared"` on its text), which costs no image, and record the seconds from `date +%s` run before and after. One wait lasts at most 30 seconds, so repeat it until the text is gone.
- A screen that scrolls (a plan page, a paywall, a long result) gets a screenshot of its first view, then one `iphone_scroll_collect` call that records every text row verbatim without images, then a screenshot of its bottom view. Add a screenshot in between only where a visual carries something the text does not (a chart, a highlighted plan). Swiping page by page overshoots and misses rows.
- Never take a screenshot to check something the last image already shows.
- Record in chunks of about eight captures: one shell command copies the chunk's images and appends its lines (see "Recording").

## Capture rules

- Every distinct screen, and every state that adds something (a reveal, a count-up result, a system prompt), is one capture, numbered in order from 1. Numbers never change once written.
- A zoomed region screenshot (`iphone_screenshot` with a region, or `then_region`) is a reading aid, not a capture.
- Text in a record is verbatim from the screen: the headline, the body (trimmed to the lines that carry meaning), every option label, and the button text.

### Saving a screenshot

`iphone_screenshot` takes no output path, and iphone-control's documentation describes no way to write a screenshot to a file. The capture is saved from what the agent client does with an image result instead:

- In Claude Code, the tool result names the image file it saved on a line in one of these forms:
  - `[Image: source: <path>]`
  - `[Image: source: <path>, original WxH, displayed at WxH. ...]`
  - `[Image source: <path>]`
- Copy the file at `<path>` to `<out>/<app-slug>/screens/NNN.<ext>`: three digits, zero-padded, from `001`, keeping the source file's extension in lower case (`png`, `jpg`, `jpeg`, or `webp`).
- This depends on Claude Code's behavior, not on iphone-control. A non-interactive run (`claude -p`) saves no image file, so a teardown runs in an interactive session. If a result carries no such line, or the client saves no file the agent can read, the screens cannot be recorded: stop and report it.
- The validator fails any record whose image is missing, unreadable, or of a type its extension does not name.

## Actions

- Each system prompt gets its most private answer, and is its own capture with stage `permission`: notifications Don't Allow, tracking Ask App Not to Track, Apple's rating sheet Not Now, and Don't Allow for every other access prompt (for example Contacts, Location, Camera, Microphone, Photos, or Apple's Health). A paste prompt the app raises on its own gets Don't Allow Paste. A paste prompt that appears while `iphone_type_text` types is iphone-control's own: its docs say that under native control "`iphone_type_text` puts the text on the phone's pasteboard and pastes it; the daemon taps *Allow Paste*, reads the field back and restores the pasteboard at once", so leave that prompt to the daemon and never answer it yourself. An in-app screen that asks first gets its primary button, so that the system prompt that follows is captured too; the system prompt still gets its most private answer.
- An account wall (Sign in with Apple, Google, email, or phone) is always captured with stage `account-wall`, because where it sits is a finding. A wall that offers a skip, later, guest, or close option is passed that way, and the capture's `note` says so. A wall with none ends the walk (see "Safety rules").
- The paywall: capture its first view, and scroll it to capture all of it. Read what it shows (each plan, price, trial term, and the default selection) from the screen and the scrolled text; never tap a plan or a trial toggle. Then close it. If no close button shows in the first view, run `date +%s`, then wait in steps of 5 seconds (an `iphone_batch` holding one `{"tool": "wait", "seconds": 5}` step, with `then: "elements"` and `then_filter: "Button"`, which costs no image) until a close button is listed, run `date +%s` again, and record the difference in `seconds`. After 30 seconds with none, take one screenshot to confirm, and record the paywall as hard in its `note`; a hard paywall ends the walk.
- After closing a paywall, capture everything that follows (an exit offer, a discount, a second paywall), closing each, until the app lands on a screen that sells nothing. Capture that screen with stage `post-paywall` and stop.

## Recording

Each app's folder is `<out>/<app-slug>/`, where the slug is the app's name in lower case, with each run of characters other than letters and digits turned into one hyphen and no hyphen at either end. When that leaves nothing (a name with no letters or digits), the slug is `app-<n>`, where `<n>` is the app's position in the user's list. It holds `screens/`, `screens.ndjson`, and `walkthrough.md`.

`screens.ndjson` holds one JSON object per capture, each on a single line, appended in capture order. This invented line shows the shape:

```text
{"n": 7, "file": "screens/007.png", "headline": "How often do you plan your week?", "body": "", "options": ["Every week", "Sometimes", "Rarely"], "cta": "Continue", "input": "single-select", "friction": 1, "stages": ["quiz"], "patterns": [{"pattern": "in-group", "evidence": "\"Most planners like you pick Sometimes\" under the question"}], "tactics": [], "seconds": null, "note": ""}
```

`screens.ndjson` is also the walker's working notes: after a compaction or a restart, reread it, take one screenshot, and resume from the next number.

### Record fields

Every record holds every field below and no other.

| Field      | Holds                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| `n`        | The capture number, from 1, with no gaps                                                               |
| `file`     | The image path inside the app folder, `screens/NNN.<ext>`, where `NNN` is `n` padded to three digits   |
| `headline` | The screen's headline, verbatim, or `""`                                                               |
| `body`     | The screen's body text that carries meaning, verbatim, or `""`                                         |
| `options`  | Every option label, verbatim, as a list (empty when there are none)                                    |
| `cta`      | The main button's text, verbatim, or `""`                                                              |
| `input`    | One of the input kinds below                                                                           |
| `friction` | One of the friction levels below                                                                       |
| `stages`   | One or more stages, the main one first, with no repeats                                                |
| `patterns` | Zero or more of the eight patterns, each `{"pattern": ..., "evidence": ...}`                           |
| `tactics`  | Zero or more of the other tactics, each `{"tactic": ..., "evidence": ...}`                             |
| `seconds`  | The measured length of a loader, or the delay before a paywall's close button showed; otherwise `null` |
| `note`     | Anything the fields cannot hold (a skipped wall, a hard paywall, "persona mismatch"), or `""`          |

Tag a pattern or a tactic only when the screen shows it. Its evidence quotes the screen text or names the visual it rests on.

### Input kinds

| Input           | The screen asks for                 |
| --------------- | ----------------------------------- |
| `none`          | nothing but a tap to go on          |
| `single-select` | one option                          |
| `multi-select`  | several options                     |
| `slider`        | a slider value                      |
| `picker`        | a wheel or date picker value        |
| `text`          | typed text                          |
| `hold`          | a press and hold                    |
| `draw`          | a drawing or a signature            |
| `permission`    | an answer to a permission prompt    |
| `account`       | a sign-in or sign-up                |
| `other`         | something else, explained in `note` |

### Friction

| Level | The screen costs the user                   |
| ----- | ------------------------------------------- |
| `0`   | nothing: view only                          |
| `1`   | one tap                                     |
| `2`   | several taps, a slider, a picker, or a hold |
| `3`   | typing                                      |
| `4`   | a system permission                         |
| `5`   | an account or a payment                     |

### Stages

| Stage          | A capture whose main job is                                                                  |
| -------------- | -------------------------------------------------------------------------------------------- |
| `intro`        | presenting the app, its promise, or what it does                                             |
| `stat`         | showing a statistic or proof figure (user counts, ratings, study results, success rates)     |
| `quiz`         | asking about the user's situation, habits, or goals                                          |
| `info-ask`     | asking for identity details: a name, an age or birth date, or similar profile facts          |
| `take-away`    | showing what the user lacks, loses, or risks                                                 |
| `give-back`    | restoring value after a take-away: what the app will get back for them                       |
| `ownership`    | having the user make, choose, name, sign, or commit to something that becomes theirs         |
| `reward`       | congratulating or celebrating the user (confetti, a badge, a milestone)                      |
| `activity`     | an interactive exercise beyond answering (a short in-app exercise, a hold, a drawing, a pledge) |
| `plan-build`   | a loader or analysis shown as work being done for the user                                   |
| `plan-reveal`  | showing the personalized plan or result                                                      |
| `permission`   | an in-app or system permission ask                                                           |
| `account-wall` | a sign-in or sign-up screen                                                                  |
| `paywall`      | a screen that sells the subscription                                                         |
| `exit-offer`   | a sales screen shown after closing a paywall                                                 |
| `post-paywall` | the first screen after the last sales screen                                                 |
| `other`        | anything else, explained in `note`                                                           |

## The eight patterns

The cognitive patterns this tool looks for. Each is tagged in a record's `patterns` field.

| Pattern           | The screen shows                                                                                            |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| `framing`         | a fact presented to steer a choice (a price per day, "save 60%", a success rate rather than a failure rate) |
| `in-group`        | membership in a group or an identity ("people like you", a community, a shared identity)                    |
| `negativity-bias` | a negative outcome or a fear used to motivate                                                               |
| `labor-illusion`  | visible work being done for the user (analyzing, a checklist ticking, a plan being built)                   |
| `von-restorff`    | one element made visually distinct so it is noticed or picked (a highlighted plan, a badge)                 |
| `sunk-cost`       | a reminder of effort or time already invested, used to keep the user going                                  |
| `ikea`            | the user building or customizing something they then see as theirs                                          |
| `pratfall`        | the app admitting a flaw or a limit to seem trustworthy                                                     |

## Other tactics

Tactics that are not among the eight, kept apart from them in a record's `tactics` field.

| Tactic             | The screen shows                                                                               |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| `endowed-progress` | progress shown as already partly done                                                          |
| `social-proof`     | other people's behavior or approval (ratings, reviews, user counts, testimonials)              |
| `commitment`       | a small pledge or yes that binds later behavior                                                |
| `authority`        | experts, science, or studies                                                                   |
| `personalization`  | the user's own answers or name echoed back                                                     |
| `scarcity-urgency` | a timer, or a limited or one-time offer                                                        |
| `anchoring`        | a higher reference number or price shown before the real one                                   |
| `reciprocity`      | something given free before an ask                                                             |
| `loss-aversion`    | the threat of losing something already framed as the user's (their plan, a streak, a discount) |

## walkthrough.md

Each app's `walkthrough.md` holds what the records cannot, and cites capture numbers instead of repeating their text:

- A first line with the capture count, the minutes from launch to the first paywall, the capture numbers of the account walls, the permission asks, and the paywall, and how the walk ended (closed the last sales screen, hard paywall, account wall, or stopped for safety).
- The paywall teardown: each plan and price verbatim, the default plan, the trial terms, any anchor or struck-through price, any timeline, proof, or guarantee, the close delay, and each exit offer verbatim.
- Where the interactive activities fell (ownership, activity, and costly inputs), by capture number.
- Each persona mismatch, by capture number.
- Anything left uncaptured, and why.
