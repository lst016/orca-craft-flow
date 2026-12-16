// Orca plugin worker: starts Craft Flow's own MCP server (dist/server.cjs) as a child
// process and lets the sidebar panel call its tools. Orca panels cannot speak MCP Apps,
// so this worker is the bridge (panel -> plugin.request -> JSON-RPC over stdio).
// No dependencies: it only speaks the small part of MCP the panel needs.
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureShim } from "./shim.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SERVER = path.join(ROOT, "dist", "server.cjs");
// Same folder the agent-facing server entry in orca-plugin.json uses, so both see one project store.
const DATA_DIR = process.env.CRAFT_FLOW_DATA_DIR?.trim() || path.join(os.homedir(), ".craft-flow");
const PROTOCOL = "2025-06-18";

let client = null;

class McpStdioClient {
  constructor(log) {
    this.log = log;
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = "";
    this.child = spawn(process.execPath, [SERVER, `--data-dir=${DATA_DIR}`], {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, NODE_USE_ENV_PROXY: "1" },
      windowsHide: true,
    });
    this.exited = false;
    this.child.stdout.setEncoding("utf8");
    this.child.stdout.on("data", (chunk) => this.onData(chunk));
    this.child.stderr.on("data", (chunk) => this.log(`[server] ${String(chunk).trimEnd().slice(0, 500)}`));
    this.child.on("exit", (code, signal) => {
      this.exited = true;
      const err = Object.assign(new Error(`Craft Flow server exited (${signal || code})`), { code: "unavailable" });
      for (const { reject } of this.pending.values()) reject(err);
      this.pending.clear();
      if (client === this) client = null;
    });
    this.child.on("error", (error) => this.log(`[server] spawn failed: ${error.message}`));
    this.ready = this.request("initialize", {
      protocolVersion: PROTOCOL,
      capabilities: {},
      clientInfo: { name: "craft-flow-orca-panel", version: "0.4.4" },
    }).then(() => this.write({ jsonrpc: "2.0", method: "notifications/initialized" }));
  }

  write(message) {
    if (this.exited) throw Object.assign(new Error("Craft Flow server is not running"), { code: "unavailable" });
    this.child.stdin.write(`${JSON.stringify(message)}\n`);
  }

  onData(chunk) {
    this.buffer += chunk;
    let index;
    while ((index = this.buffer.indexOf("\n")) >= 0) {
      const line = this.buffer.slice(0, index).trim();
      this.buffer = this.buffer.slice(index + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        this.log(`[server] non-JSON line: ${line.slice(0, 200)}`);
        continue;
      }
      if (message.id !== undefined && this.pending.has(message.id) && (message.result !== undefined || message.error)) {
        const entry = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) {
          entry.reject(Object.assign(new Error(message.error.message || "MCP error"), { code: "action_failed" }));
        } else {
          entry.resolve(message.result);
        }
      }
    }
  }

  request(method, params, { signal } = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const abort = () => {
        if (!this.pending.delete(id)) return;
        try {
          this.write({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: id, reason: "aborted" } });
        } catch {}
        reject(Object.assign(new Error("cancelled"), { code: "cancelled" }));
      };
      if (signal?.aborted) return abort();
      signal?.addEventListener("abort", abort, { once: true });
      try {
        this.write({ jsonrpc: "2.0", id, method, params });
      } catch (error) {
        this.pending.delete(id);
        reject(error);
      }
    });
  }

  stop() {
    if (!this.exited) this.child.kill();
  }
}

function getClient(log) {
  if (!client || client.exited) client = new McpStdioClient(log);
  return client;
}

export default function activate(orca) {
  // Agents start the MCP server through the `craft-flow-mcp` command; make sure it exists and
  // points at this installed copy (see shim.mjs).
  try {
    const r = ensureShim({ root: ROOT, binDir: process.env.CRAFT_FLOW_BIN_DIR?.trim() || undefined, dataDir: process.env.CRAFT_FLOW_DATA_DIR?.trim() ? DATA_DIR : "" });
    if (r.skipped) orca.log(`[shim] ${r.target}: ${r.skipped}`);
    else if (r.changed) orca.log(`[shim] wrote ${r.target} -> ${r.server}`);
  } catch (error) {
    orca.log(`[shim] could not write craft-flow-mcp: ${error.message}`);
  }
  orca.panels.handle("tool.call", async (input, { signal }) => {
    const name = typeof input?.name === "string" ? input.name : "";
    if (!name) throw Object.assign(new Error("tool name is required"), { code: "invalid_params" });
    const mcp = getClient(orca.log);
    await mcp.ready;
    return mcp.request("tools/call", { name, arguments: input.arguments ?? {} }, { signal });
  });

  orca.panels.handle("tool.list", async (_input, { signal }) => {
    const mcp = getClient(orca.log);
    await mcp.ready;
    const result = await mcp.request("tools/list", {}, { signal });
    return { tools: (result.tools || []).map((tool) => tool.name) };
  });
}

export function deactivate() {
  client?.stop();
  client = null;
}
