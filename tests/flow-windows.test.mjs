// Offline contract tests. Only the native UI Automation process is replaced.
// Neither Chrome, Google, a real account, nor the Downloads folder is touched.
import assert from "node:assert/strict";
import test from "node:test";
import {createWindowsFlowDriver} from "../src/engines/flow-windows.mjs";
import {createMacFlow} from "../src/engines/flow-mac.mjs";

const home="https://flow.google.com/";
const project=home+"u/1/project/50147ca3-7ddf-4e5c-bd4f-d7e453266464";
const email="river@example.invalid";
const prompt="一只蓝色纸船\nBlue boat ⛵";
const now=()=>1_800_000_000_000;
const sleep=async()=>{};

function fixture(t) {
  const win={pid:1234,window:"301",doc:"42.11.1",url:project,front:true,minimized:false};
  const s={email,balance:"25,050 Google Flow credits",title:"Paper boats",windows:[win],
    price:0,mode:"image",quantity:2,aspect:"16:9",value:"",agent:false,items:[]};
  const actions=[],errors=[],opened=[];
  // UIA snapshots return a depth-first list of elements, not a DOM or HTML.
  const snapshot=()=>{
    const nodes=[];
    const add=(id,role,name,props={})=>nodes.push({id,role,name,parent:"",enabled:true,...props});
    if(win.url===home){
      add("projects","RadioButton",s.zh?"项目":"Projects",{selected:!s.quickFlows});
      if(s.quickFlows)add("quick","TabItem","Quick Flows",{selected:true});
      else add("new","Button","New project");
      if(s.welcome)add("welcome","Button","Get started");
      return nodes;
    }
    if(s.chats){
      add("all","Hyperlink","All media");
      add("chats","Hyperlink","Chats");
      add("heading","Text","All media",{heading:true,headingLevel:2});
      add("yesterday","Text","Yesterday",{heading:true,headingLevel:2});
    }else add("heading","Text",s.title,{heading:true,aria:"heading",headingLevel:s.level});
    for(const [i,level] of (s.moreHeadings||[]).entries())
      add("date"+i,"Text",i?"Yesterday":"Today",{heading:true,headingLevel:level});
    add("owner","Button",s.zh?"账号详情":"Account details");
    if(s.chats && !s.direct){
      add("chat","Edit","Describe your goal, @ to add media, / for direct prompting",{empty:!s.value,slash:s.value==="/"});
      add("agentMenu","Button","Agent settings, Standard");
      if(s.value==="/" && !s.noPicker){
        add("picker","List","Commands",{aria:"listbox"});
        add("cmd-image","ListItem","/image Generate an image directly",{parent:"picker",aria:"option"});
        add("cmd-video","ListItem","/video Generate a video directly",{parent:"picker",aria:"option"});
        add("cmd-animate","ListItem","/animate Animate from start & end frames",{parent:"picker",aria:"option"});
      }
    }else{
      add("input","Edit",s.chats?"Describe the "+s.direct:"What do you want to create?",{aria:"textbox",value:s.value});
      if(s.chats)add("remove","Button","Remove command");
      else add("agent",s.agentRole||"CheckBox","Flow Agent",{selected:s.agent});
      add("settings","Button","Settings trigger");
    }
    add("submit","Button","Start generation",{enabled:!!s.value});
    // Similar-looking unrelated text in the canvas must never count as the owner.
    add("other-email","Text","other@example.invalid");
    add("other-balance","Hyperlink","600 Google Flow credits");
    for(const [i,item] of s.items.entries()){
      const parent="tile"+i;
      add(parent,"Group",item.title);
      add("thumbnail"+i,"Image",item.mode==="video"?"Generated video thumbnail":"Tile displaying a user's image",{parent});
    }
    if(s.progress){
      add("pending","Group","Generating");
      add("progress","Text",s.progress,{parent:"pending"});
    }
    if(s.owner){
      const parent="profile";
      add(parent,"Group",s.zh?"账号设置":"Account settings");
      add("email","Text",s.email,{parent});
      if(s.extraEmail)add("second","Text",s.extraEmail,{parent});
      add("switch","Hyperlink",s.zh?"切换账号":"Switch account",{parent});
      if(s.balance)add("balance","Hyperlink",s.balance,{parent});
      add("close","Button",s.zh?"关闭账号面板":"Close account panel",{parent});
    }
    if(s.settings){
      if(!s.chats){
        add("image","RadioButton","Image",{selected:s.mode==="image"});
        add("video","RadioButton","Video",{selected:s.mode==="video"});
      }
      add("family","ComboBox","Select model family");
      add("one","RadioButton","×1",{selected:s.quantity===1});
      add("two","RadioButton","×2",{selected:s.quantity===2});
      add("aspect","ComboBox","Aspect ratio: "+s.aspect);
      if(s.mode==="video"){
        add("resolution","RadioButton","720p",{selected:true});
        add("duration","Text","8 Sec");
      }
      add("cost","Hyperlink",s.priceText ?? s.price+" credits");
      if(s.extraCost)add("cost2","Hyperlink","1 credit");
      if(s.family){
        add("wrongModel","MenuItem","Unrelated");
        add("model","MenuItem",s.mode==="video"?"Omni 1.2 Flash":"🍌 Nano Banana 3");
      }
    }
    if(s.menu===1)add("download","MenuItem","Download");
    if(s.menu===2){
      add("upscale","MenuItem","4K Upscale");
      if(!s.noOriginal)add("original","MenuItem","Original size");
    }
    return s.mutate?.(nodes) ?? nodes;
  };
  async function call(cmd,...args) {
    if(cmd==="support")return {mac:"ready",downloads:"C:\\Users\\Example\\Downloads"};
    if(cmd==="windows")return {windows:structuredClone(s.windows)};
    if(cmd==="open"){
      opened.push(args[0]);
      return {target:{pid:win.pid,window:win.window}};
    }
    assert.ok(["snapshot","action"].includes(cmd),"Unexpected UIA request: "+cmd);
    const [pid,w,doc,url,id,verb,text=""]=args;
    assert.deepEqual([Number(pid),w,doc,url],[win.pid,win.window,win.doc,win.url]);
    if(cmd==="snapshot")return {nodes:snapshot(),documentTitle:s.caption??"Google Flow - "+s.title};
    actions.push(id);
    assert.equal(verb,id==="chat"?(s.value==="/"?"resetCommands":"commands"):id==="remove"?"removeCommand":
      id.startsWith("cmd-")?"chooseCommand":id==="input"?"set":id.startsWith("tile")?"menu":"press");
    assert.ok(snapshot().some(node=>node.id===id && node.enabled),"Unavailable control: "+id);
    if(verb!=="set")assert.equal(text,"");
    switch(id) {
      case "chat":s.value=verb==="commands"?"/":"";break;
      case "cmd-image":case "cmd-video":s.direct=s.mode=id.slice(4);s.value="";break;
      case "remove":s.direct=null;break;
      case "new":break;
      case "owner":s.owner=true;break;
      case "close":s.owner=false;break;
      case "settings":s.settings=!s.settings;break;
      case "video":case "image":s.mode=id;break;
      case "family":s.family=true;break;
      case "model":s.family=false;break;
      case "one":s.quantity=1;break;
      case "input":s.value=text;break;
      case "submit":s.progress="Queued";s.value="";break;
      case "tile0":s.menu=1;break;
      case "download":s.menu=2;break;
      case "original":s.menu=0;break;
      default:assert.fail("Unexpected action: "+id);
    }
    s.onAction?.(id);
    return {ok:true};
  }
  // Prevent negative tests from passing just because a mock assertion threw.
  const withClient=async callback=>callback({call:async (...args)=>{
    let reply;
    try{reply=await call(...args);}catch(error){errors.push(error);throw error;}
    if(s.loseAck && args[0]==="action" && args[5]==="submit")
      throw Object.assign(new Error("UIA reply lost"),{macCode:"CONTROL"});
    return reply;
  }});
  t.after(()=>assert.deepEqual(errors,[]));
  const {run}=createWindowsFlowDriver({withClient,now,sleep});
  const connect=async()=> (await run({op:"connect",frontOnly:true})).ref;
  const prepare=async()=>{
    const ref=await connect();
    const {account,...expected}=await run({op:"quote",mode:"image",ref,expectedEmail:email});
    assert.equal(account.email,email);
    return {op:"submit",mode:"image",ref,expectedEmail:email,expected,prompt,before:[],expires:now()+120_000};
  };
  return {run,connect,prepare,s,actions,opened,win};
}

