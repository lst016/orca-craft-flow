import test from "node:test";
import assert from "node:assert/strict";
import {macScript} from "../src/engines/flow-mac-ui.mjs";

// Run the shipped JXA logic against an in-memory accessibility tree. No native
// calls, browser access or network requests. The simulated app stays in front.
function fixture(){
  const array=items=>({count:items.length,objectAtIndex:i=>items[i]});
  let next=0;
  const make=(role,name,props={})=>({id:++next,AXRole:role,AXTitle:name,AXEnabled:true,...props});
  const button=name=>make("AXButton",name);
  const radio=name=>make("AXRadioButton",name,{AXValue:1});
  const title="Paper boats";
  const doc=make("AXWebArea","Google Flow - "+title,{AXURL:{absoluteString:"https://flow.google.com/project/50147ca3-7ddf-4e5c-bd4f-d7e453266464"}});
  const win=make("AXWindow",doc.AXTitle,{AXChildren:array([doc])});
  const newWindow=make("AXMenuItem","New Window");
  const menu=make("AXMenu","",{AXChildren:array([newWindow])});
  const file=make("AXMenuBarItem","File",{AXChildren:array([menu])});
  const app={AXWindows:array([win]),AXMenuBar:make("AXMenuBar","",{AXChildren:array([file])})};
  const browser={active:true,bundleURL:{path:"Chrome"},processIdentifier:100,activationPolicy:0};
  const input=make("AXTextArea","",{AXValue:""});
  const start=button("Start generation"),settings=button("Settings trigger"),family=button("Select model family");
  const s={title,doc,input,win,kind:"chat",events:[],credits:0,hints:[],delays:[],
    documents(...docs){win.AXChildren=array(docs);},
    windows(...wins){app.AXWindows=array(wins);},
    window:name=>make("AXWindow",name)};
  const tree=()=>{
    const zh=!!s.zh;
    input.AXTitle=zh?(s.kind==="chat"?"描述您的目标，输入 @ 添加媒体，输入 / 直接撰写提示词":"请描述"+(s.kind==="video"?"视频":"图片")+"内容")
      :s.kind==="chat"?"Describe your goal, @ to add media, / for direct prompting":"Describe the "+s.kind;
    start.AXTitle=zh?"开始生成":"Start generation";
    settings.AXTitle=zh?"设置触发器":"Settings trigger";
    start.AXEnabled=!!input.AXValue;
    const controls=[make("AXLink",zh?"所有媒体":"All media"),make("AXLink",zh?"对话":"Chats"),
      make("AXHeading",zh?"所有媒体":"All media",{AXValue:2}),make("AXHeading","Yesterday",{AXValue:2}),input,start];
    if(s.kind==="chat")controls.push(button("Agent settings, Standard"));
    else controls.push(button(zh?"移除命令":"Remove command"),settings);
    const video=s.kind==="video";
    if(s.settings){
      controls.push(family,radio("x1"),make("AXLink",s.priceText ?? s.credits+" credits"));
      if(video)controls.push(radio("16:9"),radio("360p 360p generates faster at lower resolution"),make("AXStaticText","",{AXValue:"8 Sec"}));
      else controls.push(button("Aspect ratio: 16:9"),radio("2k"));
      if(s.menu)controls.push(make("AXMenuItem",video?"Omni 1.2 Flash":"🍌 Nano Banana 3"));
    }
    return array(controls);
  };
  const $=Object.assign(v=>v,{
    NSWorkspace:{sharedWorkspace:{URLForApplicationWithBundleIdentifier:()=>browser.bundleURL}},
    NSRunningApplication:{runningApplicationsWithBundleIdentifier:id=>array(id==="com.google.Chrome"?[browser]:[])},
    kCFBooleanTrue:true, AXIsProcessTrusted:()=>!s.untrusted, AXUIElementCreateApplication:()=>app,CFHash:e=>e.id,
    AXUIElementCopyAttributeValue(e,k,r){
      const value=e===doc && k==="AXChildren"?tree():e[k];
      if(value===undefined)return 1;
      r[0]=value;return 0;
    },
    AXUIElementPerformAction(e){
      s.events.push(e.AXTitle);
      if(e===newWindow)s.onOpen();
      else if(e===settings)s.settings=!s.settings;
      else if(e===family)s.menu=true;
      else if(e.AXRole==="AXMenuItem")s.menu=false;
      else assert.equal(e,start);
      return 0;
    },
    AXUIElementSetAttributeValue(e,k,str){
      if(e===app){
        s.hints.push([k,str]);
        if(k===s.unsupported)throw Error("unsupported attribute");
        return 0;
      }
      assert.equal(e,input);
      assert.notEqual(s.kind,"chat");
      s.events.push("write");
      input[k]=str;
      if(s.switchAfterInput)s.kind="chat";
      return 0;
    }
  });
  const ObjC={import(){},unwrap:v=>v,castRefToObject:r=>r};
  const execute=Function("$","ObjC","Ref","delay",macScript+"\nreturn execute;")($,ObjC,()=>[],t=>{
    s.delays.push(t);
    s.onDelay?.();
  });
  const {ref}=execute({op:"connect"});
  s.hints.length=0;
  return {s,ref,execute,quote:mode=>execute({op:"quote",ref,mode})};
}

