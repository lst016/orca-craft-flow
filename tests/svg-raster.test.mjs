import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

test("headless SVG renders isolate Chrome and reject a zero exit with no new screenshot", {
  skip: process.platform === "win32",
}, async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cf-render-test-"));
  const previousChrome = process.env.CRAFT_FLOW_CHROME_PATH;
  try {
    // This file runs in its own test process. Select the stub before runtime-env
    // discovers browsers, so a regression cannot prompt for the real keychain.
    const chrome = path.join(root, "chrome");
    fs.writeFileSync(chrome, `#!/bin/sh
printf '%s\\n' "$@" > "$0.args"
`, { mode: 0o700 });
    process.env.CRAFT_FLOW_CHROME_PATH = chrome;
    const { rasterizeSvgToPng } = await import("../src/engines/compositor.mjs");
    const svg = path.join(root, "input.svg");
    const png = path.join(root, "existing.png");
    fs.writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"/>');
    fs.writeFileSync(png, "previous export");

    const profiles = new Set();
    for (let i = 0; i < 2; i++) {
      await assert.rejects(rasterizeSvgToPng(svg, png, 80, 80), /未生成有效的 80×80 PNG/);
      assert.equal(fs.readFileSync(png, "utf8"), "previous export");
      const args = fs.readFileSync(chrome + ".args", "utf8").trim().split("\n");
      if (process.platform === "darwin") assert.ok(args.includes("--use-mock-keychain"));
      assert.ok(!args.includes("--blink-settings=scriptEnabled=false"));
      const profile = args.find((arg) => arg.startsWith("--user-data-dir=")).slice("--user-data-dir=".length);
      const workDir = path.dirname(fileURLToPath(args.find((arg) => arg.startsWith("file:"))));
      assert.equal(path.dirname(profile), workDir);
      assert.ok(!fs.existsSync(workDir), "Temporary HTML and profile should be removed on failure");
      profiles.add(profile);
    }
    assert.equal(profiles.size, 2);
    await t.test("only a verified new PNG survives a Chrome teardown watchdog failure", async () => {
      const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAFAAAABQCAIAAAABc2X6AAAAKklEQVR4nO3BAQ0AAADCoPdPbQ43oAAAAAAAAAAAAAAAAAAAAAAAAODXAEtQAAGPJpE5AAAAAElFTkSuQmCC", "base64");
      fs.writeFileSync(chrome, `#!/bin/sh
for arg in "$@"; do
  case "$arg" in --screenshot=*) dest="\${arg#--screenshot=}" ;; esac
done
cp "$0.png" "$dest"
printf '%s bytes written to file %s\\n' "$(wc -c < "$dest" | tr -d ' ')" "$dest" >&2
cat "$0.error" >&2
exit 2
`);
      fs.writeFileSync(chrome + ".png", image);
      fs.writeFileSync(chrome + ".error", "Unexpected error");
      await assert.rejects(rasterizeSvgToPng(svg, png, 80, 80), { code: 2 });
      fs.writeFileSync(chrome + ".error", "Teardown watchdog expired; recording dump and terminating.");
      await assert.rejects(rasterizeSvgToPng(svg, png, 80, 64), /未生成有效/);
      fs.writeFileSync(chrome + ".png", image.subarray(0, -12));
      await assert.rejects(rasterizeSvgToPng(svg, png, 80, 80), { code: 2 });
      assert.equal(fs.readFileSync(png, "utf8"), "previous export");
      fs.writeFileSync(chrome + ".png", image);
      await rasterizeSvgToPng(svg, png, 80, 80);
      assert.deepEqual(fs.readFileSync(png), image);
    });
  } finally {
    if (previousChrome === undefined) delete process.env.CRAFT_FLOW_CHROME_PATH;
    else process.env.CRAFT_FLOW_CHROME_PATH = previousChrome;
    fs.rmSync(root, { recursive: true, force: true });
  }
});
