import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createMacFlow } from "../src/engines/flow-mac.mjs";
import { macReceipt } from "../src/engines/flow-receipt.mjs";
import { watchFlowOriginal } from "../src/engines/flow-download.mjs";

const projectId = "private-local-project";
const ref = {title:"Private lake", url:"https://flow.google.com/project/12345678-1234-4123-8123-123456789abc"};
const before = [{mode:"image",title:"Blue boat"}, {mode:"video",title:"Old lake"}];
const problem = macCode => Object.assign(new Error(macCode), {macCode});
const reviewLifetime = 7*24*60*60_000;

function fixture(t, mode = "video", fileCase) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-resume-"));
  t.after(() => fs.rmSync(dir, {force:true,recursive:true}));
  const file = path.join(dir, "flow-pending.json");
  const result = {mode, title:fileCase?.title ?? "Green boat"};
  const after = [result, ...before];
  const events = [], progress = [];
  const state = {
    now:1_700_000_000_000, ref, items:before, pending:0, writes:0, failAfter:Infinity,
    submit:() => ({submitted:true, items:before}), waits:[], download:true,
  };
  const store = () => macReceipt(dir, (target, data, permissions) => {
    if (++state.writes > state.failAfter) throw new Error("Disk unavailable");
    fs.writeFileSync(target, JSON.stringify(data), {mode:permissions});
  });
  const read = () => store().readForReview(state.now);
  const run = async q => {
    events.push(q.op);
    switch (q.op) {
      case "support": return {mac:"ready"};
      case "find":
        state.findUrl=q.url;
        if(state.missing)return {missing:true};
        return {ref:state.ref,items:state.items,pending:state.pending};
      case "show":
        state.shown=q.target;
        return {shown:true};
      case "connect":
      case "status": return {ref:state.ref,items:state.items,pending:state.pending};
      case "quote": return {credits:mode==="video"?8:0,details:"one",settings:["16:9"]};
      case "submit":
        state.atSubmit = read();
        state.baseline = q.before;
        return state.submit();
      case "wait":
        if (q.onlyPending) assert.ok(!("prompt" in q));
        if (!state.waits.length) throw new Error("Tracking interrupted");
        if (state.waits[0] instanceof Error) throw state.waits.shift();
        return state.waits.shift();
      case "download":
        state.atDownload=read();
        state.downloadItems=q.expectedItems;
        if(state.holdDownload)await state.holdDownload();
        if(fileCase){
          await new Promise(resolve=>setTimeout(resolve,80));
          fs.writeFileSync(path.join(dir,fileCase.name),"original");
        }
        return {downloaded:state.download};
      case "wakeQueue":
        state.atWake=read();
        assert.deepEqual(q.before,before);
        assert.equal(q.ref,state.ref);
        assert.ok(!("prompt" in q));
        if (state.wakes?.[0] instanceof Error) throw state.wakes.shift();
        return state.wakes?.shift() ?? {raised:true};
      default: throw new Error("Unexpected action " + q.op);
    }
  };
  const watch = (title, target, {mode:kind,tile}) => {
    events.push("watch");
    assert.deepEqual({title,mode:kind},result);
    if(fileCase)return watchFlowOriginal(title,target,{mode:kind,tile,directory:dir,timeout:4000});
    fs.writeFileSync(target, "original");
    return {result:Promise.resolve(), cancel() {}};
  };
  function restart() {
    const service = createMacFlow({receipt:store(), run, watch, now:()=>state.now,
      sleep:async()=>{}, open:async(settings,url,background)=>{
        assert.ok(state.opened,"Unexpected request to open a browser");
        state.opened.push({settings,url,background});
      }});
    const request = args => service.request(args, {
      progress:(_value, _total, text)=>progress.push(text),
      save:async (target,kind) => {
        events.push("save");
        state.atSave=read();
        assert.equal(fs.readFileSync(target,"utf8"),"original");
        if (state.failSave) throw new Error("Import failed");
        return kind;
      },
    });
    return {request, service};
  }
  const {request} = restart();
  const prepare = async () => {
    const {linkId} = await request({action:"macConnect"});
    const args = {linkId, projectId, mode, prompt:"Private test prompt"};
    const {quoteId,credits} = await request({...args,action:"quote"});
    const generate = {...args,action:"generate",quoteId,credits};
    const recover = {action:"macRecover",linkId,projectId,mode};
    return {generate, recover};
  };
  return {file,state,events,progress,after,prepare,request,restart,read};
}

test("A failed initial receipt write blocks submission and consumes the one-use quote", async t => {
  const {state,events,file,prepare,request} = fixture(t);
  const {generate} = await prepare();
  state.failAfter=0;
  await assert.rejects(request(generate),{macCode:"RECEIPT"});
  state.failAfter=Infinity;
  await assert.rejects(request(generate));
  assert.equal(fs.existsSync(file),false);
  assert.deepEqual(events,["connect","quote","status"]);
});

test("A known pre-submit failure clears the receipt without enabling quote replay", async t => {
  for (const macCode of ["PRECHECK","COST","INPUT","CHANGED","DRAFT","PERMISSION"]) {
    const {state,events,file,prepare,request,restart} = fixture(t);
    const {generate} = await prepare();
    state.submit=()=>{throw problem(macCode);};
    await assert.rejects(request(generate),{macCode});
    assert.equal(state.atSubmit.uncertain,true);
    assert.equal(fs.existsSync(file),false);
    assert.equal(restart().service.active(),false);
    await assert.rejects(request(generate));
    assert.equal(events.filter(x=>x==="submit").length,1);
  }
});