test("Mac login accepts Chrome profile suffixes only on the single new front window",()=>{
  for(const title of ["New Tab - Google Chrome","新标签页 - Google Chrome - 工作 1","新分頁 – Google Chrome – 個人","New Tab - Google Chrome - Team - A"]){
    const {s,execute}=fixture();
    const added=s.window(title);
    s.onOpen=()=>s.windows(added,s.win);
    assert.equal(execute({op:"window"}).target.window,String(added.id));
    assert.deepEqual(s.events,["New Window"]);
  }
});

test("Mac login rejects private, unrelated, background and ambiguous windows without opening a second one",()=>{
  for(const state of ["New Tab - Google Chrome - Incognito","新标签页 - Google Chrome - 无痕模式","New Tab - Google Chrome Canary","Page - Google Chrome - Team","New Tab - Google Chrome - ","background","multiple"]){
    const {s,execute}=fixture();
    const added=s.window("New Tab - Google Chrome - Personal");
    s.onOpen=()=>{
      if(state==="background")s.windows(s.win,added);
      else if(state==="multiple")s.windows(added,s.window(added.AXTitle),s.win);
      else s.windows(s.window(state),s.win);
    };
    assert.throws(()=>execute({op:"window"}),{code:"WINDOW"});
    assert.deepEqual(s.events,["New Window"]);
  }
});

test("Mac requests web accessibility after trust and retries a missing document once for profiles and connect",()=>{
  for(const op of ["accounts","connect"]){
    const {s,execute,ref}=fixture();
    s.win.AXTitle+=" - Google Chrome - Profile 2";
    s.unsupported="AXEnhancedUserInterface";
    s.documents();
    s.onDelay=()=>s.documents(s.doc);
    const result=execute({op});
    assert.deepEqual(s.hints,[["AXEnhancedUserInterface",true],["AXManualAccessibility",true]]);
    assert.deepEqual(s.delays,[.25]);
    if(op==="accounts"){
      assert.equal(result.incomplete,false);
      assert.equal(result.refs.length,1);
      assert.equal(result.refs[0].url,ref.url);
    }else assert.deepEqual(result.ref,ref);
    assert.deepEqual(s.events,[]);
  }
  const {s,execute}=fixture();
  s.untrusted=true;
  assert.throws(()=>execute({op:"window"}),{code:"PERMISSION"});
  assert.deepEqual(s.hints,[]);
  assert.deepEqual(s.events,[]);
});

