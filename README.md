<p align="center">
  <img src="assets/logo.svg" alt="Craft Flow" width="92" />
</p>

<h1 align="center">Craft Flow</h1>

<p align="center">
  <strong>AI-native creative studio for Google Antigravity</strong><br />
  Ask AI to arrange shots or revise a headline in chat. Fine-tune timing and typography in the sidebar.<br />
  <sub>Generate images and videos with your own Google Flow credits. No API key or Chrome extension required for Flow.</sub>
</p>

<p align="center">
  <b>English</b> &middot; <a href="docs/README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="https://github.com/ZSeven-W/craft-flow/releases/download/v0.3.6/Craft-Flow-0.3.6-Mac.zip"><strong>Download Mac 0.3.6 stable ZIP</strong></a> &middot;
  <a href="https://github.com/ZSeven-W/craft-flow/releases/tag/v0.4.4-preview">Mac 0.4.4 preview</a> &middot;
  <a href="https://github.com/ZSeven-W/craft-flow/releases/download/v0.3.6/Craft-Flow-Mac.html">Offline Mac Demo</a> &middot;
  <a href="docs/CREATIVE_TOOLS.md">Creative Tools &amp; Gallery</a> &middot;
  <a href="docs/FLOW_QUICKSTART.md">Mac Setup</a> &middot;
  <a href="docs/WINDOWS_QUICKSTART.md">Windows x64 Preview</a> &middot;
  <a href="#ecosystem">ZSeven-W Ecosystem</a>
</p>

<br />

<p align="center">
  <img src="docs/hero-preview.png" alt="A blue paper sailboat and the Google Flow price check in Craft Flow. The account and price are examples." width="100%" />
</p>
<p align="center"><sub>The paper boat was created in Google Flow. The account and credit quote shown here are examples.</sub></p>

## Orca plugin (unofficial port)

