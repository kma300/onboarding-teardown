# onboarding-teardown

A Claude Code plugin that records and analyzes app onboarding flows on a real iPhone. Name the apps, and it installs each one from the App Store, walks its onboarding from first launch to the paywall while saving every screen, and analyzes each flow for eight cognitive patterns. Use it on your own app or on any other app whose onboarding you want to learn from.

It drives the phone through [iphone-control](https://github.com/Derrors/iphone-control), an open-source MCP server. Claude Code is the supported client. The workflow itself is plain Markdown that another coding agent can follow, with limits (see [Other agents](#other-agents)).

## What it does

For each app you name, `/onboarding-teardown:teardown`:

1. **Installs it.** It opens the app's App Store page. Open means the app is installed already. Get means it taps Get, and you confirm the install on the phone with Face ID or the side button. Any other button (a price, Subscribe, Pre-order) means the app is skipped and reported, never bought.
2. **Walks the onboarding.** A walker agent goes from first launch to the paywall and past it, answering as an invented persona. It saves every screen and records its text, its stage, its friction, and each pattern it shows with the evidence for it. It closes the paywall and records any exit offer that follows.
3. **Analyzes it.** An analyst agent writes, per app, where each of the eight patterns appears, the evidence, and how it works on the user. Then it writes a synthesis across apps, with plain counts tied to screen records.
4. **Builds two boards.** An HTML board of every screen, and a screens-by-intent board for [Whiteboard](https://github.com/kma300/whiteboard).

## Requirements

- **An iPhone or iPad on iOS 17 or later.** In iphone-control's words: "iOS 27 and later: native control (default)... Nothing is installed on the phone: no Apple ID, no signing", and "iOS 17–26: WebDriverAgent. Signed with a free Apple ID, installed on the phone and re-signed automatically before the 7-day profile expires. Works over USB and Wi-Fi".
- **A Mac or a Linux machine, and a data cable.** On Linux, iphone-control's README says it "requires the system `usbmuxd` (`sudo apt install usbmuxd`; the `.deb` installs it automatically)". iphone-control's Quick Start: "You need an iPhone or iPad (iOS 27+ recommended, iOS 17+ supported) connected by a **data** cable, and a Mac (macOS 11+, Apple Silicon or Intel) or a Linux machine. On iOS 26 and earlier you also need a free Apple ID (use a dedicated one) to sign WebDriverAgent." Wi-Fi is optional after that: "enable Wi-Fi once over USB (`iphone-control wifi on`), then unplug and stay connected to the same MCP session within seconds".
- **iphone-control**, set up and registered as the MCP server named `iphone` (next section).
- **[Bun](https://bun.sh)**, which runs the plugin's scripts. They have no runtime dependencies.
- **Claude Code v2.1.296 or later**, in an interactive session. The plugin's agents set `autoCompactWindow`, which the subagents doc says "Requires Claude Code v2.1.296 or later". A non-interactive run (`claude -p`) saves no image file, so it cannot record screens (see "Saving screens" below).
- **The phone signed in to the App Store**, so that free apps can be installed.

## Set up iphone-control

You install and set up iphone-control yourself; the plugin never does it for you. Every step below comes from [iphone-control's README](https://github.com/Derrors/iphone-control) and its [getting-started guide](https://derrors.github.io/iphone-control/en/guide/getting-started); follow them there if they have changed.

1. **Install it.** On macOS or Linux, with its signed installer:

   ```bash
   curl -fsSLo iphone-control-install.sh https://github.com/Derrors/iphone-control/releases/latest/download/install.sh && sh iphone-control-install.sh
   ```

   Its README says the installer "verifies the Ed25519 release manifest and archive SHA-256 (Python 3 and OpenSSL 3 required)". Or install with Homebrew: `brew install derrors/tap/iphone-control && brew services start iphone-control`. Its README lists a Debian package too. Never run `iphone-control` as root or with `sudo`.

2. **Run its guided setup.** Plug in the phone, unlock it, and run:

   ```bash
   iphone-control
   ```

   The first run walks you through setup one step at a time. Some steps happen on the phone: tap Trust when it asks "Trust This Computer?", and turn on Developer Mode (Settings, Privacy & Security, Developer Mode) when asked. On iOS 26 and earlier you also enter an Apple ID in the terminal to sign WebDriverAgent; its README says to "use a dedicated one". Then, still on iOS 26 and earlier, the guide has you trust that Apple ID on the phone: Settings, General, VPN & Device Management, then trust your Apple ID (this needs internet). Its last step registers the MCP server: "If Claude Code or Codex is found, press Enter to register with it". Setup is done when it says "All set". To redo a part later, run `iphone-control setup --reconfigure`.

3. **Check it.** `iphone-control doctor` runs "layer-by-layer checks with a fix for each failure", and `iphone-control status` shows the daemon and device state.

4. **Register the MCP server as `iphone`.** The plugin expects iphone-control's tools under the server name `iphone`, which is the name its setup uses. If you skipped that step, run `iphone-control mcp-config`, which prints the command that registers the server with Claude Code on your machine, and run the command it prints. For Codex, run `iphone-control setup --reconfigure` and pick MCP registration.

5. **Restart your agent.** iphone-control's guide: "Open a new session afterwards and the tools are there." In Claude Code, `/mcp` lists the `iphone` server once it is connected.

iphone-control's README warns: "This tool can fully control your phone. An agent may tap payment, delete or send buttons", and tells you to "keep tool-call confirmation on in your MCP client." It also says: "Not affiliated with Apple; use it only with devices and accounts you own." Claude Code asks before each phone action unless you allow it; the walker's requests appear in your main session.

Leave iphone-control's developer tools off for teardowns. Its README says "`IPHONE_CONTROL_DEV_TOOLS=1` adds six opt-in developer tools" (installing and removing apps, logs, crash reports, and Web Inspector) and that "They are off by default", so do not set that variable. The skill lists those tools under `disallowed-tools`, but Claude Code's skills doc says that restriction "clears when you send a message after the turn that invokes the skill ends", so it cannot be relied on for a whole teardown.

If you run `/onboarding-teardown:teardown` before this is done, it checks the connection first, stops, and points you back here.

## Install the plugin

Add this repository as a marketplace, then install the plugin from it:

```bash
claude plugin marketplace add https://github.com/kma300/onboarding-teardown
claude plugin install onboarding-teardown@onboarding-teardown
```

Restart Claude Code, or run `/reload-plugins` in a running session.

## Usage

```text
/onboarding-teardown:teardown <App Store link> [more App Store links...] [--out <folder>]
```

For example, `/onboarding-teardown:teardown https://apps.apple.com/us/app/example/id000000000`. If you name an app without its link, it asks you for the link; it never searches the App Store on the phone. The output goes to `./teardown/` unless you pass `--out`.

Before it starts, it shows you the apps, the output folder, and the persona, and waits for your yes. Keep the phone unlocked and leave it alone while a walk runs. It asks you when it needs you: to confirm an install, and to choose what to do at an account wall (sign in by hand and resume, or record the flow as ending there).

**What a run costs you.** Each walk is many tool calls, and each phone action asks for your permission unless you allow it, so a teardown takes a while and needs you nearby. Every app it installs stays on the phone until you delete it.

**The persona.** Every app is answered by the same invented persona, so differences come from the apps. The default is [persona.json](persona.json). To use your own, put a `persona.json` in the output folder. It may hold only a first name, a birth year or an age, and plain answers to profile questions ([docs/METHOD.md](docs/METHOD.md#persona)); it has no field for an email address, a phone number, a password, a payment detail, or an address, and the validator rejects answers whose topic or value looks like one ([the exact rule](docs/METHOD.md#persona)).

**Saving screens.** iphone-control's screenshot tool returns an image and takes no output path. The walker saves each screen by copying the image file Claude Code saved for the tool result, which Claude Code names on a line in one of these forms: `[Image: source: <path>]`, `[Image: source: <path>, original WxH, displayed at WxH. ...]`, or `[Image source: <path>]`. A non-interactive run (`claude -p`) saves no image file, so run a teardown in an interactive session. This depends on Claude Code's behavior; if it changes, the walk stops and says so, and the validator fails any record whose image is missing.

## Output

```text
teardown/
  persona.json                         optional: your own persona
  <app-slug>/
    screens/001.png ...                one image per screen, numbered from 001
    screens.ndjson                     one record per screen: text, stage, friction, patterns, evidence
    walkthrough.md                     the walk's summary and the paywall teardown
    analysis.md                        the eight patterns in this flow
  SYNTHESIS.md                         across apps
  board.html                           every screen, by app, in walk order
  screens-by-intent.whiteboard.json    the screens grouped by intent, for Whiteboard
```

Open `board.html` in a browser.

[Whiteboard](https://github.com/kma300/whiteboard) is not hosted; you run it yourself. Its README says "Use Node.js 24 and npm", then:

```bash
git clone https://github.com/kma300/whiteboard.git
cd whiteboard
npm ci
npm run dev
```

Then open the local address its README gives (port 5173 on localhost) in your browser, and import `screens-by-intent.whiteboard.json` from its board dashboard, which its README lists with "JSON import and export". The record format, the stages, and the friction scale are in [docs/METHOD.md](docs/METHOD.md); what the analysis and the synthesis hold is in [docs/ANALYST.md](docs/ANALYST.md).

## The eight patterns

`framing`, `in-group`, `negativity-bias`, `labor-illusion`, `von-restorff`, `sunk-cost`, `ikea`, and `pratfall`. What each looks like on a screen is in [docs/METHOD.md](docs/METHOD.md#the-eight-patterns), along with the other tactics the walker records separately (social proof, anchoring, scarcity, and others).

For each app, the analysis says where each pattern appears (screen numbers), the evidence quoted from the screen, and how it works on the user. The synthesis compares the apps: where each pattern sits in each flow by thirds, the common stage order, whether friction rises toward the paywall, where the costly act (a pledge, a signature, a commitment) sits relative to the last info ask and the paywall, where permission asks and account walls sit, and how each paywall is framed.

## Safety

The plugin never pays and never signs in for you. The full rules are in [docs/METHOD.md](docs/METHOD.md#safety-rules); in short, it:

- never buys, subscribes, starts a trial, or claims an offer, and never taps a purchase, subscribe, trial, claim, or paywall Continue button;
- never taps a plan or a trial toggle on a paywall: it reads the paywall, scrolls it, and closes it;
- cancels Apple's payment sheet at once if it ever appears, never confirms it, and stops;
- never types an email address, a phone number, a password, a payment detail, or an address, and types only the persona's values;
- never taps Sign in with Apple, Google, or an email or phone sign-up, and stops at an account wall it cannot skip;
- never opens a link from the app under test, shares, invites, rates with stars, or changes a phone setting (the only link it opens is each app's App Store page, during the install step);
- answers every system permission prompt with its most private option;
- leaves every other app on the phone alone, and never uses iphone-control's developer tools.

## Responsible use

Analyze onboarding flows to learn from them and to improve your own. Respect each app's terms of service. The screens you capture are other companies' content: keep them private, and do not publish them. The tool never pays and never signs in for you; if you sign in by hand during a walk, you do so as yourself, on your own account.

## Other agents

Claude Code is the supported client. The workflow, [docs/WORKFLOW.md](docs/WORKFLOW.md), is plain Markdown that another coding agent can follow, and [AGENTS.md](AGENTS.md) points to it. To try that:

- Start the agent inside a clone of this repository. Codex, for example, reads `AGENTS.md` files from the project root down to the directory it runs in, so it does not see this repository's `AGENTS.md` from another project.
- Register iphone-control with that agent under the name `iphone` (its guided setup offers Codex as well as Claude Code).
- Your agent's client must save each MCP image result to a file the agent can read and name it, or no screen can be recorded. This is unverified for every client except Claude Code.

## Development

```bash
bun install
bun run check
```

`bun run check` type-checks the scripts and runs a self-test against an invented fixture in `test/fixture`, with placeholder images it generates in a temporary folder. The scripts each take the output folder as their argument: `scripts/validate.ts`, `scripts/board.ts`, `scripts/whiteboard.ts`, and `scripts/counts.ts`.

## License

[MIT](LICENSE)