test("Mac document retry never accepts missing, ambiguous or changed projects",()=>{
  const {s,execute,ref}=fixture();
  s.documents();
  assert.deepEqual(execute({op:"accounts"}),{refs:[],incomplete:true});
  assert.throws(()=>execute({op:"connect"}),{code:"CONNECT"});
  s.documents(s.doc,s.doc);
  assert.throws(()=>execute({op:"connect"}),{code:"CONNECT"});
  assert.deepEqual(s.delays,[.25,.25]);
  s.documents();
  s.onDelay=()=>s.documents({...s.doc,id:999});
  assert.throws(()=>execute({op:"quote",ref,mode:"image"}),{code:"CHANGED"});
  s.documents();
  s.onDelay=()=>s.documents({...s.doc,AXURL:{absoluteString:"https://example.org/"}});
  assert.throws(()=>execute({op:"connect"}),{code:"CONNECT"});
  s.documents();
  s.onDelay=()=>{s.documents(s.doc);s.windows(s.window(s.win.AXTitle),s.win);};
  assert.throws(()=>execute({op:"connect"}),{code:"CHANGED"});
  assert.deepEqual(s.events,[]);
});

test("Mac Chats binds the document instead of the date and never writes to a chat",()=>{
  const {s,ref,quote}=fixture();
  assert.equal(ref.title,s.title);
  assert.equal(ref.layout,"chats");
  assert.throws(()=>quote("image"),{code:"DIRECT_IMAGE"});
  assert.throws(()=>quote("video"),{code:"DIRECT_VIDEO"});
  delete s.input.AXValue;
  assert.throws(()=>quote("video"),{code:"DIRECT_VIDEO"});
  s.kind="video";
  assert.throws(()=>quote("video"),{code:"DRAFT"});
  s.kind="chat";
  s.input.AXValue="User draft";
  assert.throws(()=>quote("video"),{code:"DRAFT"});
  s.doc.AXTitle="Google Flow - Changed";
  assert.throws(()=>quote("image"),{code:"CHANGED"});
  assert.deepEqual(s.events,[]);
});
test("Mac reads localized single-output costs and stops on malformed or changed prices",()=>{
  for(const [label,amount] of [["0 个点数",0],["24 个点数",24],["8 個點數",8],["1,024 個 AI 積分",1024],["8 个积分",8],
    ["0 个 Google Flow 点数"],["1,02 点数"],["24 个点数 / 月"],["8-24 个点数"],["9007199254740992 credits"]]){
    const {s,ref,quote,execute}=fixture();
    s.kind=amount===0?"image":"video";
    s.priceText=label;
    if(amount===undefined)assert.throws(()=>quote(s.kind),{code:"COST"});
    else{
      const expected=quote(s.kind);
      assert.equal(expected.credits,amount);
      s.priceText=(amount+1)+" 个点数";
      assert.throws(()=>execute({op:"submit",ref,mode:s.kind,expected,prompt:"Lake",before:[],expires:Date.now()+60000}));
    }
    assert.ok(!s.events.includes("write") && !s.events.includes("Start generation"));
  }
});

test("Mac Chats quotes direct modes only, and refuses changed modes before and after typing",()=>{
  const {s,ref,quote,execute}=fixture();
  s.kind="image";
  assert.equal(quote("image").credits,0);
  assert.equal(s.settings,false);
  s.kind="video";
  s.credits=8;
  const expected=quote("video");
  assert.equal(expected.direct,"video");
  assert.equal(expected.credits,8);
  assert.equal(expected.details,"Omni 1.2 Flash · 16:9 · 360p · 8 Sec");
  const approved={op:"submit",ref,mode:"video",expected,prompt:"Original prompt",before:[],expires:Date.now()+60000};
  s.kind="image";
  assert.throws(()=>execute(approved),{code:"CHANGED"});
  assert.ok(!s.events.includes("write"));
  s.kind="video";
  s.switchAfterInput=true;
  assert.throws(()=>execute(approved),{code:"INPUT"});
  assert.ok(s.events.includes("write"));
  assert.ok(!s.events.includes("Start generation"));
});

test("Mac Chats recognizes the Chinese layout labels the same way",()=>{
  const {s,quote}=fixture();
  s.zh=true;
  assert.throws(()=>quote("image"),{code:"DIRECT_IMAGE"});
  s.kind="image";
  assert.equal(quote("image").credits,0);
  s.kind="video";
  s.credits=8;
  const expected=quote("video");
  assert.equal(expected.direct,"video");
  assert.equal(expected.credits,8);
  assert.ok(!s.events.includes("write") && !s.events.includes("开始生成"));
});
