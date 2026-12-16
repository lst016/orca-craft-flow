import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");

fs.mkdirSync(DIST, { recursive: true });

// 1. Bundle MCP server into a standalone CommonJS file (zero runtime node_modules needed)
await esbuild.build({
  entryPoints: [path.join(ROOT, "src", "server.mjs")],
  outfile: path.join(DIST, "server.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  sourcemap: false,
  minify: false,
  logLevel: "info",
});

// 2. Bundle MCP App UI into a single self-contained HTML file (CSP compliant)
const uiEntry = fs.existsSync(path.join(ROOT, "src", "ui", "app.ts"))
  ? path.join(ROOT, "src", "ui", "app.ts")
  : path.join(ROOT, "src", "ui", "app.js");

const uiBuild = await esbuild.build({
  entryPoints: [uiEntry],
  bundle: true,
  write: false,
  platform: "browser",
  format: "iife",
  target: "es2022",
  minify: false,
  logLevel: "info",
});

const jsBundle = uiBuild.outputFiles[0].text.replace(/<\/script>/gi, "<\\/script>");
const cssText = fs
  .readFileSync(path.join(ROOT, "src", "ui", "styles.css"), "utf8")
  .replace(/<\/style>/gi, "<\\/style>");
const htmlShell = fs.readFileSync(path.join(ROOT, "src", "ui", "index.html"), "utf8");

const singleHtml = htmlShell
  .replace("/* __CRAFT_FLOW_CSS__ */", () => cssText)
  .replace("/* __CRAFT_FLOW_JS__ */", () => jsBundle);

const outHtmlPath = path.join(DIST, "app.html");
fs.writeFileSync(outHtmlPath, singleHtml, "utf8");

// 3. Copy built-in official Flow Packs & Plaza registry into dist/
const srcWorkflows = path.join(ROOT, "src", "workflows");
const dstWorkflows = path.join(DIST, "workflows");
if (fs.existsSync(srcWorkflows)) {
  fs.rmSync(dstWorkflows, { recursive: true, force: true });
  fs.cpSync(srcWorkflows, dstWorkflows, { recursive: true });
}

const srcPlaza = path.join(ROOT, "src", "plaza");
const dstPlaza = path.join(DIST, "plaza");
if (fs.existsSync(srcPlaza)) {
  fs.rmSync(dstPlaza, { recursive: true, force: true });
  fs.cpSync(srcPlaza, dstPlaza, { recursive: true });
}

// 4. Orca sidebar panel: same UI bundle, but talks to the plugin worker instead of MCP Apps.
const orcaEntry = path.join(ROOT, "src", "orca", "panel-entry.ts");
if (fs.existsSync(orcaEntry)) {
  const orcaDist = path.join(DIST, "orca");
  fs.mkdirSync(orcaDist, { recursive: true });
  const orcaBuild = await esbuild.build({
    entryPoints: [orcaEntry],
    bundle: true,
    write: false,
    platform: "browser",
    format: "iife",
    target: "es2022",
    minify: false,
    logLevel: "info",
  });
  fs.writeFileSync(path.join(orcaDist, "panel.js"), orcaBuild.outputFiles[0].text, "utf8");
  fs.writeFileSync(path.join(orcaDist, "panel.css"), fs.readFileSync(path.join(ROOT, "src", "ui", "styles.css"), "utf8"), "utf8");
  fs.writeFileSync(
    path.join(orcaDist, "panel.html"),
    htmlShell
      .replace("<style>/* __CRAFT_FLOW_CSS__ */</style>", '<link rel="stylesheet" href="panel.css" />')
      .replace("<script>/* __CRAFT_FLOW_JS__ */</script>", '<script src="panel.js"></script>'),
    "utf8"
  );
}

const serverKb = (fs.statSync(path.join(DIST, "server.cjs")).size / 1024).toFixed(1);
const htmlKb = (fs.statSync(outHtmlPath).size / 1024).toFixed(1);
console.log(`[craft-flow build] dist/server.cjs (${serverKb} KB) | dist/app.html (${htmlKb} KB) | dist/workflows + dist/plaza copied`);