test("Timeout, lost acknowledgement and ambiguous clicks survive restart as read-only checks", async t => {
  for (const submit of [()=>{throw new Error("Timeout");}, ()=>{throw problem("UNCERTAIN");},
    ()=>null, ()=>({submitted:true}), ()=>({submitted:false,items:before})]) {
    const {state,events,after,file,prepare,request,restart,read} = fixture(t);
    const {generate,recover} = await prepare();
    state.submit=submit;
    await assert.rejects(request(generate),{code:"FLOW_UNCERTAIN"});
    assert.equal(state.atSubmit.uncertain,true);
    assert.deepEqual(state.baseline,before);
    assert.deepEqual(read(),state.atSubmit);
    const raw = fs.readFileSync(file,"utf8");
    for (const value of [generate.prompt,generate.quoteId,projectId,ref.title,...before.map(i=>i.title)])
      assert.ok(!raw.includes(value));
    const boot = restart();
    assert.equal(boot.service.active(),true);
    const status = await boot.request({action:"status",projectId});
    assert.equal(status.linkId,recover.linkId);
    assert.equal(status.connected,false);
    assert.deepEqual(status.recovery,{mode:"video",uncertain:true,otherProject:false});
    assert.equal((await boot.request({action:"status",projectId:"other"})).recovery.otherProject,true);
    for (const action of ["generate","quote","macConnect","macStart","macForget","disconnect","latest"])
      await assert.rejects(boot.request({...generate,action}),{macCode:"REVIEW"});
    for (const bad of [{mode:"image"},{projectId:"other"},{linkId:"wrong"}])
      await assert.rejects(boot.request({...recover,...bad}),{macCode:"RESUME"});
    assert.deepEqual(events,["connect","quote","status","submit"]);
    state.items=after;
    state.ref={...ref,title:"Other"};
    await assert.rejects(boot.request(recover),{macCode:"RESUME"});
    state.ref={...ref,url:ref.url.replace(/c$/,"e")};
    await assert.rejects(boot.request(recover),{macCode:"CHANGED"});
    state.ref=ref;
    state.pending=1;
    await assert.rejects(boot.request(recover),{macCode:"PENDING"});
    assert.ok(read());
    state.pending=0;
    const restored=await boot.request(recover);
    assert.equal(restored.firstVideo,after[0].title);
    assert.notEqual(restored.linkId,recover.linkId);
    assert.equal(fs.existsSync(file),false);
    assert.equal(restart().service.active(),false);
    await assert.rejects(boot.request(generate));
    await assert.rejects(boot.request(recover));
    assert.equal(events.filter(x=>x==="submit").length,1);
    assert.ok(!events.includes("watch") && !events.includes("download"));
  }
});

test("Explicit end requires the matching recovery ID and never authorizes a second submission", async t => {
  const {events,prepare,request,restart,read} = fixture(t);
  const {generate,recover} = await prepare();
  await assert.rejects(request(generate),{code:"FLOW_RECOVER"});
  const boot = restart();
  assert.equal((await boot.request({action:"status",projectId})).recovery.uncertain,false);
  for (const linkId of [undefined,"stale"]) {
    await assert.rejects(boot.request({action:"macEndRecovery",linkId}),{macCode:"RESUME"});
    assert.ok(read());
  }
  await boot.request({action:"macEndRecovery",linkId:recover.linkId});
  assert.equal(read(),null);
  assert.equal(boot.service.active(),false);
  await assert.rejects(boot.request(generate));
  assert.equal(events.filter(x=>x==="submit").length,1);
});

test("A delayed end from the first job cannot erase a second job on the same connection", async t => {
  const {state,events,prepare,request,read} = fixture(t);
  state.submit=()=>{throw problem("UNCERTAIN");};
  const {generate,recover} = await prepare();
  await assert.rejects(request(generate),{code:"FLOW_UNCERTAIN"});
  const end={action:"macEndRecovery",linkId:recover.linkId};
  await request(end);
  assert.equal(read(),null);
  const {linkId}=await request({action:"status",projectId});
  const {quoteId,credits}=await request({...generate,action:"quote",linkId});
  await assert.rejects(request({...generate,linkId,quoteId,credits}),{code:"FLOW_UNCERTAIN"});
  const second=read();
  assert.equal(second.id,linkId);
  await assert.rejects(request(end),{macCode:"RESUME"});
  assert.deepEqual(read(),second);
  assert.notEqual(second.id,end.linkId);
  assert.equal(events.filter(x=>x==="submit").length,2);
});

test("An already running second service sees the first receipt and cannot submit its prior quote", async t => {
  for (const statusFirst of [false,true]) {
    const {events,prepare,request,restart,read} = fixture(t);
    const {generate} = await prepare();
    const other=restart();
    const {linkId}=await other.request({action:"macConnect"});
    const {quoteId,credits}=await other.request({...generate,linkId,action:"quote"});
    await assert.rejects(request(generate),{code:"FLOW_RECOVER"});
    const saved=read();
    assert.equal(saved.id,generate.linkId);
    const checkStatus=async()=>{
      const status=await other.request({action:"status",projectId});
      assert.equal(status.linkId,saved.id);
      assert.deepEqual(status.recovery,{mode:"video",uncertain:false,otherProject:false});
    };
    if (statusFirst) await checkStatus();
    await assert.rejects(other.request({...generate,linkId,quoteId,credits}),{macCode:"REVIEW",code:"FLOW_REVIEW"});
    await checkStatus();
    assert.deepEqual(read(),saved);
    assert.equal(events.filter(x=>x==="submit").length,1);
  }
});

test("A second service can inspect an in-flight submission but cannot finish or replay it", async t => {
  const {state,events,prepare,request,restart,read}=fixture(t);
  const {generate,recover}=await prepare();
  const other=restart();
  const end={action:"macEndRecovery",linkId:recover.linkId};
  let finish;
  state.submit=()=>new Promise(resolve=>{finish=resolve;});
  const pending=assert.rejects(request(generate),{code:"FLOW_UNCERTAIN"});
  try {
    const status=await other.request({action:"status",projectId});
    assert.equal(status.linkId,recover.linkId);
    assert.equal(status.recovery.uncertain,true);
    for (const action of [end,recover,generate]) {
      await assert.rejects(other.request(action),{macCode:"BUSY"});
    }
    assert.deepEqual(read(),state.atSubmit);
  } finally {
    finish(null);
    await pending;
  }
  await other.request(end);
  assert.equal(read(),null);
  assert.equal(events.filter(x=>x==="submit").length,1);
});

