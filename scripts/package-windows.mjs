// Run on the build host after building the app and the two Windows helpers.
// End users only extract the single craft-flow directory. No shell installer.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const args=process.argv.slice(2);
const verifyOnly=args[0]==="--verify";
if (args.length !== (verifyOnly ? 2 : 1) || !args.at(-1) || args.at(-1).startsWith("--")) {
  throw new Error("Usage: node scripts/package-windows.mjs OUTDIR | --verify ZIP");
}
const dest=path.resolve(args.at(-1));
const env={PATH:process.env.PATH,TZ:"UTC",LC_ALL:"C",COPYFILE_DISABLE:"1"};
const run=(command,params,opts={})=>execFileSync(command,params,{
  cwd:root,env,encoding:"utf8",maxBuffer:16*1024*1024,timeout:30_000,stdio:"pipe",...opts
});

// Share the release allowlist, never copy a whole dist directory.
const files=new Map(run("bash",["scripts/package-membership.sh","--files"]).trim().split("\n").map(line=>{
  const [name,source=name]=line.split(" ");
  return [name,source==="docs/FLOW_QUICKSTART.md" ? "docs/WINDOWS_QUICKSTART.md" : source];
}));
for (const name of ["dist/windows/flow-ui.exe","dist/windows/flow-media.exe","docs/WINDOWS_VERIFY.md"]) files.set(name,name);
files.set("verify-windows.ps1","scripts/verify-windows.ps1");
const entries=Array.from(files.keys(),name=>"craft-flow/"+name);
const version=JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8")).version;
assert.match(version,/^\d+\.\d+\.\d+$/);
const archive=verifyOnly ? dest : path.join(dest,"Craft-Flow-"+version+"-Windows-x64-preview.zip");

function checkPE(data,name) {
  // Validate the AMD64 PE32+ headers on the build host. Do not try to
  // execute these files here, Windows has its own runtime self-test.
  const offset=data.length>=64 ? data.readUInt32LE(0x3c) : 0;
  const coff=offset+4;
  const ok=data.subarray(0,2).toString()==="MZ" && offset>=64 && coff+22<=data.length &&
    data.readUInt32LE(offset)===0x4550 && data.readUInt16LE(coff)===0x8664 &&
    data.readUInt16LE(coff+2)>0 && (data.readUInt16LE(coff+18)&0x2002)===2 &&
    data.readUInt16LE(coff+16)>=112 && data.readUInt16LE(coff+20)===0x20b &&
    coff+20+data.readUInt16LE(coff+16)+40*data.readUInt16LE(coff+2)<=data.length;
  assert.ok(ok,"Expected a Windows x64 executable in "+name);
}