test("Chats connects and follows using the verified document and media sidebar, without touching the composer",async t=>{
  const {s,win,run,actions}=fixture(t);
  s.chats=true;
  s.items=[{title:"Blue boat",mode:"image"},{title:"Yellow boat",mode:"video"}];
  for(const op of ["connect","follow","find"]){
    const {ref,items}=await run({op,target:win,url:win.url});
    assert.equal(ref.title,s.title);
    assert.equal(ref.layout,"chats");
    assert.deepEqual(items,s.items);
    assert.deepEqual((await run({op:"status",ref})).items,s.items);
    s.title="Renamed";
    await assert.rejects(run({op:"status",ref}),{macCode:"CHANGED"});
    s.title="Paper boats";
  }
  assert.deepEqual(actions,[]);
});

test("Chats rejects untrusted titles, unrelated pages, duplicate editors and mixed versions",async t=>{
  const {s,connect,actions}=fixture(t);
  s.chats=true;
  for(const caption of ["","Yesterday","Google Flow - ","Google Flow - "+"x".repeat(161)]){
    s.caption=caption;
    await assert.rejects(connect(),{macCode:"PAGE"});
  }
  delete s.caption;
  for(const id of ["chats","heading","all","chat"]){
    s.mutate=nodes=>nodes.filter(n=>n.id!==id);
    await assert.rejects(connect(),{macCode:"PAGE"});
  }
  for(const node of [{role:"Edit",name:"Describe the video"},{role:"Text",name:"Other",heading:true,headingLevel:1},
    {role:"Edit",name:"What do you want to create?"}]){
    s.mutate=nodes=>nodes.concat({id:"duplicate",...node});
    await assert.rejects(connect(),{macCode:"PAGE"});
  }
  assert.deepEqual(actions,[]);
});

