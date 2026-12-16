# Craft Flow on Orca: port notes

Status: minimal port, tested on Orca 1.4.310 (macOS). The Antigravity files (`plugin.json`, `mcp_config.json`, `skills/`) are untouched; `orca-plugin.json` sits beside them.

## How Craft Flow works today (Antigravity)

| Part | What it is |
| --- | --- |
| Service | `dist/server.cjs`, an MCP stdio server (built from `src/server.mjs`). It stores projects in `--data-dir`. |
| Panel | `dist/app.html`, an MCP Apps page (`ui://craft-flow/app.html`). It calls the service with `app.callServerTool` over the host's postMessage channel. |
| Flow link | The service drives regular Chrome through Mac Accessibility (`flow-link/`, `native/`). No browser extension, no local HTTP port. |
| Skill | `skills/craft-flow/SKILL.md`. |

## Mapping to Orca

| Antigravity piece | Orca mechanism | Status |
| --- | --- | --- |
| `plugin.json` | `orca-plugin.json` (manifestVersion 2, `trusted-worker`) | Done. Both manifests coexist. |
| MCP server for agents (`mcp_config.json`) | `contributes.mcpServers` with `command: "craft-flow-mcp"` (a launcher on PATH) | Done. Run `node scripts/install-orca-shim.mjs` once. |
| MCP Apps panel (`ui://`) | `contributes.panels` entry, `ui: "html"` (isolated frame) | Done. Orca has no MCP Apps host, so the UI cannot use `app.callServerTool`. |
| Panel -> service calls | Panel `orca.plugin.request("tool.call")` -> worker `orca.panels.handle` -> child process running `dist/server.cjs` over stdio JSON-RPC | Done (`src/orca/worker.mjs`). |
| `ui/notifications` (`ontoolinput`, `ontoolresult`, `sendMessage`, `updateModelContext`) | No equivalent. A panel cannot push messages into an agent chat. | Not possible. The UI already degrades: it reads `canMessage`/`canUpdateContext` as false. |
| Agent opens the panel (`open_studio` tool with `_meta.ui`) | No equivalent. The tool still runs, but nothing opens a panel. The user opens it from the right sidebar. | Not possible. |
| `${PLUGIN_ROOT}`, `${PLUGIN_DATA}` | Not available in `mcpServers`. Data dir is `~/.craft-flow` (the server expands `~`). | Changed. |
| `skills/craft-flow` | `contributes.skills` is reserved and cannot be built yet. | Not possible. Agents get tool descriptions only. |
| Chrome / Google Flow link | Plain Node + OS access, so it should work from the worker or the agent server. | Not verified. See below. |

## Bridge design

The UI already has a test seam, `window.__CRAFT_FLOW_MOCK__` (used by `tests/flow-*-ui.test.mjs`). `src/orca/bridge.ts` installs a mock whose `callServerTool` calls the worker. `scripts/build.mjs` bundles the same `src/ui/app.ts` into `dist/orca/panel.{html,js,css}`. No UI code was changed.

The panel's server and the agents' server are two separate processes that share `~/.craft-flow`. The UI's existing revision poll (`studio_check_rev`) and the server's file locks keep them in step; in-memory state (for example a running Flow session) lives only in the process that started it.

## Capabilities and approvals

- Execution level `trusted-worker`: the worker runs Node with the user's full account access. Orca shows: "Runs its own code in a separate Node.js process on the Orca host, with your user account's access to that machine."
- Contributions to approve: panel "Craft Flow"; MCP server "craft-flow" (command `craft-flow-mcp`, which needs the launcher from `scripts/install-orca-shim.mjs`).
- `capabilities`: none. No storage, secrets, terminal or workspace access is requested.
- Outside Orca: Mac Accessibility permission for Chrome control (same as on Antigravity), and Google sign-in in regular Chrome.
- The panel frame has no network. The UI is a single local bundle, so this is fine.