test("While Flow queues an image, report the delay and wait without submitting again", async t => {
  const {state,events,progress,after,prepare,request} = fixture(t,"image");
  const {generate}=await prepare();
  const complete={items:after,pending:0};
  state.waits=[...Array(35).fill({items:before,pending:1,queued:true}),complete,complete];
  assert.equal(await request(generate),"image");
  assert.ok(progress.some(text=>text.includes("排队")));
  assert.equal(events.filter(x=>x==="wakeQueue").length,1);
  assert.equal(events.filter(x=>x==="submit").length,1);
});

test("A deferred visibility check is bounded and only a confirmed deferral permits another check", async t => {
  const deferred={raised:false,deferred:true};
  for (const [wakes,expected] of [
    [[deferred,{raised:true}],2], [Array(12).fill(deferred),6],
    [[{raised:false}],1], [[problem("PAGE")],1], [[{raised:true,deferred:true}],1],
  ]) {
    const {state,events,after,prepare,request} = fixture(t,"image");
    const {generate}=await prepare();
    const complete={items:after,pending:0};
    state.wakes=wakes;
    state.waits=[...Array(60).fill({items:before,pending:1,queued:true}),complete,complete];
    assert.equal(await request(generate),"image");
    assert.equal(events.filter(x=>x==="wakeQueue").length,expected);
    assert.equal(events.filter(x=>x==="submit").length,1);
    assert.equal(events.filter(x=>x==="download").length,1);
  }
});

test("A transient accessibility gap invalidates the last thumbnail and never changes projects", async t => {
  for(const gap of [[problem("PAGE"),problem("CONTROL")],[problem("CHANGED")],Array(4).fill(problem("PAGE"))]){
    const {state,events,after,prepare,request,read} = fixture(t,"image");
    const {generate}=await prepare();
    const complete={items:after,pending:0};
    state.waits=[complete,...gap,complete,complete];
    if(gap.length===2){
      assert.equal(await request(generate),"image");
      assert.equal(events.filter(x=>x==="wait").length,5);
    }else{
      await assert.rejects(request(generate),{code:"FLOW_RECOVER"});
      assert.ok(read());
      assert.ok(!events.includes("download"));
    }
    assert.equal(events.filter(x=>x==="submit").length,1);
    assert.ok(!events.includes("find"));
  }
});

test("A partially loaded library cannot replace the only new image or skip the full baseline", async t => {
  for(const scenario of ["loaded","replaced","incomplete"]){
    const {state,events,after,prepare,request}=fixture(t,"image");
    const {generate}=await prepare();
    const partial={items:[after[0]],pending:0};
    const complete={items:after,pending:0};
    const other={items:[{mode:"image",title:"Different"},...before],pending:0};
    state.waits=scenario==="incomplete" ? [...Array(4).fill(partial),complete,complete] :
      scenario==="replaced" ? [partial,other,other] : [partial,complete,complete];
    if(scenario==="loaded"){
      assert.equal(await request(generate),"image");
      assert.equal(events.filter(x=>x==="wait").length,3);
    }else{
      await assert.rejects(request(generate),{code:"FLOW_RECOVER"});
      assert.ok(!events.includes("download"));
    }
    assert.equal(events.filter(x=>x==="submit").length,1);
  }
});

test("A visible thumbnail at 100 percent is not an original until two complete observations", async t => {
  const {state,events,progress,after,file,prepare,request} = fixture(t,"image");
  const {generate} = await prepare();
  const complete = {items:after,pending:0};
  state.waits = [{items:after,pending:1,percent:19}, complete,
    {items:after,pending:1,percent:100},complete,complete];
  assert.equal(await request(generate),"image");
  assert.ok(progress.some(text=>text.includes("100%")));
  assert.deepEqual(events,["connect","quote","status","submit","wait","wait","wait","wait","wait","watch","download","save"]);
  assert.equal(fs.existsSync(file),false);
  await assert.rejects(request(generate));
});

test("A failed download pins the identified work across restart and rejects a substitute", async t => {
  const {state,events,after,prepare,request,restart,read} = fixture(t);
  const {generate,recover} = await prepare();
  state.waits = [{items:after,pending:0},{items:after,pending:0}];
  state.download=false;
  await assert.rejects(request(generate),{code:"FLOW_RECOVER"});
  assert.ok(read().mediaHash);
  const boot=restart();
  state.items=[{mode:"video",title:"Other work"}, ...before];
  await assert.rejects(boot.request(recover),{macCode:"PENDING"});
  assert.ok(read());
  state.items=after;
  assert.equal((await boot.request(recover)).firstVideo,after[0].title);
  assert.equal(read(),null);
  assert.equal(events.filter(x=>x==="download").length,1);
  assert.equal(events.filter(x=>x==="submit").length,1);
});

test("A failed receipt update blocks resubmission for seven days, including after automatic checks end", async t => {
  const {state,events,prepare,request,restart,read} = fixture(t);
  const {generate,recover} = await prepare();
  state.failAfter=1;
  await assert.rejects(request(generate),{code:"FLOW_RECOVER"});
  assert.equal(read().uncertain,true);
  const boot=restart();
  state.now+=1_799_999;
  await assert.rejects(boot.request(generate),{macCode:"REVIEW"});
  state.now++;
  await assert.rejects(boot.request(recover),{macCode:"RESUME"});
  const status=await boot.request({action:"status",projectId});
  assert.equal(status.recovery.uncertain,true);
  assert.equal(status.expires,state.now);
  assert.equal(status.reviewUntil,state.now-1_800_000+reviewLifetime);
  assert.ok(!status.canTrack);
  assert.equal(boot.service.active(),true);
  state.now=status.reviewUntil-1;
  await assert.rejects(restart().request(generate),{macCode:"REVIEW"});
  state.now++;
  assert.ok(!(await boot.request({action:"status",projectId})).recovery);
  assert.equal(boot.service.active(),false);
  await assert.rejects(boot.request(generate));
  assert.equal(events.filter(x=>x==="submit").length,1);
});

