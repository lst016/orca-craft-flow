// The production HTML runs in a network-blocked, offline page. Only the
// host bridge is replaced. No SDK, browser account or file download is used.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {STUDIO_MODULES} from "../src/engines/registry.mjs";

if (process.argv[2] === "--fixture") {
  process.stdout.write("(" + fixture.toString() + ")(" + JSON.stringify(STUDIO_MODULES) + ")");
} else {
  const {test} = await import("node:test");
  test("Offline built UI → long Flow queue, pause, reopen, manual review and single import", t => {
    const result = spawnSync("python3", ["scripts/verify-flow-queue.py", "--if-available"], {
      cwd:fileURLToPath(new URL("../", import.meta.url)), encoding:"utf8", timeout:90_000,
      env:{...process.env, CRAFT_FLOW_TEST_NODE:process.execPath}
    });
    if (result.error?.code === "ENOENT" || result.status === 77)
      return t.skip(result.stderr?.trim() || "Python 3 is not installed");
    if (result.error) throw result.error;
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });
}

function fixture(modules) {
  const project = {id:"local-queue", title:"Before", canvasWidth:640, canvasHeight:360,
    mode:"extract", layers:[], latestExports:[], rev:1};
  const linkId = "mac-test";
  const flow = {mac:"ready", connected:true, direct:true, linkId, title:"Lake", images:0, videos:0};
  const q = window.queueFixture = {
    project, calls:[], errors:[], mode:"image", stage:"queued", submitted:false, busy:0,
    items:[], reviews:0, expires:Date.now()+1_800_000, reviewUntil:Date.now()+7*86_400_000
  };
  const error = (errorCode, text=errorCode) => ({isError:true, structuredContent:{errorCode},
    content:[{type:"text", text}]});
  const track = stage => ({tracking:true, stage, linkId, mode:q.mode, expires:q.expires, reviewUntil:q.reviewUntil});
  const imported = () => ({project:{...project, title:"Imported", rev:2}});
  const interrupted = () => error("FLOW_RECOVER", "[FLOW_RECOVER] 无法确认导入结果");
  const unexpected = message => {
    q.errors.push(message);
    throw new Error(message);
  };
  window.__CRAFT_FLOW_MOCK__ = {
    locale:navigator.language, theme:innerWidth < 600 ? "dark" : "light", capabilities:{message:false},
    async callServerTool(name, args={}) {
      if (name==="studio_bootstrap") return {modules, activeProject:project, apiStatus:{configured:false, source:"none"}};
      if (name==="studio_google_account") return {state:"not_configured"};
      if (name==="studio_check_rev") return {changed:false};
      if (name!=="studio_google_flow") return unexpected(name);
      const {action} = args;
      q.calls.push(action);
      const keys = Object.keys(args).sort().join();
      if (action==="macEndRecovery" && keys==="action,linkId" && args.linkId===linkId && q.submitted) {
        q.submitted = false;
        return {ended:true};
      }
      if (args.projectId!==project.id) return unexpected("Lost project in " + action);
      if (action==="status") return !q.submitted ? flow : {
        connected:false, mac:"ready", linkId, canTrack:!q.attempted && Date.now()<q.expires,
        expires:q.expires, reviewUntil:q.reviewUntil, attempted:q.attempted,
        recovery:{mode:q.mode, uncertain:!!q.uncertain, otherProject:!!q.other}
      };
      if (action==="image" && q.localImage && args.dataUrl===q.localImage) return imported();
      if (args.mode!==q.mode || args.linkId!==linkId)
        return unexpected("Lost binding in " + action);
      if (action==="quote") return {...flow, credits:0, details:"Sample", quoteId:"single-use"};
      if (action==="generate") {
        if (q.submitted || args.trackInPanel!==true || args.credits!==0 || args.quoteId!=="single-use")
          return unexpected("Duplicate or invalid submission");
        q.submitted = true;
        q.expires = Date.now()+1_800_000;
        return track("waiting");
      }
      if (!q.submitted || q.other || Date.now()>=q.reviewUntil) return unexpected("Invalid receipt");
      if (action==="macCollect") {
        const item = q.items.find(i=>i.index===args.mediaIndex);
        if (keys!=="action,linkId,mediaIndex,mediaTitle,mode,projectId,taskId" ||
            !q.taskId || q.taskId!==args.taskId || !item || item.title!==args.mediaTitle)
          return unexpected("Wrong selection or stale review");
        q.collected = item.index;
        q.attempted = true;
        q.taskId = undefined;
        return q.failCollect ? interrupted() : imported();
      }
      if (keys!=="action,linkId,mode,projectId")
        return unexpected("Unexpected continuation payload");
      if (action==="macOpenOriginal") return {opened:true};
      if (action==="macReview") {
        q.taskId = q.items.length ? "review-" + ++q.reviews : "";
        if (q.reviewError) return error(q.reviewError, "[FLOW_UNKNOWN] 暂时无法查找");
        return {review:{title:flow.title, items:q.items, taskId:q.taskId, pending:!!q.pending,
          attempted:!!q.attempted, needsOpen:q.needsOpen, blocked:q.blocked}};
      }
      if (q.attempted || Date.now()>=q.expires) return unexpected("Unexpected automatic action");
      if (action==="macTrack") {
        if (q.checkError) return error(q.checkError);
        if (q.busy>0) { q.busy--; return error("FLOW_TRACK_BUSY"); }
        if (q.hold) await new Promise(resolve=>{q.release=resolve;});
        const result = track(q.stage);
        if (q.stage==="rendering") result.percent = q.percent ?? 94;
        if (q.stale) result.linkId = "mac-replaced";
        return result;
      }
      if (action==="macImport" && q.stage==="ready") {
        if (q.conflict) return error("FLOW_CONFLICT", "[FLOW_CONFLICT] 本地工程存在未保存的修改");
        q.attempted = true;
        if (q.lostReceipt) q.submitted = false;
        return q.failImport ? interrupted() : imported();
      }
      return unexpected(action);
    }
  };
}