**Craft Flow for Orca** is an unofficial port of [ZSeven-W/craft-flow](https://github.com/ZSeven-W/craft-flow) to the [Orca](https://github.com/stablyai/orca) IDE plugin system. The studio, MCP tools and Google Flow credit check all come from the upstream project; this fork only adds the Orca sidebar panel and worker (`orca-plugin.json`, `src/orca/`). It is not made or endorsed by the upstream authors or by Stably. Released under the same MIT license. Version `0.4.40` is based on upstream `0.4.4`; the Orca plugin has its own version line, so it does not collide with upstream tags.

Install: `orca plugin install lst016/orca-craft-flow` (approve the permissions Orca lists), or find it in the community plugin list. Then:

1. Open the **Craft Flow** panel in the Orca sidebar. The first start writes a small launcher, `craft-flow-mcp`, to `~/.local/bin` (`craft-flow-mcp.cmd` in `%USERPROFILE%\.local\bin` on Windows). It points at the installed copy of the plugin. It never replaces a launcher it did not write, and it is rewritten after every plugin update.
2. Make sure that folder is on the `PATH` Orca starts agents with. Orca does not expand variables in MCP server settings, so the plugin refers to the server by this command name.
3. Restart your agent session (or reload its MCP servers) once. The `craft-flow` MCP tools then work in every workspace.

Notes: projects live in `~/.craft-flow` (set `CRAFT_FLOW_DATA_DIR` to change it). The plugin opens no network port. Agents talk to the server over stdio only. If the panel was never opened (so the launcher does not exist yet), run `node scripts/install-orca-shim.mjs` from the plugin folder.

## Why Craft Flow

**You and your AI assistant edit the same project.** Once you have a paper boat image and a video, try asking Antigravity for a rough cut.

> In Craft Flow, show the paper boat image for two seconds, then play the video with its original sound. Open the timeline for me and hold off on exporting.

In **Scene Builder**, rearrange the shots and adjust the crossfade yourself, or ask the assistant to “skip the first second of the video.” Editing existing clips this way uses no Flow credits.

To create new images or videos with **Google Flow credits**, sign in through regular Chrome. Check the price and confirm generation in the **Google Flow** panel. Imported images become layers and videos become timeline clips.

| Feature | What you can do |
| --- | --- |
| 💬 **Edit a design in chat** | Open an SVG poster with editable text and ask, “Change the headline to Paper Boat at Sea. Keep its size and position.” Double-click the headline on the canvas to keep editing. |
| 🧾 **Check price first, recover safely** | Click **Check credits** to inspect the exact model, aspect ratio and credit quote before spending anything. Resume queued checks within 30 minutes or look for completed work for up to 7 days without resubmitting. |
| 👤 **Multi-Gmail switching with isolated drafts** | Switch between Gmail accounts right inside the panel (remembers up to 10 recent accounts via masked address and hash). Each account keeps its own prompt draft. |
| 🧊 **4-Layer RGBA 3D Explode &amp; Live SVG** | Arrange layers, inspect 3D exploded depth, double-click live `<text>` typography in layered SVGs, and trim timelines locally — or connect Gemini API / Vertex AI for automated extraction, 8K alpha upscale and AI edits. |
| 🎵 **Lyria 4 &amp; Flow Music + Scene Builder** | Try keyless music and experimental MP3 retrieval in the Mac 0.4.4 preview. The separately billed Gemini API also supports Lyria 4 generation and segment edits. |
| 🧩 **Open Workflow Plaza &amp; SHA-256 Audit** | Ships with 12 creative modules and 8 curated Flow Packs (including Naked-Eye 3D and Native RGBA Stickers). Review external scripts before running them. Craft Flow uses SHA-256 to check whether files in the pack have changed. |

## Visual Gallery

<table>
  <tr>
    <th width="50%">Check Credits Before Spending</th>
    <th width="50%">Multi-Gmail Account Switching</th>
  </tr>
  <tr>
    <td align="center">
      <img src="docs/screenshots/en-flow-price.png" alt="Craft Flow Google Flow credit quote check panel (example account and quote)" width="82%" />
      <p><sub>Verify active account, model, aspect ratio and exact credit quote before confirming generation. Example account and price.</sub></p>
    </td>
    <td align="center">
      <img src="docs/screenshots/en-flow-accounts.png" alt="Craft Flow multi-Gmail account switcher with isolated drafts (example accounts)" width="96%" />
      <p><sub>Switch Gmail accounts across Chrome windows with isolated drafts and masked local history. Example accounts and balances.</sub></p>
    </td>
  </tr>
  <tr>
    <th>4-Layer RGBA Canvas &amp; 3D Explode</th>
    <th>Live Editable Layered SVG Studio</th>
  </tr>
  <tr>
    <td>
      <img src="docs/screenshots/en-extract-3d.png" alt="Craft Flow 4-layer RGBA canvas with interactive 3D Explode orbit and 8K upscale inspector" width="100%" />
      <p><sub>Decompose flat images into pixel-aligned RGBA layers with 3D Explode orbit, per-layer 8K alpha upscale, Outpaint and Polish.</sub></p>
    </td>
    <td>
      <img src="docs/screenshots/en-svg-editor.png" alt="Craft Flow live editable layered SVG editor with embedded photography" width="100%" />
      <p><sub>Double-click vector <code>&lt;text&gt;</code> on canvas to edit typography live, adjust CSS filters, or AI-edit embedded image layers.</sub></p>
    </td>
  </tr>
  <tr>
    <th>Naked-Eye 3D Pop-Out Motion (Flow Pack)</th>
    <th>Open Workflow Plaza &amp; SHA-256 Audit</th>
  </tr>
  <tr>
    <td align="center">
      <img src="docs/screenshots/naked-eye-3d-demo.webp" alt="Live output from Craft Flow naked-eye-3d Flow Pack with 30fps parallax sway" width="68%" />
      <p><sub>Built-in <code>naked-eye-3d</code> Flow Pack: RGBA foreground breaks outside all four frame borders with cast shadows and 30fps parallax MP4.</sub></p>
    </td>
    <td>
      <img src="docs/screenshots/en-plaza.png" alt="Craft Flow Open Workflow Plaza showing 8 curated Flow Packs" width="100%" />
      <p><sub>Browse 8 curated Flow Packs, import custom pipelines, and inspect full <code>flow.json</code> + script source via the <a href="docs/screenshots/en-source-audit.png">SHA-256 Audit Modal</a>.</sub></p>
    </td>
  </tr>
</table>

## Choose your installer

**[Download Craft Flow 0.3.6 for Mac](https://github.com/ZSeven-W/craft-flow/releases/download/v0.3.6/Craft-Flow-0.3.6-Mac.zip)** · [Mac setup](docs/FLOW_QUICKSTART.md) · [Windows x64 preview guide](docs/WINDOWS_QUICKSTART.md) · [Mac release and checksums](https://github.com/ZSeven-W/craft-flow/releases/tag/v0.3.6)

Use [Antigravity App 2.34.0 or later](https://antigravity.google/docs/mcp-apps/), regular Google Chrome and an [eligible Google Flow account](https://support.google.com/flow/answer/16353333?hl=en). Google requires a verified age of at least 18 and a supported region. Some features require a subscription. The IDE and CLI alone do not display the interactive panel.

| Platform | Installer | Before you start |
| --- | --- | --- |
| Mac | [Download 0.3.6 ZIP](https://github.com/ZSeven-W/craft-flow/releases/download/v0.3.6/Craft-Flow-0.3.6-Mac.zip) · [Setup and removal](docs/FLOW_QUICKSTART.md) | Connecting Chrome requires Accessibility access for Antigravity. The app can use its bundled Node.js. English or Simplified Chinese works best for Chrome and Flow controls. |
| Mac preview | [Download 0.4.4 preview ZIP](https://github.com/ZSeven-W/craft-flow/releases/download/v0.4.4-preview/Craft-Flow-0.4.4-Mac-preview.zip) · [Preview notes](https://github.com/ZSeven-W/craft-flow/releases/tag/v0.4.4-preview) | Choose this build for Chinese credit quotes, titles with punctuation, Chrome profiles or the English Chats layout. It also includes Flow Music and Lyria 4. Install only one Mac version at a time. |
| Windows x64 | [Download 0.4.4 preview ZIP](https://github.com/ZSeven-W/craft-flow/releases/download/v0.4.4-windows-preview/Craft-Flow-0.4.4-Windows-x64-preview.zip) · [Setup](docs/WINDOWS_QUICKSTART.md) · [Checklist](docs/WINDOWS_VERIFY.md) | Both helpers are unsigned. Connection and quotes worked on Windows 11 with Chrome 158 and 159 in 0.4.3. The 0.4.4 fixes need device testing. First sign-in, spending and automatic imports still need testing. If blocked, stop and keep security protections enabled. |

1. Extract the ZIP for your platform. Locate the entire `craft-flow` folder containing `plugin.json`. Wait for active downloads to finish. Back up the old folder outside the plugins directory and keep your data. If a title with punctuation blocked import, keep the recovery record and choose **Find completed work** in the original project within 7 days of submission.
2. On Mac, press **⇧⌘G** in Finder and paste `~/.gemini/config/plugins/`. On Windows, paste `%USERPROFILE%\.gemini\config\plugins\` into File Explorer. Create any missing folders.
3. Copy the whole `craft-flow` folder there. Avoid nesting two copies. In Antigravity, open **Plugins → Craft Flow**. Choose **Sign in to Google Flow** in the preview or **Google Flow** in the stable version. The preview also shows **Google Flow** once it recognizes your project. After an upgrade, wait for jobs to finish, restart Craft Flow’s **studio** service and reopen the panel.

[Download the offline Mac demo](https://github.com/ZSeven-W/craft-flow/releases/download/v0.3.6/Craft-Flow-Mac.html) and open it in your browser to see a sample image and a separate eight-second video with sound. The demo includes a Chinese setup walkthrough.

## Check a price without spending credits

1. **Connect a project.** Bring an existing Flow project’s library to the front of Chrome and choose **Connect current project** in Craft Flow. For a new account, choose **Sign in to Flow with Google**. Complete verification and welcome prompts yourself. Check the avatar before choosing **Confirm account and create project**.
2. **Check credits.** Verify the email and project in the panel. Choose **Image**, enter “A blue origami sailboat in shallow water, seashells lit by the morning sun” and click **Check credits**. This selects the model and one output. You can stop here.
3. **Decide whether to generate.** Check the settings and [credit cost](https://support.google.com/flow/answer/16526234?hl=en). Choose **Confirm generation** once within two minutes. Keep the panel open and the Chrome project tab selected in a window that is not minimized. Craft Flow tries to import the original from your system Downloads folder. Website changes, verification prompts or download settings may interrupt it.

[See the price check](docs/screenshots/en-flow-price.png) · [See account switching](docs/screenshots/en-flow-accounts.png) · Screenshots use example accounts and prices.

**Switch Gmail accounts.** Keep one project selected per Chrome window. Choose **Switch account → Refresh list** or **Add account** to sign in yourself. Check the price again after switching. If no balance appears, check your avatar on Flow.

**Recover queued work.** Resume checks in the same local project within 30 minutes of submission. For up to 7 days, use **Find completed work** with the original account and project. Recovery never submits a new generation. If names overlap or a download fails, download the original yourself and drag it into the panel. Resolve the single pending import before switching accounts or generating again. Clearing the local record leaves the job running on Flow.

## What uses Flow credits?

| Workflow | Cost and requirements |
| --- | --- |
| Image or video in the Google Flow panel | The selected Google Flow account supplies the credits. Review the quote before confirming. |
| Automated layer extraction, SVG generation, Omni API and Lyria 3.5 | Configure a Gemini API key or Vertex AI under **Settings**. These providers bill separately. The chat tool `generate_video` does not use Flow credits. |
| Arrange layers, edit SVG text or trim existing clips | Local operations. Rendering and export may require FFmpeg or Python. |

**Lyria 4 · Mac 0.4.4 music preview** · In **Audio → Audio Studio → Flow Music** on Mac, connect a signed-in [Flow Music](https://www.flowmusic.app/) chat in Chrome. Review the draft and confirm one send. Music uses separate credits. The cost per request is unknown and the balance may update later. The panel tries to add a single matching MP3 to an empty music track. This experimental workflow still needs end-to-end verification in the plugin. You can also import an MP3 or WAV manually. [See the music guide](docs/CREATIVE_TOOLS.md#lyria-4). The stable 0.3.6 download includes Lyria 3.5.

See [12 creative modules, 8 workflows and examples](docs/CREATIVE_TOOLS.md) and [Build a workflow](docs/FLOW_PACK_AUTHORING.md) for dependencies, gallery outputs and billing. When using Kinetic for local motion, supply a starting image or usable layers. Without them, a prompt may trigger an image API request.

## Permissions and privacy

- Craft Flow operates visible Flow controls in Chrome. On Mac, Accessibility lets Antigravity control other apps. The Windows preview uses UI Automation. You can also download originals yourself and drag them into the panel.
- Complete sign-in and verification on Google’s page. Craft Flow checks the displayed email and balance without reading passwords or cookies. Submission sends your prompt to Flow. Imports match new filenames in Downloads for up to 60 seconds.
- The local list keeps a masked address, email hash and last project path for up to 10 recent accounts. Forget saved projects from the panel. Optional API keys saved in Settings go into a local configuration file. Keep it private and run only external scripts you trust.

## Ecosystem

Craft Flow is part of the **[ZSeven-W](https://github.com/ZSeven-W)** open-source AI-native design, creative studio and agent infrastructure ecosystem:

### Design, Creative Studios &amp; Skills
- **[OpenPencil](https://github.com/ZSeven-W/openpencil)** — Open-source AI-native vector design tool with concurrent Agent Teams (`Design-as-Code` `.op` canvas), plus **[DSH OpenPencil](https://github.com/ZSeven-W/dsh-openpencil)** and **[Codex OpenPencil](https://github.com/ZSeven-W/codex-openpencil)** sidebar plugins
- **[DSH Game Studio](https://github.com/ZSeven-W/dsh-game-studio)** — Describe a 2D or 3D game in one sentence, play it in the sidebar, swap in AI art, and publish to Web, GitHub Pages, or WeChat Mini Games (`< 4 MB`)
- **[Craft Skills](https://github.com/ZSeven-W/craft-skills)** — Research-backed, eval-driven skills for AI agents (diary comics, native transparent image generation, single-path dioramas, Qwen Image Gen)
- **[OpenLark](https://github.com/ZSeven-W/openlark)** — Open-source AI-native collaborative workspace (Docs, Sheets, Base, Slides, Whiteboard &amp; Rust MCP)

### Agent Plugins, Devices, QA &amp; Memory
- **[DSH Crew](https://github.com/ZSeven-W/dsh-crew)** — Dispatch work to DSH agents from Claude Code, Codex, Antigravity, and Grok
- **[DSH iOS](https://github.com/ZSeven-W/dsh-ios)** &amp; **[DSH Android](https://github.com/ZSeven-W/dsh-android)** — Live iOS Simulator / USB iPhone and Android emulator / device streams inside the conversation
- **[DSH QA](https://github.com/ZSeven-W/dsh-qa)**, **[DSH Browser](https://github.com/ZSeven-W/dsh-browser)** &amp; **[DSH Computer](https://github.com/ZSeven-W/dsh-computer)** — Evidence-backed exploratory QA, browser automation, and macOS desktop drivers
- **[DSH Noema](https://github.com/ZSeven-W/dsh-noema)** / **[Noema](https://github.com/ZSeven-W/noema)** — Durable, inspectable local-first long-term memory for coding agents
- **[DSH Harbor](https://github.com/ZSeven-W/dsh-harbor)** — Read-only capability ledger and cross-profile drift inspector for installed plugins
- **[Rish App](https://github.com/ZSeven-W/rish-app)** — Local-first pocket AI agents on iOS and Android with real workspaces and tool approvals
- **[Jian](https://github.com/ZSeven-W/jian)** · **[Zode](https://github.com/ZSeven-W/zode)** · **[agent-rs](https://github.com/ZSeven-W/agent-rs)** — Rust-native cross-platform `.op` UI framework, terminal coding CLI, and async LLM agent runtime

## License &amp; Support

[Installation and development](docs/INSTALL_AGENT.md) · [Report a bug or request a feature](https://github.com/ZSeven-W/craft-flow/issues/new/choose) · [Existing issues](https://github.com/ZSeven-W/craft-flow/issues) · [MIT license](LICENSE)

Include your OS, Chrome, Antigravity and Craft Flow versions, the step that failed and whether credits were spent. Redact emails, project links and credentials. Craft Flow is an independent plugin unaffiliated with Google.