const queued={items:before,pending:1,queued:true};
async function panelJob(t,mode="image"){
  const f=fixture(t,mode);
  const {generate,recover}=await f.prepare();
  const expires=f.state.now+30*60_000;
  const start=await f.request({...generate,trackInPanel:true});
  assert.deepEqual(start,{tracking:true,linkId:recover.linkId,mode,expires,stage:"waiting"});
  assert.equal(f.state.atSubmit.uncertain,true);
  assert.ok(!f.state.atSubmit.tracking);
  assert.equal(f.read().tracking,true);
  assert.equal(f.read().uncertain,false);
  assert.ok(!f.events.includes("wait"));
  return {...f,generate,start,track:{...recover,action:"macTrack"},
    collect:{...recover,action:"macImport"},complete:{items:f.after,pending:0}};
}

async function checkStopped({restart,track,collect,generate,events}){
  const {request}=restart();
  const status=await request({action:"status",projectId});
  assert.equal(status.linkId,track.linkId);
  assert.ok(status.recovery && !status.canTrack);
  const count=events.length;
  await assert.rejects(request(track),{macCode:"RESUME"});
  await assert.rejects(request(collect),{macCode:"RESUME"});
  await assert.rejects(request(generate),{macCode:"REVIEW"});
  assert.equal(events.length,count);
}

test("Panel can follow 25 minutes in queue across restarts without replay or a second wake",async t=>{
  const {request,start,events,track,collect,read,restart,state,after,complete}=await panelJob(t,"video");
  let current=request;
  // Advance only the injected clock. Each round is a separate host request.
  for(let step=1;step<=150;step++){
    state.now+=10_000;
    if([3,7,45,95,150].includes(step)){
      current=restart().request;
      const status=await current({action:"status",projectId});
      assert.equal(status.linkId,start.linkId);
      assert.equal(status.canTrack,true);
      assert.equal(status.expires,start.expires);
      assert.equal(status.reviewUntil,start.expires-30*60_000+reviewLifetime);
      assert.deepEqual(status.recovery,{mode:"video",uncertain:false,otherProject:false});
    }
    state.waits=[queued];
    assert.deepEqual(await current(track),{...start,stage:"queued"});
    assert.equal(state.waits.length,0);
    if(step<6)assert.ok(!events.includes("wakeQueue"));
  }
  assert.equal(state.atWake.woke,true);
  assert.equal(read().woke,true);
  assert.equal(events.filter(x=>x==="wait").length,150);
  for(const percent of [36,100]){
    state.waits=[{items:after,pending:1,percent}];
    assert.deepEqual(await current(track),{...start,stage:"rendering",percent});
    assert.equal(read().candidateHash,undefined);
    await assert.rejects(current(collect),{macCode:"RESUME"});
  }
  state.waits=[complete,complete,complete];
  assert.deepEqual(await current(track),{...start,stage:"ready"});
  assert.equal(state.waits.length,1);
  assert.ok(!events.includes("watch"));
  assert.equal(await current(collect),"video");
  assert.deepEqual(state.downloadItems,after);
  assert.match(state.atDownload.mediaHash,/^[0-9a-f]{64}$/);
  assert.equal(state.atDownload.candidateHash,state.atDownload.mediaHash);
  assert.equal(read(),null);
  await assert.rejects(restart().request(collect),{macCode:"RESUME"});
  assert.deepEqual(events.filter(x=>!["connect","status","wait","find"].includes(x)),
    ["quote","submit","wakeQueue","watch","download","save"]);
});

test("A lost wake acknowledgement cannot authorize another wake after restart",async t=>{
  const {request,track,state,read,events,restart}=await panelJob(t);
  state.now+=60_000;
  state.wakes=[problem("PAGE")];
  state.waits=[queued,queued];
  assert.equal((await request(track)).stage,"waiting");
  assert.equal(read().woke,true);
  state.now+=60_000;
  assert.equal((await restart().request(track)).stage,"queued");
  assert.equal(events.filter(x=>x==="wakeQueue").length,1);
  assert.equal(events.filter(x=>x==="submit").length,1);
});

test("Panel rejects foreign IDs, projects and modes, then rechecks readiness after restart",async t=>{
  const {state,track,collect,request,restart,events,complete}=await panelJob(t);
  state.waits=[complete,complete];
  assert.equal((await request(track)).stage,"ready");
  const count=events.length;
  for(const bad of [{linkId:"mac-11111111-1111-4111-8111-111111111111"},{projectId:"other"},{mode:"video"}]){
    for(const action of [track,collect])await assert.rejects(request({...action,...bad}),{macCode:"RESUME"});
  }
  const next=restart().request;
  assert.equal((await next({action:"status",projectId:"other"})).recovery.otherProject,true);
  await assert.rejects(next(collect),{macCode:"RESUME"});
  assert.equal(events.length,count);
  state.waits=[complete,complete,complete];
  assert.equal((await next(track)).stage,"ready");
  assert.equal(await next(collect),"image");
  await assert.rejects(request(collect),{macCode:"RESUME"});
  assert.equal(events.filter(x=>x==="save").length,1);
});

test("A restarted panel rejects another Flow project even when the local ID matches",async t=>{
  const f=await panelJob(t);
  const {state,restart,track,events}=f;
  state.ref={...ref,title:"Other project"};
  await assert.rejects(restart().request(track),{macCode:"RESUME"});
  state.ref={...ref,url:ref.url.replace(/c$/,"e")};
  await assert.rejects(restart().request(track),{macCode:"CHANGED"});
  state.ref=ref;
  await checkStopped(f);
  assert.ok(!events.includes("wait"));
});