test("Chats selects a direct command only on quote and checks the mode again on submit",async t=>{
  const {s,actions,run,prepare}=fixture(t);
  s.chats=true;
  const approved=await prepare();
  assert.equal(approved.expected.direct,"image");
  assert.equal(approved.expected.credits,0);
  assert.deepEqual(actions.slice(0,4),["owner","close","chat","cmd-image"]);
  assert.equal(s.value,"");
  assert.ok(!actions.includes("input") && !actions.includes("submit"));
  assert.ok((await run(approved)).submitted);
  assert.equal(actions.filter(a=>a==="submit").length,1);
  assert.equal(actions.filter(a=>a==="cmd-image").length,1);
  assert.deepEqual(actions.slice(-2),["input","submit"]);
});

test("Chats switches empty image mode to direct video and reports x1, time, size and live cost",async t=>{
  const {s,run,connect,actions}=fixture(t);
  Object.assign(s,{chats:true,direct:"image",price:8});
  const ref=await connect();
  const quote=await run({op:"quote",mode:"video",expectedEmail:email,ref});
  assert.equal(quote.direct,"video");
  assert.equal(quote.credits,8);
  assert.match(quote.details,/Omni 1\.2 Flash.*720p.*8 Sec/);
  assert.deepEqual(actions.slice(2,5),["remove","chat","cmd-video"]);
  assert.ok(!actions.includes("submit") && !actions.includes("input"));
});

test("Chats preserves drafts, never sends to chat, and offers manual mode if no command menu appeared",async t=>{
  const {s,prepare,run,actions}=fixture(t);
  Object.assign(s,{chats:true,value:"my draft"});
  await assert.rejects(prepare(),{macCode:"DRAFT"});
  s.direct="video";
  await assert.rejects(prepare(),{macCode:"DRAFT"});
  assert.ok(!actions.includes("chat") && !actions.includes("remove"));
  Object.assign(s,{direct:null,noPicker:true,value:""});
  await assert.rejects(prepare(),{macCode:"DIRECT_IMAGE"});
  assert.equal(s.value,"");
  s.direct="image";
  const approved=await prepare();
  s.direct=null;
  await assert.rejects(run(approved),{macCode:"CHANGED"});
  assert.ok(!actions.includes("submit") && !actions.includes("input"));
});

