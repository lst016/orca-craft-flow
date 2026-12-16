#!/usr/bin/env node
// Manual version of what the Orca plugin worker does on start: writes the `craft-flow-mcp`
// launcher that orca-plugin.json refers to, pointing at this checkout's dist/server.cjs.
// Usage: node scripts/install-orca-shim.mjs [--bin-dir <dir>] [--data-dir <dir>]
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureShim } from "../src/orca/shim.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const opt = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const binDir = path.resolve(opt("--bin-dir") || path.join(os.homedir(), ".local", "bin"));
try {
  const r = ensureShim({ root, binDir, dataDir: opt("--data-dir") || "", force: true });
  console.log(`Wrote ${r.target}\n  server: ${r.server}`);
  const onPath = (process.env.PATH || "").split(path.delimiter).includes(binDir);
  if (!onPath) console.log(`  note: ${binDir} is not on this shell's PATH; Orca must have it on PATH when it starts agents.`);
} catch (e) {
  console.error(`${e.message}. Run "npm run build" first.`);
  process.exit(1);
}