test("A simultaneous panel poll is busy within a service and between services",async t=>{
  const {state,track,collect,request,restart,events}=await panelJob(t);
  let finish;
  state.waits=[new Promise(resolve=>{finish=resolve;})];
  const pending=request(track);
  const other=restart().request;
  try{
    for(const current of [request,other]){
      await assert.rejects(current(track),{code:"FLOW_TRACK_BUSY"});
      await assert.rejects(current(collect),{macCode:"BUSY"});
    }
    assert.equal(events.filter(x=>x==="wait").length,1);
  }finally{
    finish(queued);
    await pending;
  }
  state.waits=[queued];
  assert.equal((await other(track)).stage,"queued");
  assert.equal(events.filter(x=>x==="submit").length,1);
});

test("Panel expiry is absolute, including after a ready state and restart",async t=>{
  const {start,state,request,track,collect,restart,read,complete,events}=await panelJob(t);
  state.now=start.expires-1;
  state.waits=[complete,complete,complete];
  assert.equal((await request(track)).stage,"ready");
  state.now++;
  assert.equal(read().id,start.linkId);
  const count=events.length;
  for(const current of [request,restart().request]){
    const status=await current({action:"status",projectId});
    assert.equal(status.expires,start.expires);
    assert.ok(status.recovery && !status.canTrack);
    await assert.rejects(current(track),{macCode:"RESUME"});
    await assert.rejects(current(collect),{macCode:"RESUME"});
  }
  assert.equal(events.length,count);
  assert.ok(!events.includes("watch"));
});

test("An unrecorded confirmation never becomes a trackable panel job",async t=>{
  const f=fixture(t);
  const {generate,recover}=await f.prepare();
  f.state.failAfter=1;
  await assert.rejects(f.request({...generate,trackInPanel:true}),{code:"FLOW_RECOVER"});
  assert.equal(f.read().uncertain,true);
  await checkStopped({...f,generate,track:{...recover,action:"macTrack"},collect:{...recover,action:"macImport"}});
  assert.equal(f.events.filter(x=>x==="submit").length,1);
});

test("Panel records a wake, first candidate and import attempt before continuing",async t=>{
  for(const step of ["wake","candidate","import"]){
    const {request,track,collect,state,complete,read,events}=await panelJob(t);
    if(step==="wake"){
      state.now+=60_000;
      state.waits=[queued];
    }else{
      state.waits=[complete,complete,complete];
      if(step==="import")assert.equal((await request(track)).stage,"ready");
    }
    state.failAfter=state.writes;
    const previous=read();
    await assert.rejects(request(step==="import"?collect:track),{macCode:"RECEIPT"});
    if(step==="candidate")assert.equal(state.waits.length,2);
    assert.deepEqual(read(),previous);
    assert.ok(!events.some(x=>["wakeQueue","watch","download","save"].includes(x)));
    assert.equal(events.filter(x=>x==="submit").length,1);
  }
});

test("A failed download or save cannot trigger a second automatic panel import",async t=>{
  for(const failSave of [false,true]){
    const f=await panelJob(t);
    const {request,track,collect,state,complete,read,events}=f;
    state.waits=[complete,complete,complete];
    state.download=failSave;
    state.failSave=failSave;
    assert.equal((await request(track)).stage,"ready");
    await assert.rejects(request(collect),{code:"FLOW_RECOVER"});
    assert.ok(state.atDownload.mediaHash);
    assert.equal(read().mediaHash,state.atDownload.mediaHash);
    await checkStopped(f);
    assert.equal(events.filter(x=>x==="download").length,1);
    assert.equal(events.filter(x=>x==="save").length,failSave?1:0);
  }
});

test("Ambiguous or changed originals permanently stop automatic tracking, even after restart",async t=>{
  for(const scenario of ["multiple","wrong-mode","two-pending","changed-tab","replacement","before-download"]){
    const f=await panelJob(t);
    const {state,request,track,collect,events,after,complete,read}=f;
    const replacement={items:[{mode:"image",title:"Replacement"},...before],pending:0};
    let action=track;
    switch(scenario){
      case "multiple": state.waits=[{items:[replacement.items[0],...after],pending:0}];break;
      case "wrong-mode": state.waits=[{items:[{mode:"video",title:"Green boat"},...before],pending:0}];break;
      case "two-pending": state.waits=[{items:before,pending:2}];break;
      case "changed-tab": state.waits=[problem("CHANGED")];break;
      case "replacement": state.waits=[complete,replacement];break;
      case "before-download":
        state.waits=[complete,complete,replacement];
        assert.equal((await request(track)).stage,"ready");
        action=collect;
        break;
    }
    await assert.rejects(request(action),{macCode:scenario==="changed-tab"?"CHANGED":"ITEM"},scenario);
    assert.ok(!read().tracking);
    state.waits=[complete,complete,complete];
    await checkStopped(f);
    assert.ok(!events.includes("watch"));
  }
});

test("A partial or ready candidate survives restart and limits both tracking and manual review",async t=>{
  for(const partial of [true,false]){
    const f=await panelJob(t);
    const {request,state,after,track,complete,restart,read,events}=f;
    state.waits=partial?[{items:[after[0]],pending:0}]:[complete,complete];
    assert.equal((await request(track)).stage,partial?"waiting":"ready");
    const pinned=read().candidateHash;
    assert.match(pinned,/^[0-9a-f]{64}$/);
    assert.equal(read().mediaHash,undefined);
    const alternate={items:[{mode:"image",title:"Replacement"},...before],pending:0};
    state.waits=[alternate,alternate];
    await assert.rejects(restart().request(track),{macCode:"ITEM"});
    assert.equal(read().candidateHash,pinned);
    await checkStopped(f);
    const recover={...track,action:"macRecover"};
    state.items=alternate.items;
    await assert.rejects(restart().request(recover),{macCode:"PENDING"});
    state.items=after;
    assert.equal((await restart().request(recover)).firstImage,after[0].title);
    assert.equal(read(),null);
    assert.ok(!events.includes("watch"));
    assert.equal(events.filter(x=>x==="submit").length,1);
  }
});