test("Chats handles a highlighted command without activation and leaves any new draft alone",async t=>{
  for(const value of ["/","new draft"]){
    const {s,prepare,actions}=fixture(t);
    s.chats=true;
    s.onAction=id=>{if(id==="cmd-image"){s.value=value;s.direct=null;}};
    await assert.rejects(prepare(),{macCode:value==="/"?"DIRECT_IMAGE":"DRAFT"});
    assert.deepEqual(actions,["owner","close","chat","cmd-image",...(value==="/"?["chat"]:[])]);
    assert.equal(s.value,value==="/"?"":value);
  }
});

test("Chats will not press Start if the site leaves direct mode after typing",async t=>{
  const {s,prepare,run,actions}=fixture(t);
  s.chats=true;
  const approved=await prepare();
  s.onAction=id=>{if(id==="input")s.direct=null;};
  await assert.rejects(run(approved),{macCode:"CHANGED"});
  assert.ok(!actions.includes("submit"));
});

test("Chats does not type a slash if the UIA provider cannot report whether the chat is empty",async t=>{
  const {s,prepare,actions}=fixture(t);
  s.chats=true;
  s.mutate=nodes=>nodes.map(n=>n.id==="chat"?{...n,empty:undefined,slash:undefined}:n);
  await assert.rejects(prepare(),{macCode:"DIRECT_IMAGE",code:"FLOW_DIRECT_IMAGE"});
  assert.deepEqual(actions,["owner","close"]);
});

test("Windows project title uses the unique H1, ignoring date groups but rejecting ambiguous headings",async t=>{
  const {s,connect,run,actions}=fixture(t);
  s.level=1;
  s.moreHeadings=[2,2];
  s.items=[{mode:"image",title:"Blue boat"}];
  const ref=await connect();
  assert.equal(ref.title,s.title);
  s.title="Different project";
  await assert.rejects(run({op:"quote",mode:"image",ref,expectedEmail:email}),{macCode:"CHANGED"});
  for(const [level,moreHeadings] of [[1,[1,2]],[2,[]],[undefined,[undefined]],[1,[1]]]){
    Object.assign(s,{level,moreHeadings});
    await assert.rejects(connect(),{macCode:"PAGE"});
  }
  s.level=undefined;
  s.moreHeadings=[];
  assert.equal((await connect()).title,s.title);
  assert.deepEqual(actions,[]);
});

test("Windows Flow Agent button requires explicit off at quote and again after input",async t=>{
  const {s,prepare,run,actions}=fixture(t);
  s.agentRole="Button";
  for(const agent of [true,undefined,2]){
    s.agent=agent;
    await assert.rejects(prepare(),{macCode:"DRAFT"});
  }
  s.agent=false;
  const approved=await prepare();
  s.onAction=id=>{if(id==="input")s.agent=true;};
  await assert.rejects(run(approved),{macCode:"INPUT"});
  assert.ok(!actions.includes("submit") && !actions.includes("agent"));
});

test("Windows Quick Flows prompts for Projects without switching tabs or creating a project",async t=>{
  const {run,s,win,actions}=fixture(t);
  win.url=home;
  const {target}=await run({op:"window",url:home});
  s.quickFlows=true;
  for(const zh of [true,false]){
    s.zh=zh;
    assert.deepEqual(await run({op:"follow",target}),{waiting:true,needsProjects:true});
  }
  await assert.rejects(run({op:"new",target,homeDoc:win.doc+"/"+home}),{macCode:"CHANGED"});
  s.welcome=true;
  assert.deepEqual(await run({op:"follow",target}),{waiting:true,welcome:true});
  s.welcome=false;
  s.quickFlows=false;
  assert.ok((await run({op:"follow",target})).homeDoc);
  assert.deepEqual(actions,[]);
});