function releaseBytes(name,source) {
  for (const input of [name,source]) {
    assert.ok(input.split("/").every(part=>/^[a-z0-9_-][a-z0-9_.-]*$/i.test(part)), "Invalid release path");
  }
  let file=root;
  for (const part of source.split("/")) {
    file=path.join(file,part);
    assert.ok(!fs.lstatSync(file).isSymbolicLink(),"Refusing a symlink in "+source);
  }
  const stat=fs.statSync(file);
  assert.ok(stat.isFile() && stat.size>0 && stat.size<=16*1024*1024,"Invalid release input "+source);
  const data=fs.readFileSync(file);
  const text=data.toString("utf8");
  const privateInfo=/(?:\/Users\/[^/\s]+\/|[a-z]:[\\/]Users[\\/][^\\/\s]+[\\/]|[\w.+-]+@(?:gmail|googlemail)\.com\b|[\w-]+\.apps\.googleusercontent\.com\b|-----BEGIN (?:\w+ )?PRIVATE KEY-----|https:\/\/flow\.google\.com\/(?:u\/\d+\/)?project\/[\da-f-]{36})/i;
  assert.ok(!privateInfo.test(text) && (!name.endsWith(".exe") || !privateInfo.test(data.toString("utf16le"))),
    "Review local or private content in "+source);
  if (name.endsWith(".exe")) checkPE(data,name);
  // The repository keeps both guides in docs/. The ZIP promotes the quick
  // start to the root and supplies a plain-text copy for File Explorer.
  if (source==="docs/WINDOWS_QUICKSTART.md") {
    const guide=text.replace(/^(# Craft Flow · Windows x64 预览版 )\d+\.\d+\.\d+$/m, (_,title)=>title+version)
      .replaceAll("](./WINDOWS_VERIFY.md)","](docs/WINDOWS_VERIFY.md)");
    return Buffer.from(name==="00-START-HERE.txt" ? guide.replaceAll("`","") : guide);
  }
  if (name==="docs/WINDOWS_VERIFY.md") {
    return Buffer.from(text.replaceAll("](./WINDOWS_QUICKSTART.md)","](../README.md)"));
  }
  if (name==="plugin.json") {
    const manifest=JSON.parse(text);
    assert.equal(manifest.name,"craft-flow");
    assert.equal(manifest.version,version);
    manifest.displayName="Craft Flow (Windows Preview)";
    manifest.description="Windows x64 preview for Antigravity. Use Google Flow credits in regular Chrome with Windows UI Automation. No extra extension or API key for this workflow. Native helpers are unsigned. First sign-in, spending and automatic imports still need testing. Independent plugin.";
    return Buffer.from(JSON.stringify(manifest,null,2)+"\n");
  }
  if (name==="skills/craft-flow/SKILL.md") {
    // Retain the common studio instructions and adapt only the platform notes.
    const skill=text.replace(/## Google Flow membership[\s\S]*?(?=\*\*Sign in to Flow with Google\*\*)/,
      "## Google Flow membership\n\nWindows x64 preview. First sign-in, spending and automatic imports still need testing. Open the Google Flow panel in Craft Flow. "+
      "The Windows helper uses UI Automation with the visible controls in regular Chrome. Keep Chrome and Antigravity at standard privileges. "+
      "Leave sign-in, verification, welcome prompts, permissions, new project creation and spending to the user. "+
      "Never assume a balance or that a request succeeded. If verification fails, stop and offer manual import.\n\n")
      .replaceAll("This Mac","This PC")
      .replace("project and Downloads first","project and chosen download folder first")
      .replace("new filenames in Downloads","new filenames in the chosen download folder")
      .replace(/^- \*\*Flow Music\*\* [\s\S]*?(?=^- \*\*Lyria API\*\* )/m,
        "- **Flow Music** uses separate music credits without an API key. On Windows,\n"+
        "  choose **Open Flow Music**. Let the user sign in, handle any Google One\n"+
        "  prompts, generate on the website and download the track. In Audio Studio,\n"+
        "  choose **Import audio** for a local MP3 or WAV up to 64 MiB. Never call\n"+
        "  the app-only `studio_flow_music` from chat.\n");
    assert.ok(skill.includes("Windows x64 preview") && !/\bMac(?:OS)?\b/i.test(skill),"Review Windows skill instructions");
    return Buffer.from(skill);
  }
  return data;
}

function validateServer(folder,home) {
  const file=name=>fs.readFileSync(path.join(folder,name),"utf8");
  const config=JSON.parse(file("mcp_config.json"));
  const service=config.mcpServers.studio;
  assert.deepEqual(Object.keys(config.mcpServers),["studio"]);
  assert.equal(service.command,"node");
  assert.deepEqual(service.args,["${PLUGIN_ROOT}/dist/server.cjs","--data-dir=${PLUGIN_DATA}"]);
  assert.deepEqual(service.env,{NODE_USE_ENV_PROXY:"1"});
  const ui=file("dist/app.html");
  const server=file("dist/server.cjs");
  assert.ok(Buffer.byteLength(ui)<=10*1024*1024);
  assert.ok(ui.includes("data-flow-windows-preview") && server.includes("flow-ui.exe") &&
    server.includes("flow-media.exe"),"Rebuild the Windows client and panel before packaging");
  const options={...env,HOME:home,USERPROFILE:home,TMPDIR:home,XDG_CONFIG_HOME:path.join(home,"config"),XDG_DATA_HOME:path.join(home,"data")};
  const data=path.join(home,".gemini/antigravity/plugin_data/craft-flow");
  const request=[
    {id:1,method:"initialize",params:{protocolVersion:"2024-11-05",capabilities:{},clientInfo:{name:"craft-flow-windows-package-check",version:"1"}}},
    {method:"notifications/initialized",params:{}},
    {id:2,method:"tools/list",params:{}},
    {id:3,method:"resources/read",params:{uri:"ui://craft-flow/app.html"}}
  ];
  const input=request.map(m=>JSON.stringify({jsonrpc:"2.0",...m})).join("\n")+"\n";
  const output=run(process.execPath,[path.join(folder,"dist/server.cjs"),"--data-dir="+data],{
    input,cwd:folder,env:{...options,...service.env,PLUGIN_ROOT:folder,PLUGIN_DATA:data,PATH:"/usr/bin:/bin"}
  });
  const responses=output.trim().split("\n").map(line=>JSON.parse(line));
  const result=id=>responses.find(r=>r.id===id)?.result;
  assert.equal(result(1)?.serverInfo?.version,version,"Rebuild dist for this release");
  const flow=result(2)?.tools?.find(tool=>tool.name==="studio_google_flow");
  const actions=flow?.inputSchema?.properties?.action?.enum;
  for (const action of ["macStart","macAccounts","macSwitch","quote","generate","macTrack","macImport","macReview"]) {
    assert.ok(actions?.includes(action),"Missing Google Flow action "+action);
  }
  assert.ok(result(3)?.contents?.[0]?.text===ui,"MCP App HTML mismatch");
  return options;
}

function verify(zip,expected) {
  assert.equal(run("unzip",["-Z1",zip]),entries.join("\n")+"\n","Unexpected ZIP contents");
  assert.ok(!/^[ld]/m.test(run("unzip",["-Z","-l",zip])),"Expected regular files");
  run("unzip",["-tq",zip]);
  const home=fs.mkdtempSync(path.join(os.tmpdir(),"craft-flow-windows-"));
  try {
    const folder=path.join(home,".gemini/config/plugins/craft-flow");
    for (const [name,bytes] of expected) {
      const content=run("unzip",["-p",zip,"craft-flow/"+name],{encoding:"buffer"});
      assert.ok(content.equals(bytes),"Release mismatch in "+name);
      const target=path.join(folder,name);
      fs.mkdirSync(path.dirname(target),{recursive:true});
      fs.writeFileSync(target,content,{flag:"wx"});
    }
    const isolated=validateServer(folder,home);
    const agy=params=>run("agy",["plugin",...params],{cwd:home,env:isolated});
    try {
      for (const input of [zip,folder]) agy(["validate",input,"--strict"]);
      assert.match(agy(["list"]),/- craft-flow \(enabled,/);
      console.error("Antigravity CLI strict validation and isolated discovery passed");
    } catch (error) {
      if (error.code!=="ENOENT") throw error;
      console.error("Antigravity CLI unavailable, skipped CLI validation");
    }
    console.error("Craft Flow "+version+" · "+expected.size+" files · isolated "+process.platform+" MCP startup and UI checks passed. Windows runtime verification pending.");
  } finally {
    fs.rmSync(home,{recursive:true,force:true});
  }
}

const expected=new Map(Array.from(files,([name,source])=>[name,releaseBytes(name,source)]));
if (verifyOnly) {
  verify(archive,expected);
} else {
  fs.mkdirSync(dest,{recursive:true});
  const tmp=fs.mkdtempSync(path.join(dest,".craft-flow-win-"));
  try {
    for (const [name,bytes] of expected) {
      const target=path.join(tmp,"craft-flow",name);
      fs.mkdirSync(path.dirname(target),{recursive:true});
      fs.writeFileSync(target,bytes,{flag:"wx"});
      fs.chmodSync(target,0o644);
      fs.utimesSync(target,946684800,946684800);
    }
    const zip=path.join(tmp,"preview.zip");
    run("zip",["-X","-q",zip,"-@"],{cwd:tmp,input:entries.join("\n")+"\n"});
    verify(zip,expected);
    fs.renameSync(zip,archive);
  } finally { fs.rmSync(tmp,{recursive:true,force:true}); }
}
console.log(archive);