test("A matching partial candidate can finish loading in a new service",async t=>{
  const {request,state,after,track,collect,complete,restart,read}=await panelJob(t);
  state.waits=[{items:[after[0]],pending:0}];
  assert.equal((await request(track)).stage,"waiting");
  const pinned=read().candidateHash;
  assert.ok(pinned);
  state.waits=[complete,complete,complete];
  const next=restart().request;
  assert.equal((await next(track)).stage,"ready");
  assert.equal(await next(collect),"image");
  assert.equal(state.atDownload.mediaHash,pinned);
  assert.equal(read(),null);
});

test("A covered, clipped tile survives a long service outage and imports one exact new file",async t=>{
  const f=fixture(t,"image",{title:"Origami sailboat drifting in tid…", name:"Origami_sailboat_drifting_in_tid…_aabbccdd.jpg"});
  const {generate,recover}=await f.prepare();
  await f.request({...generate,trackInPanel:true});
  const track={...recover,action:"macTrack"};
  const collect={...recover,action:"macImport"};
  f.state.waits.push({items:before,queued:true,pending:1});
  assert.equal((await f.request(track)).stage,"queued");
  f.state.now+=24*60_000;
  f.state.items=f.after;
  const complete={items:f.after,pending:0};
  const covered={...complete,deferred:true};
  const resumed=f.restart().request;
  f.state.waits=[covered,complete,covered,complete,complete,complete];
  for(let i=0;i<2;i++){
    const check=await resumed(track);
    assert.ok(check.needsWindow);
    assert.equal(check.stage,"waiting");
    assert.equal(f.read().mediaHash,undefined);
    assert.ok(!f.events.includes("download"));
  }
  assert.equal((await resumed(track)).stage,"ready");
  assert.equal(await resumed(collect),"image");
  assert.equal(f.read(),null);
  for(const action of ["submit","watch","download","save"])assert.equal(f.events.filter(op=>op===action).length,1);
});

test("A punctuation title can resume and import once, including manual recovery of an older pinned receipt",async t=>{
  for(const manual of [false,true]){
    const title="请绘制一幅拿破仑生平的信息图。";
    const f=fixture(t,"image",{title,name:title+"_3463d7ba.jpg"});
    const {generate,recover}=await f.prepare();
    await f.request({...generate,trackInPanel:true});
    f.state.items=f.after;
    const complete={items:f.after,pending:0};
    const track={...recover,action:"macTrack"};
    f.state.waits=[complete,complete,complete,complete,complete];
    assert.equal((await f.request(track)).stage,"ready");
    if(manual){
      // Before 0.4.4 an invalid title could already have been pinned when
      // tracking stopped. Reuse the stored hash, never require a new job.
      const receipt=f.read();
      assert.ok(receipt.candidateHash);
      delete receipt.tracking;
      fs.writeFileSync(f.file,JSON.stringify(receipt));
      f.state.now+=24*60*60_000;
      const next=f.restart().request;
      const inspect={...recover,action:"macReview"};
      const {review}=await next(inspect);
      assert.deepEqual(review.items,[{title,index:0}]);
      assert.equal(await next(choose(inspect,review)),"image");
    }else{
      const next=f.restart().request;
      assert.equal((await next(track)).stage,"ready");
      assert.equal(await next({...recover,action:"macImport"}),"image");
    }
    assert.equal(f.read(),null);
    for(const op of ["submit","download","save"])assert.equal(f.events.filter(v=>v===op).length,1);
  }
});

test("Completed duplicates stop tracking, remain explained after restart and cannot be replaced",async t=>{
  for(const [mode,title] of [["image","Blue boat"],["image","Blue_boat"],["video","Old lake"]]){
    const f=await panelJob(t,mode);
    const {track,request,state,restart,events}=f;
    const inspect={...track,action:"macReview"};
    state.items=[{title,mode},...before];
    state.waits=[{items:state.items,pending:1},{items:state.items,pending:0}];
    assert.equal((await request(track)).stage,"rendering");
    await assert.rejects(request(track),{macCode:"DUPLICATE",code:"FLOW_DUPLICATE"});
    await checkStopped(f);
    state.now+=24*60*60_000;
    const next=restart().request;
    const {review}=await next(inspect);
    assert.equal(review.blocked,"duplicate");
    assert.deepEqual(review.items,[]);
    assert.equal(review.taskId,"");
    state.items=[{title:"Different result",mode},...before];
    assert.deepEqual((await next(inspect)).review.items,[]);
    assert.equal(events.filter(v=>v==="submit").length,1);
    assert.ok(!events.includes("watch") && !events.includes("download"));
  }
});

test("Only extra copies count as collisions and unsupported names have their own recovery hint",async t=>{
  const f=fixture(t,"image");
  const originals=[before[0],...before];
  f.state.items=originals;
  f.state.submit=()=>({submitted:true,items:originals});
  const {generate,recover}=await f.prepare();
  await f.request({...generate,trackInPanel:true});
  const inspect={...recover,action:"macReview"};
  assert.equal((await f.request(inspect)).review.blocked,undefined);
  f.state.items=[{mode:"image",title:"Moon/sun"},...originals];
  assert.equal((await f.request(inspect)).review.blocked,"filename");
  f.state.items=[{mode:"video",title:"Blue boat"},...originals];
  assert.equal((await f.request(inspect)).review.blocked,undefined);
  f.state.items=[before[0],...originals];
  assert.equal((await f.request(inspect)).review.blocked,"duplicate");
});

async function lateJob(t,mode="image"){
  const f=await panelJob(t,mode);
  const reviewUntil=f.state.now+reviewLifetime;
  f.state.now=f.start.expires;
  f.state.items=f.after;
  return {...f,reviewUntil,review:{...f.track,action:"macReview"},openOriginal:{...f.track,action:"macOpenOriginal"}};
}

function choose(args,review,item=review.items[0]){
  return {...args,action:"macCollect",taskId:review.taskId,mediaTitle:item.title,mediaIndex:item.index};
}