test("Windows UIA follows only the selected Flow home and requires a fresh project confirmation after navigation",async t=>{
  const {run,s,actions,opened,win}=fixture(t);
  win.url=home;
  const {target}=await run({op:"window",url:home});
  assert.deepEqual(opened,[home]);
  s.welcome=true;
  assert.equal((await run({op:"follow",target})).welcome,true);
  s.welcome=false;
  const {homeDoc}=await run({op:"follow",target});
  assert.ok(homeDoc);
  win.doc+="1";
  await assert.rejects(run({op:"new",target,homeDoc}));
  assert.deepEqual(actions,[]);
  const fresh=await run({op:"follow",target});
  assert.equal((await run({op:"new",target,homeDoc:fresh.homeDoc})).created,true);
  assert.deepEqual(actions,["new"]);
});

test("Windows UIA verifies only the visible account group in English and Chinese and closes it",async t=>{
  const {run,s,actions}=fixture(t);
  const {refs}=await run({op:"accounts"});
  assert.equal(refs.length,1);
  for(const [zh,balance,credits] of [[false,"25,050 Google Flow credits",25050],[true,"0 个 Google Flow 点数",0],[true,null,undefined]]){
    Object.assign(s,{zh,balance});
    const result=await run({op:"account",ref:refs[0]});
    assert.equal(result.account.email,email);
    assert.equal(result.account.credits,credits);
    assert.equal(result.ref.title,s.title);
    assert.equal(s.owner,false);
  }
  s.extraEmail="second@example.invalid";
  await assert.rejects(run({op:"account",ref:refs[0]}));
  assert.ok(actions.every(id=>id==="owner" || id==="close"));
});

test("Windows UIA never substitutes another tab for a selected project or picks between duplicates",async t=>{
  const {run,connect,s,win,actions}=fixture(t);
  const ref=await connect();
  const duplicate={...win,window:"302",doc:"42.11.2",front:false};
  s.windows.push(duplicate);
  await assert.rejects(run({op:"find",url:project}));
  win.doc="42.11.3";
  await assert.rejects(run({op:"quote",mode:"image",ref,expectedEmail:email}));
  assert.deepEqual(actions,[]);
});

for(const mode of ["image","video"])test(`Windows UIA ${mode} goes from panel quote through one submission, queue and original-size import`,async t=>{
  const {s,actions,run}=fixture(t);
  if(mode==="image")s.agentRole="Button";
  s.price=mode==="image"?0:8;
  const result={mode,title:mode==="image"?"请绘制一幅拿破仑生平的信息图。":"A blue boat, at dawn."};
  let watched,imports=0;
  const service=createMacFlow({run,now,sleep,book:{list:()=>[],remember(){}},
    watch:(title,file,opts)=>{
      assert.equal(title,result.title);
      assert.equal(opts.mode,mode);
      watched=file;
      return {result:Promise.resolve(),cancel(){}};
    }});
  const save=async file=>{
    assert.equal(file,watched);
    assert.equal(actions.at(-1),"original");
    imports++;
    return "imported";
  };
  const send=(action,args={})=>service.request({action,projectId:"local",...args},{save});
  const {linkId,account}=await send("macConnect");
  assert.deepEqual(account,{email,credits:25050});
  const args={mode,linkId,prompt};
  const {quoteId,credits,details}=await send("quote",args);
  assert.equal(credits,s.price);
  assert.ok(details.includes(mode==="image"?"Nano Banana 3":"Omni 1.2 Flash"));
  assert.ok(details.includes("16:9"));
  if(mode==="video")assert.match(details,/720p.*8 Sec/);
  assert.equal(s.quantity,1);
  assert.equal(s.mode,mode);
  assert.equal(s.settings,false);
  assert.ok(!actions.includes("input") && !actions.includes("submit"));
  let typed;
  s.onAction=id=>{if(id==="input")typed=s.value;};
  const approved={...args,quoteId,credits,trackInPanel:true};
  assert.equal((await send("generate",approved)).tracking,true);
  assert.equal(typed,prompt);
  assert.equal((await send("macTrack",args)).stage,"queued");
  s.progress="43%";
  assert.equal((await send("macTrack",args)).percent,43);
  s.progress=null;
  s.items=[result];
  assert.equal((await send("macTrack",args)).stage,"ready");
  assert.equal(await send("macImport",args),"imported");
  assert.equal(imports,1);
  assert.deepEqual(actions.slice(-3),["tile0","download","original"]);
  await assert.rejects(send("generate",approved));
  assert.equal(actions.filter(id=>id==="submit").length,1);
});

