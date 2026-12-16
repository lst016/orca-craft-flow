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
- Upstream merge: ZSeven-W/craft-flow 93c1e72 (0.4.3, Chats projects, direct-mode check) and 6add499 (0.4.4) merged with no conflicts; the Orca manifest and worker now report 0.4.4. `git fetch` over https kept timing out here, so the two commits were taken as a patch from `gh api .../compare/6cc75af...6add499` and applied on 6cc75af before the merge (same content, different hashes). `npm test`: 259 pass, 2 fail (the same two Pillow failures), 3 skip; `orca plugin validate` ok; `orca plugin test src/orca` ok.
- Why the earlier price check failed: the project page was the new Chats layout (see below), and the 0.4.4 engine only matched English labels. A quote needs the Flow composer in direct mode: type `/` in the empty box and pick `/image` or `/video` (it then shows "请描述图片内容" / "请描述视频内容" in a Chinese account). Nothing is sent. In chat mode the engine refuses with DIRECT_IMAGE / DIRECT_VIDEO.
- Our change on top of upstream: `src/engines/flow-mac-ui.mjs` also accepts the Chinese labels (对话, 所有媒体, 移除命令, the Chinese Chats prompt "描述您的目标，输入 @ 添加媒体，输入 / 直接撰写提示词" and the direct prompts "请描述图片内容" / "请描述视频内容"), keeping every English label. New test in `tests/flow-mac-chats.test.mjs`. The video direct prompt text is inferred from the image one's wording and was confirmed live ("请描述视频内容"). The Chinese labels for "Settings trigger" and "Start generation" were already supported.
- Real quotes (2026-12-16, Ultra account, project in direct mode, nothing generated, no credits used). Image: `credits:0`, `details:"Nano Banana 3 · 2K · 中 · 16:9"`, plus `quoteId`. Video: `credits:24`, `details:"Omni 1.2 Flash · 16:9 · 720p · 8 秒"`, plus `quoteId`. The result also carries `connected`, `direct:true`, `linkId`, `title` and `account.credits` (the balance field). The Orca panel ("用 Flow 生图" → 检查连接 → 生视频 → 查看所需积分) showed the same 24 积分 and a 确认生成 button, which was not pressed; screenshot `docs/orca/panel-quote.png` (account email masked). Dev-loading 0.4.4 needed a new `orca plugin dev reload . --approve <fingerprint>` (same panel and MCP access as 0.4.2).
- Still not tested: Google sign-in from scratch, Windows, and the actual generation/confirm path.

## Publishing as a community plugin (2026-12-16)

- Listing id `craft-flow-orca`, name "Craft Flow for Orca", version `0.4.40` (tag `v0.4.40`). The id and name make clear it is the Orca port of ZSeven-W/craft-flow; the plain `0.4.4` number is left to upstream.
- The agent-facing MCP server is still started through the command `craft-flow-mcp`, because Orca does not expand paths in `mcpServers`. `src/orca/shim.mjs` writes that launcher to `~/.local/bin` (or `CRAFT_FLOW_BIN_DIR`) when the plugin worker starts, pointing at the plugin's own `dist/server.cjs`. It rewrites a launcher it wrote before (for example after an update or move) and never replaces one it did not write. `scripts/install-orca-shim.mjs` does the same by hand.