test("An existing service and a new one share the same seven-day deadline and cannot restart automatic work",async t=>{
  const {state,generate,track,collect,review,openOriginal,reviewUntil,restart,events,request,read}=await lateJob(t);
  const next=restart().request;
  state.now=reviewUntil-1;
  const count=events.length;
  for(const current of [request,next]){
    const status=await current({action:"status",projectId});
    assert.equal(status.reviewUntil,reviewUntil);
    assert.equal(status.linkId,track.linkId);
    assert.ok(!status.canTrack && !status.attempted);
    for(const args of [track,collect,{...review,action:"macRecover"}])
      await assert.rejects(current(args),{macCode:"RESUME"});
    for(const action of ["quote","generate","macConnect","latest"])
      await assert.rejects(current({...generate,action}),{macCode:"REVIEW"});
  }
  assert.equal(events.length,count);
  const selection=choose(review,(await next(review)).review);
  state.now=reviewUntil;
  for(const args of [selection,review,openOriginal])await assert.rejects(next(args));
  assert.equal(read(),null);
  assert.deepEqual(events.slice(count),["find"]);
  assert.ok(!(await restart().request({action:"status",projectId})).recovery);
});

test("Review only inspects the bound project and an explicit open uses the stored URL",async t=>{
  const {request,restart,state,review,openOriginal,read,events}=await lateJob(t);
  const original=read();
  const count=events.length;
  state.missing=true;
  state.opened=[];
  for(const action of [review,openOriginal]){
    for(const bad of [{linkId:"stale"},{mode:"video"},{projectId:"another"}])
      await assert.rejects(request({...action,...bad}));
  }
  assert.equal(events.length,count);
  const missing=(await restart().request(review)).review;
  assert.equal(missing.needsOpen,true);
  assert.deepEqual(missing.items,[]);
  assert.deepEqual(state.opened,[]);
  assert.equal(state.findUrl,ref.url);
  assert.deepEqual(events.slice(count),["find"]);
  assert.deepEqual(read(),original);
  await request(openOriginal);
  assert.deepEqual(state.opened,[{settings:false,url:ref.url,background:false}]);
  state.missing=false;
  state.ref={...ref,pid:42,window:"bound-window"};
  await request(openOriginal);
  assert.equal(state.opened.length,1);
  assert.equal(state.shown.window,state.ref.window);
  assert.deepEqual(events.slice(count),["find","find","find","show"]);
  const checks=events.length;
  state.pending=1;
  const pending=(await request(review)).review;
  assert.equal(pending.pending,true);
  assert.deepEqual(pending.items,[]);
  assert.equal(pending.attempted,false);
  state.pending=0;
  for(const changed of [{title:"Different project"},{url:ref.url.replace(/c$/,"e")}]){
    state.ref={...ref,...changed};
    await assert.rejects(request(review));
  }
  assert.ok(events.slice(checks).every(op=>op==="find"));
  assert.equal(read().id,original.id);
});

test("Explicit selection imports just one unambiguous new work after automatic attribution stopped",async t=>{
  const {request,state,track,restart,events,after,read}=await panelJob(t);
  const newImage=title=>({mode:"image",title});
  state.items=[{mode:"video",title:"Different clip"},newImage("Other lake"),...after,
    newImage("River bank"),newImage("River_bank"),newImage("Not/valid"),newImage("Twin"),newImage("Twin")];
  state.waits=[{items:state.items,pending:0}];
  await assert.rejects(request(track),{macCode:"ITEM"});
  state.now+=2*60*60_000;
  const next=restart().request;
  const inspect={...track,action:"macReview"};
  const previous=read();
  const {review}=await next(inspect);
  assert.equal(review.title,ref.title);
  assert.equal(review.pending,false);
  assert.equal(review.attempted,false);
  assert.ok(typeof review.taskId==="string" && review.taskId.length>0);
  assert.deepEqual(review.items,[{title:"Other lake",index:0},{title:"Green boat",index:1}]);
  assert.deepEqual(read(),previous);
  const selection=choose(inspect,review,review.items[1]);
  state.now+=5*60_000-1;
  assert.equal(await next(selection),"image");
  assert.deepEqual(state.downloadItems,state.items);
  assert.ok(state.atDownload.mediaHash);
  assert.equal(state.atSave.mediaHash,state.atDownload.mediaHash);
  assert.equal(read(),null);
  await assert.rejects(next(selection));
  assert.deepEqual(events.filter(op=>["submit","watch","download","save"].includes(op)),
    ["submit","watch","download","save"]);
});

test("Review selections are scoped to the current service, project, mode, list, title, index and five-minute window",async t=>{
  const {state,review,events,request,restart,after,read}=await lateJob(t);
  const original=read();
  for(const bad of [{taskId:"old"},{linkId:"other"},{projectId:"other"},{mode:"video"},
    {mediaTitle:"Blue boat",mediaIndex:1},{mediaTitle:"Other"},{mediaIndex:1},{mediaIndex:-1}]){
    const selection=choose(review,(await request(review)).review);
    await assert.rejects(request({...selection,...bad}));
  }
  const expired=choose(review,(await request(review)).review);
  await assert.rejects(restart().request(expired),{macCode:"STALE"});
  state.now+=5*60_000;
  await assert.rejects(request(expired),{macCode:"STALE"});
  const superseded=choose(review,(await request(review)).review);
  const fresh=choose(review,(await request(review)).review);
  assert.notEqual(fresh.taskId,superseded.taskId);
  await assert.rejects(request(superseded),{macCode:"STALE"});
  const bound={...ref,pid:42,window:"original-window",doc:"original-tab"};
  state.ref=bound;
  for(const change of [{items:[...after,{mode:"video",title:"New clip"}]},
    {items:[...after].reverse()},{pending:1},{ref:{...bound,title:"Other project"}},{missing:true},
    {ref:{...bound,pid:43}},{ref:{...bound,window:"another-window"}},{ref:{...bound,doc:"another-tab"}}]){
    const selection=choose(review,(await request(review)).review);
    Object.assign(state,change);
    await assert.rejects(request(selection));
    Object.assign(state,{ref:bound,items:after,pending:0,missing:false});
    await assert.rejects(request(selection),{macCode:"STALE"});
  }
  assert.ok(!events.includes("watch"));
  assert.deepEqual(read(),original);
});