## Limits found in testing

1. **Agent MCP path.** Orca does not expand `${PLUGIN_ROOT}`, `~` or `$HOME` in `args`, and starts the server with the *agent's workspace* as the working directory, so a relative `dist/server.cjs` only works inside the checkout (tested: other workspace gives `CONNECTION_CLOSED`). Fix: the manifest uses the bare command `craft-flow-mcp`, and `node scripts/install-orca-shim.mjs` writes `~/.local/bin/craft-flow-mcp` (a small `sh` script, `.cmd` on Windows) that runs this checkout's `dist/server.cjs` with `--data-dir=${CRAFT_FLOW_DATA_DIR:-~/.craft-flow}`. Re-run it after the plugin folder moves; it overwrites the launcher atomically. Options `--bin-dir` and `--data-dir` exist. Tested: an agent in an unrelated workspace (Beneath-the-Tides) listed all 27 tools; Orca's agent PATH includes `~/.local/bin` on this Mac. On Windows `~/.local/bin` is not on PATH by default and was not tested. A loopback HTTP server was rejected: an unauthenticated local port could drive Chrome.
2. **Answer size.** `plugin.request` answers are limited to 1 MiB JSON and 120 s. Tool results with large inline images, and Flow operations longer than 2 minutes, can fail through the panel. Not seen in the smoke test.
3. **Install size.** Orca loads the whole folder as plugin content (max 2,000 files / 50 MiB, no symlinks). A checkout with `node_modules/` fails `plugin inspect`. Install from a clean Git clone, or move `node_modules` away for `dev load`.
4. **Tests.** `orca plugin test .` imports every `*.test.mjs` under the folder with Orca's loader, which refuses bare imports (`@xmldom/xmldom`), so run it on `src/orca`. The existing suite still runs with `npm test`.

## Verification

- `orca plugin validate .` ok; `orca plugin test src/orca` ok (worker lists tools and calls `studio_bootstrap` against the real server).
- `npm test`: 237 pass, 2 fail, 3 skip. Both failures are "Pillow not installed" for `/opt/homebrew/bin/python3`, unrelated to this port.
- Dev-loaded in Orca: panel opens and renders the studio (`docs/orca/panel-opened.png`); a project created through the worker shows in the panel header (`docs/orca/panel-project-loaded.png`).
- Flow price check, second attempt (2026-12-16, real Chrome, signed in, Ultra plan; no generation, no credits used). Driving `studio_google_flow` from an MCP client works up to the page check: `macUseWindow` finds the Chrome Flow window and `macPoll` reads it. Two blockers are on Flow's side and were cleared by hand with `orca computer`: the home page opens on the Quick Flows tab (`needsProjects`; switched to Projects and opened an existing project), and Flow shows an announcement dialog and a product tour (`welcome`; dismissed with "开始使用" and "跳过"). After that `macPoll` stays on `stage:"waiting"` and never returns a project ref, so `quote` and "connect current project" could not run, and no panel quote screenshot exists.
- Confirmed cause (third pass, debug log on `readPage`): `macPoll` fails with `CONTROL` on every read. The Mac engine's `editor()` needs a "What do you want to create?" text area, a "Start generation" button and a "Settings trigger" button in the project page. In the current Flow layout (zh-CN, Ultra account) the project page has none of the classic generator. It has only the Flow Agent chat card: a text area "描述您的目标，输入 @ 添加媒体，输入 / 直接撰写提示词", an "Agent settings, Standard" popup (Agent confirmation Always/Never, Mode Standard/Deep thinking, and per-image/video defaults: model, aspect, outputs, resolution) and a disabled "开始生成" button. None of these panels shows a credit price. The price would only appear after sending a message to the Agent, which is outside the "never submit" quote design. So a selector rename cannot restore `quote`; it needs a new quote path or a different Flow surface. Nothing was changed in the engine and no settings were changed (the settings dialogs were only opened and closed).
