import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { ensureShim } from "../src/orca/shim.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

test("ensureShim writes, is idempotent, repoints our own launcher, and spares foreign ones", () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "cf-shim-"));
  const fake = fs.mkdtempSync(path.join(os.tmpdir(), "cf-root-"));
  fs.mkdirSync(path.join(fake, "dist"));
  fs.writeFileSync(path.join(fake, "dist", "server.cjs"), "");
  const a = ensureShim({ root, binDir: bin, win: false });
  assert.equal(a.changed, true);
  assert.equal(ensureShim({ root, binDir: bin, win: false }).changed, false);
  const b = ensureShim({ root: fake, binDir: bin, win: false });
  assert.equal(b.changed, true);
  assert.ok(fs.readFileSync(path.join(bin, "craft-flow-mcp"), "utf8").includes(fake));
  fs.writeFileSync(path.join(bin, "craft-flow-mcp"), "#!/bin/sh\necho mine\n");
  const c = ensureShim({ root, binDir: bin, win: false });
  assert.equal(c.changed, false);
  assert.ok(c.skipped);
  assert.equal(ensureShim({ root, binDir: bin, win: false, force: true }).changed, true);
});