test("Candidate and failed download hashes only allow the matching title at manual review",async t=>{
  for(const attempted of [false,true]){
    const f=fixture(t,"video");
    const {state,request,after,prepare,restart,read,events}=f;
    const {generate,recover}=await prepare();
    if(attempted){
      state.waits=[{items:after,pending:0},{items:after,pending:0}];
      state.download=false;
      await assert.rejects(request(generate),{code:"FLOW_RECOVER"});
      assert.ok(read().mediaHash && !read().candidateHash);
    }else{
      await request({...generate,trackInPanel:true});
      state.waits=[{items:[after[0]],pending:0}];
      await request({...recover,action:"macTrack"});
      assert.ok(read().candidateHash && !read().mediaHash);
    }
    state.now+=24*60*60_000;
    const next=restart().request;
    assert.equal(!!(await next({action:"status",projectId})).attempted,attempted);
    const inspect={...recover,action:"macReview"};
    const replacement={mode:"video",title:"Substitute"};
    state.items=[replacement,...before];
    assert.deepEqual((await next(inspect)).review.items,[]);
    state.items=[replacement,...after];
    const {review}=await next(inspect);
    assert.equal(review.attempted,attempted);
    assert.deepEqual(review.items,[{title:"Green boat",index:1}]);
    await assert.rejects(next(choose(inspect,review,{title:"Substitute",index:0})));
    assert.equal(events.filter(op=>op==="download").length,attempted?1:0);
  }
});

test("Failed manual downloads and saves require a fresh choice, then only the same work can be collected",async t=>{
  for(const failSave of [true,false]){
    const {request,state,review,restart,read,events,after,reviewUntil}=await lateJob(t,"video");
    const selection=choose(review,(await request(review)).review);
    state.download=failSave;
    state.failSave=failSave;
    await assert.rejects(request(selection),{code:"FLOW_RECOVER"});
    assert.ok(read().mediaHash);
    assert.equal(state.atDownload.mediaHash,read().mediaHash);
    state.download=true;
    state.failSave=false;
    await assert.rejects(request(selection),{macCode:"STALE"});
    const next=restart().request;
    const status=await next({action:"status",projectId});
    assert.equal(status.attempted,true);
    assert.equal(status.reviewUntil,reviewUntil);
    assert.ok(!status.canTrack);
    state.items=[{mode:"video",title:"Unrelated"},...after];
    const retry=(await next(review)).review;
    assert.equal(retry.attempted,true);
    assert.deepEqual(retry.items,[{title:"Green boat",index:1}]);
    assert.equal(events.filter(op=>op==="download").length,1);
    assert.equal(await next(choose(review,retry)),"video");
    assert.equal(read(),null);
    assert.equal(events.filter(op=>op==="submit").length,1);
    assert.equal(events.filter(op=>op==="download").length,2);
  }
});

test("A manual choice cannot start downloading when the attempt cannot be recorded",async t=>{
  const {request,state,review,read,events}=await lateJob(t);
  const selection=choose(review,(await request(review)).review);
  const previous=read();
  state.failAfter=state.writes;
  await assert.rejects(request(selection),/尚未下载/);
  state.failAfter=Infinity;
  await assert.rejects(request(selection),{macCode:"STALE"});
  assert.deepEqual(read(),previous);
  assert.ok(!events.includes("watch"));
});

test("A failed attempt invalidates an older choice in another service even when the title is unchanged",async t=>{
  const {request,state,review,restart,read,events}=await lateJob(t);
  const other=restart().request;
  state.download=false;
  for(let attempt=1;attempt<=2;attempt++){
    const stale=choose(review,(await other(review)).review);
    const current=choose(review,(await request(review)).review);
    await assert.rejects(request(current),{code:"FLOW_RECOVER"});
    assert.equal(read().attempt,attempt);
    await assert.rejects(other(stale),{macCode:"STALE"});
    assert.equal(events.filter(op=>op==="download").length,attempt);
  }
  assert.equal(events.filter(op=>op==="submit").length,1);
  assert.ok(!events.includes("save"));
});

test("A second service cannot collect or clear a reviewed work while the original download is running",async t=>{
  const {request,state,review,restart,read,events,generate}=await lateJob(t);
  const other=restart().request;
  const first=choose(review,(await request(review)).review);
  const competing=choose(review,(await other(review)).review);
  let enter,release;
  const started=new Promise(resolve=>{enter=resolve;});
  state.holdDownload=()=>new Promise(resolve=>{release=resolve;enter();});
  const pending=request(first);
  try{
    await Promise.race([started,pending]);
    assert.ok(read().mediaHash);
    assert.equal((await other({action:"status",projectId})).attempted,true);
    await assert.rejects(request(first),{macCode:"BUSY"});
    for(const args of [competing,{...review,action:"macEndRecovery"},generate])
      await assert.rejects(other(args),{macCode:"BUSY"});
  }finally{
    release?.();
    assert.equal(await pending,"image");
  }
  await assert.rejects(other(competing));
  assert.equal(read(),null);
  for(const name of ["watch","submit","download","save"])assert.equal(events.filter(op=>op===name).length,1);
});

test("A stale choice cannot switch to a newer receipt even for identical works in the same project",async t=>{
  const {request,state,review,restart,read,events,prepare,after}=await lateJob(t);
  const other=restart().request;
  const stale=choose(review,(await other(review)).review);
  const end={action:"macEndRecovery",linkId:review.linkId};
  await request(end);
  state.items=before;
  const {generate}=await prepare();
  const second=await request({...generate,trackInPanel:true});
  assert.notEqual(second.linkId,stale.linkId);
  state.items=after;
  const previous=read();
  for(const args of [stale,{...stale,linkId:second.linkId},review,end])await assert.rejects(other(args));
  assert.deepEqual(read(),previous);
  assert.ok(!events.includes("watch"));
  assert.equal(events.filter(op=>op==="submit").length,2);
});
