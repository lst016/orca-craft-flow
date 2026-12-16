// Only the host bridge is replaced. The built panel runs offline, without
// access to Google, user profiles, the system clipboard or real account data.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {STUDIO_MODULES} from "../src/engines/registry.mjs";

if (process.argv[2] === "--fixture") {
  process.stdout.write("(" + fixture.toString() + ")(" + JSON.stringify(STUDIO_MODULES) + ")");
} else {
  const {test} = await import("node:test");
  test("Offline built UI → desktop onboarding, switch Flow accounts, revoke quotes and preserve pending results", t => {
    const result = spawnSync("python3", ["scripts/verify-flow-accounts.py", "--if-available"], {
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
  const project = {id:"local-studio", title:"创作练习", canvasWidth:720, canvasHeight:480,
    mode:"extract", layers:[], latestExports:[], rev:1};
  const q = window.accountFixture = {
    calls:[], errors:[], active:0, taskId:"", revision:0, choices:[], expires:Date.now()+1_800_000,
    accounts:[
      {email:"river.lan@example.com", credits:0, title:"蓝色纸船", available:true, remembered:true},
      {email:"studio.mori@example.com", credits:25050, title:"山间漫游", available:true, remembered:true},
      {email:"mina@example.com", title:"旧时光", available:false, remembered:true}
    ]
  };
  const connected = () => {
    const a = q.accounts[q.active];
    if (!a) return {connected:false, mac:"ready"};
    return {connected:true, direct:true, mac:"ready", linkId:"mac-" + q.active, title:a.title,
      images:0, videos:0, accountRequired:q.unverified,
      account:q.unverified ? undefined : {email:a.email, credits:a.credits}};
  };
  function list() {
    q.revision++;
    q.choices = q.accounts.map((a,i)=>({...a,current:i===q.active,
      accountId:"41d08e4d-31a8-44d9-bcab-" + String(10*q.revision+i).padStart(12,"0")}));
    const accounts = q.choices.map(({email,title,credits,...row})=>row.available ?
      {...row,email,title,credits} : {...row,email:"m…a@example.com"});
    accounts.sort((a,b)=>Number(b.current)-Number(a.current));
    if (q.duplicate) accounts.push(accounts[0]);
    return {accounts,incomplete:q.incomplete};
  }
  const unexpected = text => {
    q.errors.push(text);
    throw new Error(text);
  };
  window.__CRAFT_FLOW_MOCK__ = {
    locale:navigator.language, theme:innerWidth<600?"dark":"light", capabilities:{message:false},
    async callServerTool(name,args={}) {
      if (name==="studio_bootstrap") return {modules,activeProject:project,apiStatus:{configured:false,source:"none"}};
      if (name==="studio_google_account") return {state:"not_configured"};
      if (name==="studio_check_rev") return {changed:false};
      if (name!=="studio_google_flow") return unexpected(name);
      const {action,linkId,projectId,accountId,taskId}=args;
      q.calls.push(action);
      if (action==="macStart" && q.desktop==="windows" && q.active===-1 && !q.taskId) {
        q.taskId="900df9cc-68be-465b-8766-dde4c5b774b4";
        return {taskId:q.taskId,stage:"opening"};
      }
      if (["macPoll","macStop","macContinue","macSelect"].includes(action)) {
        if (!taskId || taskId!==q.taskId) return unexpected("Wrong login task");
        if (action==="macStop") {q.taskId="";return {stopped:true};}
        if (action==="macContinue") {
          q.taskId="34e855e9-0abf-4783-a276-b7fdf237978d";
          return {taskId:q.taskId,stage:"waiting"};
        }
        if (action==="macSelect") q.next=1;
        if (q.next==null) return {taskId,stage:"waiting"};
        q.taskId="";
        q.active=q.next;
        q.accounts[q.active].available=true;
        return connected();
      }
      if (action==="disconnect" && linkId===connected().linkId) {
        q.active=-1;
        return connected();
      }
      if (projectId!==project.id) return unexpected("Lost local project in "+action);
      if (action==="status" && q.taskId) return {mac:"ready",connected:false,
        paused:{taskId:q.taskId,switching:true,remembered:q.next!=null,created:false}};
      if (action==="status") {
        // Only status specifies the adapter. Follow-up steps and quotes
        // intentionally omit it to catch accidental Mac-only fallbacks.
        const result=q.support ? {connected:false,mac:q.support} : q.recovery ? {
          connected:false,mac:"ready",linkId:"mac-0",canTrack:true,expires:q.expires,
          reviewUntil:Date.now()+7*86_400_000,recovery:{mode:"image",uncertain:false,otherProject:false}
        } : connected();
        return {...result,desktop:q.desktop};
      }
      if (linkId!==connected().linkId) return unexpected("Stale project in "+action);
      if (action==="macTrack" && q.recovery) return {
        tracking:true,linkId,mode:"image",stage:"queued",expires:q.expires
      };
      if (q.recovery) return unexpected("Action during recovery: "+action);
      if (action==="quote" && q.manualCommand && args.prompt===q.draft)
        throw new Error("[FLOW_DIRECT_"+args.mode.toUpperCase()+"] Choose a command");
      if (action==="quote" && !q.unverified && args.prompt===q.draft) return {
        ...connected(),credits:args.mode==="video"?8:0,details:"16:9",quoteId:"approval-"+q.active
      };
      // The choice is a short-lived opaque ID. No Gmail address, credits,
      // account slot, prompt or previous quote should be sent back to the host.
      if (Object.keys(args).some(k=>!["action","linkId","projectId","accountId"].includes(k)))
        return unexpected("Unexpected payload in "+action);
      if (action===q.hold) await new Promise(resolve=>{q.release=resolve;});
      if (action===q.fail) return {isError:true,content:[{type:"text",text:"Account check failed"}]};
      if (action==="macAccounts") return list();
      if (action==="macAddAccount") {
        q.taskId="50cfb9cc-68be-465b-8766-dde4c5b774b4";
        q.next=null;
        return {taskId:q.taskId,stage:"opening"};
      }
      const index=q.choices.findIndex(item=>item.accountId===accountId);
      if (index<0 || index===q.active) return unexpected("Invalid selection in "+action);
      if (action==="macForgetAccount") {
        q.accounts.splice(index,1);
        if (q.active>index) q.active--;
        return list();
      }
      if (action==="macSwitch") {
        if (!q.choices[index].available) {
          q.taskId="8850c9fe-bf66-48f4-8b2c-c461fc2574a4";
          q.next=index;
          return {taskId:q.taskId,stage:"opening"};
        }
        q.active=index;
        q.unverified=false;
        return connected();
      }
      return unexpected(action);
    }
  };
}
