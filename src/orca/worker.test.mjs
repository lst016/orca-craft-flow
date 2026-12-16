// Runs with `orca plugin test` (needs Orca's `orca/testing`). `npm test` does not pick it up.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, mountWorker } from "orca/testing";

process.env.CRAFT_FLOW_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "craft-flow-orca-test-"));
process.env.CRAFT_FLOW_BIN_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "craft-flow-orca-bin-"));
const worker = await import("./worker.mjs");

test("worker bridges the panel to the real Craft Flow MCP server", async () => {
  const w = await mountWorker(worker);
  try {
    const { tools } = await w.request("tool.list", {});
    assert.ok(tools.includes("studio_bootstrap"), `studio_bootstrap missing in ${tools.join(",")}`);
    assert.ok(tools.includes("studio_google_account"));
    const res = await w.request("tool.call", { name: "studio_bootstrap", arguments: {} });
    assert.ok(!res.isError, JSON.stringify(res).slice(0, 300));
    assert.ok(res.structuredContent && Array.isArray(res.structuredContent.modules), "bootstrap lists modules");
    await assert.rejects(w.request("tool.call", {}), /tool name is required/);
  } finally {
    await w.deactivate();
  }
});

test("panel bundle and manifest entries exist", () => {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
  for (const file of ["dist/orca/panel.html", "dist/orca/panel.js", "dist/orca/panel.css", "dist/server.cjs"]) {
    assert.ok(fs.existsSync(path.join(root, file)), `${file} is missing; run npm run build`);
  }
});

test("worker writes the craft-flow-mcp launcher for its own folder", async () => {
  const w = await mountWorker(worker);
  try {
    const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
    const name = process.platform === "win32" ? "craft-flow-mcp.cmd" : "craft-flow-mcp";
    const body = fs.readFileSync(path.join(process.env.CRAFT_FLOW_BIN_DIR, name), "utf8");
    assert.ok(body.includes(path.join(root, "dist", "server.cjs")), body);
  } finally {
    await w.deactivate();
  }
});