test("Windows localized quote requires exactly one price and rechecks it on submission",async t=>{
  for(const [label,amount] of [["0 个点数",0],["24 个点数",24],["8 個點數",8],["8 个 AI 积分",8],["1,024 個積分",1024],
    ["0 个 Google Flow 点数"],["8 至 24 个点数"],["1,02 积分"],["24 个点数/月"],["9007199254740992 credits"]]){
    const {s,run,connect,actions}=fixture(t);
    s.zh=true;
    s.priceText=label;
    const mode=amount===0?"image":"video";
    const ref=await connect();
    const check={op:"quote",mode,ref,expectedEmail:email};
    if(amount===undefined)await assert.rejects(run(check),{macCode:"COST"});
    else{
      const {account,...expected}=await run(check);
      assert.equal(expected.credits,amount);
      s.priceText=(amount+1)+" 个点数";
      await assert.rejects(run({...check,op:"submit",expected,prompt,before:[],expires:now()+120_000}));
    }
    assert.ok(!actions.includes("input") && !actions.includes("submit"));
  }
  const {s,prepare}=fixture(t);
  s.priceText="0 个点数";
  s.extraCost=true;
  await assert.rejects(prepare(),{macCode:"COST"});
});

test("Windows UIA rejects changed approval inputs before writing a prompt",async t=>{
  for(const change of [
    {email:"new@example.invalid"},{price:1},{aspect:"9:16"},{quantity:2},{mode:"video"},
    {agent:true},{value:"Existing draft"},{extraCost:true},{items:[{title:"Late boat",mode:"image"}]}
  ]){
    const {run,prepare,s,actions}=fixture(t);
    const approved=await prepare();
    Object.assign(s,change);
    await assert.rejects(run(approved));
    assert.ok(!actions.includes("input") && !actions.includes("submit"),JSON.stringify(change));
  }
});

test("Windows UIA cannot submit after cancellation or a changed editor value",async t=>{
  for(const cancel of [true,false]){
    const {run,prepare,s,actions}=fixture(t);
    const controller=new AbortController();
    const approved=await prepare();
    s.onAction=id=>{
      if(id!=="input")return;
      if(cancel)controller.abort();
      else s.value+="!";
    };
    await assert.rejects(run(approved,controller.signal));
    assert.equal(actions.filter(id=>id==="input").length,1);
    assert.ok(!actions.includes("submit"));
  }
});

test("Windows UIA treats a lost response after pressing Generate as uncertain and never retries",async t=>{
  const {run,prepare,s,actions}=fixture(t);
  const approved=await prepare();
  s.loseAck=true;
  await assert.rejects(run(approved),{macCode:"UNCERTAIN"});
  assert.equal(actions.filter(id=>id==="submit").length,1);
});

test("Windows UIA never guesses between matching originals or accepts an upscale",async t=>{
  for(const change of ["duplicate","replaced","upscale"]){
    const {run,connect,s,actions}=fixture(t);
    const item={title:"River",mode:"video"};
    s.items=[item];
    const ref=await connect();
    if(change==="duplicate")s.items.push({...item});
    if(change==="replaced")s.onAction=id=>{if(id==="download")s.items.push({...item,title:"Lake"});};
    s.noOriginal=change==="upscale";
    await assert.rejects(run({op:"download",ref,...item,expectedItems:structuredClone(s.items)}));
    assert.ok(!actions.includes("original") && !actions.includes("upscale"));
    if(change==="duplicate")assert.ok(!actions.includes("tile0"));
  }
});
