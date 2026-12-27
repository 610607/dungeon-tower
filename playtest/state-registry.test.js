const assert=require("node:assert/strict");
const test=require("node:test");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const read=name=>fs.readFileSync(path.resolve(__dirname,"..",name));
const registry=()=>vm.runInNewContext(read("web/card-lab/registry.js")+"\ncreateRegistry(binary)",{
  binary:read("dist/interaction.wasm").toString("base64"),atob
});
test("双机同时转移，冲突时整批不发布，注销后迟到事件被拒绝",()=>{
  const r=registry();
  r.defineMachine("door",{closed:{open:"open"},open:{close:"closed"}});
  assert.throws(()=>r.defineMachine("door",{}));
  r.seal();
  const a=r.bind("door"),b=r.bind("door");
  let updates=0;
  const remove=r.subscribe(()=>updates++);
  assert.equal(r.dispatch([a,"open"],[b,"close"]),false);
  assert.equal(updates,0);
  assert.equal(a.state,"closed");
  assert(r.dispatch([a,"open"],[b,"open"]));
  assert.equal(updates,1);
  remove();a.dispose();
  assert.equal(a.send("close"),false);
  assert(b.send("close"));
  assert.equal(updates,1);
});
test("无法退出的交互不能启用",()=>{
  const r=registry();
  r.defineMachine("trap",{a:{enter:"b"},b:{}});
  assert.throws(()=>r.seal());
});

const graph=require("../web/card-lab/interaction-graph");
const {createCardSelection}=require("../web/ui/card-selection");
function session(){
  const r=registry();
  for(const [name,edges] of Object.entries(graph.machines))r.defineMachine(name,edges);
  r.seal();
  const machine=r.bind("selection");
  return {r,machine,model:createCardSelection(machine)};
}
test("运行图与文档一致，每个状态都有返回初态的路径",()=>{
  const {file,diagrams}=require("./interaction-diagrams");
  assert.equal(fs.readFileSync(file,"utf8"),diagrams());
  for(const [name,edges] of Object.entries(graph.machines)){
    const home=Object.keys(edges)[0];
    for(const from of Object.keys(edges)){
      const seen=new Set([from]);
      for(const state of seen)for(const next of Object.values(edges[state]))seen.add(next);
      assert(seen.has(home),name+" "+from);
    }
  }
});
test("多选和导航正交，选牌不拦截槽位、摊牌和返回",()=>{
  assert.equal(graph.onTap({socket:true,shortcut:true}),"normal");
  assert.equal(graph.onTap({pile:true}),"open");
  assert.equal(graph.onTap({pile:true,corner:true}),"toggle");
  assert.equal(graph.onTap({pile:true,idle:true,corner:true}),"normal");
  assert.equal(graph.onTap({temporary:true,outside:true}),"open");
  const active=new Set(["selection","plans","spread","drag"]);
  const back=graph.registerBack(Object.fromEntries(graph.back.map(k=>[k,[()=>active.has(k),()=>active.delete(k)]])));
  assert.deepEqual([back(),back(),back(),back(),back()],["drag","spread","plans","selection",undefined]);
});
test("跨容器判重，拆选保留成员路径，取消复核保留顺序",()=>{
  const {machine,model,r}=session(),pile=r.bind("pile");
  const leaves=["a","b"].map((entry,i)=>({entry,from:[2,i]}));
  const whole={entry:{entries:["a","b"]},from:[2],leaves};
  model.toggle(whole);
  assert.equal(model.batch().length,1);
  pile.send("open");pile.send("close");
  model.toggle({entry:"a",leaves:[{entry:"a",from:null}]});
  assert.deepEqual(model.batch(),[{entry:"b",from:[2,1]}]);
  model.toggle(whole);
  assert.deepEqual(model.keys(),["b","a"]);
  assert(machine.send("lift"));
  assert(machine.send(graph.onDrop("consume",false)));
  assert(!machine.send("lift"));
  assert(machine.send("resume"));
  assert.deepEqual(model.keys(),["b","a"]);
  assert(machine.send("lift"));assert(machine.send(graph.onDrop(null,true)));
  assert.equal(model.state,"picking");
  model.clear();assert.equal(model.state,"idle");
});
test("提起选牌和取消复核必须跨状态机同时成功",()=>{
  const {r,machine:selection}=session();
  const input=r.bind("input"),trade=r.bind("trade"),bindings={input,selection,trade};
  assert(input.send("press"));
  assert(!graph.transact(r,bindings,"liftSelection"));
  assert.equal(input.state,"pressed");
  assert(selection.send("select"));
  assert(graph.transact(r,bindings,"liftSelection"));
  assert.equal(input.state,"held");
  assert.equal(selection.state,"carrying");
  assert(selection.send("ask"));
  assert(!graph.transact(r,bindings,"cancelReview"));
  assert.equal(selection.state,"reviewing");
  assert(trade.send("ask"));
  assert(graph.transact(r,bindings,"cancelReview"));
  assert.equal(trade.state,"idle");
  assert.equal(selection.state,"picking");
});

const {compileDecisions,createTransactionGate}=require("../web/ui/interaction-policy");
const decide=compileDecisions(graph.tables);
test("通用决策拒绝缺省事实、缺失兜底和未知表",()=>{
  assert.throws(()=>compileDecisions({demo:[["ready","write"]]}));
  assert.throws(()=>decide("gesture",{}));
  assert.throws(()=>decide("unknown",{}));
  const choose=compileDecisions({any:[["open !busy","enter"],["*","skip"]]});
  assert.equal(choose("any",{open:true,busy:false}),"enter");
  assert.throws(()=>choose("any",{open:true}));
});
test("所有来源与扩展的动作显式注册，规则不依赖挂载顺序",()=>{
  for(const [src,route] of Object.entries(graph.routes)){
    assert.equal(new Set(route).size,route.length);
    for(const k of route)assert(graph.accepts[k],src+" "+k);
  }
  for(const [k,sources] of Object.entries(graph.extensions)){
    assert(graph.accepts[k]);
    for(const s of sources)assert(graph.routes[s]);
  }
  for(const [name,actions] of Object.entries(graph.accepts)){
    assert(graph.tables[name]);
    for(const [,action] of graph.tables[name])
      assert(["check","pass","blocked"].includes(action)||actions.includes(action),name+" "+action);
  }
  for(const name of graph.reviewTargets)assert(graph.deferred.includes(name));
});
test("每个手势分支可达，孔位、横拨、滚动、提牌互斥",()=>{
  const empty=Object.fromEntries(graph.tables.gesture.flatMap(([terms])=>
    terms.split(" ").map(t=>[t.replace(/^!/,""),false])));
  const gesture=facts=>decide("gesture",{...empty,...facts});
  const cases=[
    [{folio:true,touch:true,strip:true,horizontal:true},"strip"],
    [{folio:true,touch:true,strip:true,verticalScroll:true},"lift"],
    [{folio:true,strip:true,horizontal:true},"lift"],
    [{rim:true,rail:true},"rim"],[{pull:true,rail:true,full:true},"lift"],
    [{armed:true,touch:true,verticalScroll:true},"lift"],[{rail:true,full:true},"rail"],
    [{full:true,title:true,horizontal:true,body:true},"lift"],
    [{full:true,bottom:true,pages:true},"fold"],[{full:true,horizontal:true,body:true},"cycle"],
    [{touch:true,row:true,pannable:true,horizontal:true,track:true},"track"],
    [{touch:true,row:true,pannable:true},"row"],[{touch:true,verticalScroll:true},"shelf"],
    [{touch:true,horizontal:true,indexed:true,horizontalScroll:true},"dock"],[{},"lift"]
  ];
  for(const [f,action] of cases)assert.equal(gesture(f),action);
  assert.deepEqual(new Set(cases.map(c=>c[1])),new Set(graph.tables.gesture.map(r=>r[1])));
  assert.equal(decide("hold",{folio:false,touch:true,rim:true,rows:false}),"scrub");
  assert.equal(decide("hold",{folio:false,touch:true,rim:false,full:false,rail:false}),"arm");
  assert.equal(decide("context",{folio:false,touch:true,batch:true,pull:false}),"none");
});
test("复核票据拒绝重入和过期确认，失败、异常、取消均释放交易",()=>{
  const {r}=session(),machine=r.bind("trade");
  const results=[];
  const gate=createTransactionGate({machine,dispatch:r.dispatch,ask:()=>machine.send("ask"),
    cancel:()=>r.dispatch([machine,"cancel"],[machine,"ack"]),settled:e=>results.push(e)});
  let writes=0;
  const decisions=[];
  function request(fn){
    const ticket=gate.request(fn);
    assert(gate.afterDecision(ok=>decisions.push([ok,machine.state])));
    assert(!gate.afterDecision(()=>assert.fail("duplicate observer")));
    return ticket;
  }
  assert(!gate.afterDecision(()=>{}));
  const first=request(()=>++writes);
  assert.equal(machine.state,"confirm");
  assert.equal(gate.request(()=>++writes),null);
  assert.equal(gate.write(()=>++writes),null);
  assert(first.cancel());assert(!first.cancel());
  const second=request(()=>++writes);
  assert(!first.confirm());assert.equal(second.confirm(),1);assert(!second.confirm());
  assert.equal(writes,1);
  assert.equal(request(()=>false).confirm(),false);
  assert.throws(()=>request(()=>{throw Error("stale")}).confirm());
  assert.deepEqual(decisions,[false,true,false,false].map(ok=>[ok,"idle"]));
  assert.deepEqual(results,["finish","fail","fail"]);
  assert.equal(machine.state,"idle");assert(!gate.busy);
});
test("同一位置换了接收者、确认期间再按下都不得提交",()=>{
  const {r}=session(),input=r.bind("input"),target=r.bind("target");
  const gate={busy:true};
  const runtime={input,target,gate,layout:r.bind("layout"),stamp:t=>t.version,
    feedback:()=>target.send("accept"),end(){input.send("end");input.send("release");target.send("leave")},write:f=>f()};
  const s=vm.runInNewContext(read("web/ui/card-session.js")+"\ncreateCardSession(runtime)",{runtime,clearTimeout});
  const n={isConnected:true,setPointerCapture(){},hasPointerCapture(){return false}};
  const press=()=>s.begin(n,{pointerId:1,isPrimary:true,button:0},{});
  let writes=0,version=1;
  s.registerView(n,"token");
  s.registerContainer("example",{resolve:()=>({node:n,type:"take",version}),commit:()=>++writes});
  assert.equal(press(),null);
  gate.busy=false;
  const d=press();s.preview(d,n);version++;
  assert.equal(s.commit(d,n),null);
  assert.equal(writes,0);
  assert.equal(input.state,"idle");
});

test("有序预设迁移、去重、嵌套上限和引用更新",()=>{
  const a={id:"a",slots:{mobs:[2,3],items:[4],boss:null}},b={id:"b",entries:[]};
  const t={id:"t",entries:["ref:a","ref:b"]};
  const api=vm.runInNewContext(read("web/card-lab/plans.js")+"\n({migratePlans,membersFor,planGroups})",{
    book:{plans:[a,b,t],imported:true},references:{key:k=>"ref:"+k},lanes:{mob:"fight"},
    catalog:{"mob:2":{kind:"mob"},"mob:5":{kind:"mob"}}
  });
  api.migratePlans();
  assert.deepEqual([...a.entries],["mob:2","mob:3","item:4"]);
  assert.deepEqual([...api.membersFor(a,["mob:2","mob:5","mob:5"])],["mob:5"]);
  assert.equal(api.membersFor(b,["ref:a"]).length,0);
  assert.equal(api.membersFor(t,["ref:t","mob:5","ref:a"]).length,0);
  b.entries=["mob:5"];
  assert.deepEqual(api.planGroups(t)[1],b.entries);
});
test("部分接收后按回执扣除，拒收和复核仍优先",()=>{
  const graph=require("../web/card-lab/interaction-graph.js");
  assert.equal(graph.onDrop("appendPlan",false,["a"]),"complete");
  assert.equal(graph.onDrop(null,false,["a"]),"resume");
  assert.equal(graph.onDrop("consume",false,["a"]),"ask");
});
test("冒险者与俘虏只开放当前身份允许的牌面操作",()=>{
  const action=f=>decide("encounter",{live:true,marked:false,open:true,allowed:true,full:false,
    priced:true,unlocked:true,enough:true,leader:false,duplicate:false,...f});
  assert.equal(action({open:false}),"inspect");
  assert.equal(action({allowed:false}),"closed");
  assert.equal(action({full:true}),"full");
  assert.equal(action({}),"mark");
  assert.equal(action({marked:true}),"unmark");
  assert.equal(action({live:false,priced:false}),"release");
  assert.equal(action({live:false,unlocked:false}),"locked");
  assert.equal(action({live:false,enough:false}),"poor");
  assert.equal(action({live:false}),"mob");
  assert.equal(action({live:false,leader:true}),"boss");
  assert.equal(action({live:false,leader:true,duplicate:true}),"soul");
});

function inspectionSession(){
  const {r}=session();
  const browse=r.bind("browse"),pile=r.bind("pile");
  const inspect=event=>graph.inspect(r,{browse,pile},event);
  const states=()=>[browse.state,pile.state];
  return {r,browse,pile,inspect,states};
}
test("战场候选和浏览同批进入和退出，比较中撤回一张保留候选",()=>{
  const {r,inspect,states}=inspectionSession(),seen=[];
  r.subscribe(()=>seen.push(states()));
  assert(inspect("project"));
  assert(inspect("compare"));
  assert(inspect("replace"));
  assert(inspect("remove"));
  assert(inspect("remove"));
  assert.deepEqual(seen,[["single","projected"],["pair","projected"],
    ["pair","projected"],["single","projected"],["idle","closed"]]);
  assert(!inspect("clear"));
});
test("背景退出遵循候选来源，同一事件归还原牌堆或销毁临时列",()=>{
  for(const manual of [true,false])for(const pair of [true,false]){
    const {pile,inspect,states}=inspectionSession();
    if(manual)assert(pile.send("open"));
    assert(inspect(manual?"pin":"project"));
    if(pair)assert(inspect("compare"));
    assert.deepEqual(states(),[pair?"pair":"single",manual?"borrowed":"projected"]);
    assert(inspect("clear"));
    assert.deepEqual(states(),["idle",manual?"open":"closed"]);
  }
});
test("候选转移失败不留下半开详情，拖走候选后返回不影响后来展开的牌堆",()=>{
  const {r,pile,browse,inspect,states}=inspectionSession();
  assert(!graph.transact(r,{browse,pile},"inspectPile"));
  assert.deepEqual(states(),["idle","closed"]);
  assert(pile.send("hover"));
  assert(inspect("project"));
  assert(!inspect("project"));
  assert.deepEqual(states(),["single","projected"]);
  assert(pile.send("close"));
  assert(pile.send("open"));
  assert(inspect("clear"));
  assert.deepEqual(states(),["idle","open"]);
});

test("取消提牌按原所有权恢复摊牌和槽位，提交或来源失效则清理",()=>{
  for(const state of ["open","projected","borrowed"])for(const exit of ["cancel","commit","removed"]){
    const {r,browse,pile,inspect}=inspectionSession();
    if(state!=="projected")pile.send("open");
    if(state!=="open")inspect(state==="borrowed"?"pin":"project");
    const m={browse,pile,input:r.bind("input"),carry:r.bind("carry"),choice:r.bind("choice")};
    m.input.send("press");m.choice.send("select");
    assert(graph.take(r,m,false));
    assert.equal(m.carry.state,state);
    assert.equal(m.choice.state,"parked");
    assert(!graph.take(r,m,false));
    pile.send("close");
    const effect=graph.settleCarry(r,m,exit==="commit",exit!=="removed",exit!=="removed");
    assert.equal(effect.restore,exit==="cancel");
    assert.equal(pile.state,exit==="cancel"?state:"closed");
    assert.equal(m.choice.state,exit==="cancel"?"selected":"idle");
    assert.equal(m.carry.state,"idle");
    assert.equal(graph.settleCarry(r,m,false,true,true),null);
  }
});
test("同时拿取多选和已选槽失败时，输入与槽位都不提前释放",()=>{
  const {r,pile}=inspectionSession();
  const m={pile,input:r.bind("input"),carry:r.bind("carry"),choice:r.bind("choice"),selection:r.bind("selection")};
  m.input.send("press");m.choice.send("select");
  assert(!graph.take(r,m,true));
  assert.deepEqual([m.input.state,m.choice.state,m.carry.state],["pressed","selected","idle"]);
});

test("工坊、理牌与普通浏览各只接一次点击",()=>{
  const hit=changes=>decide("railTap",{active:true,sort:false,pinned:false,manual:false,pile:false,
    work:false,ref:false,receipt:false,...changes});
  assert.equal(hit({active:false,work:true}),"pass");
  assert.equal(hit({sort:true,pinned:true,work:true,ref:true}),"pick");
  assert.equal(hit({sort:true,pinned:true,pile:true,manual:true}),"split");
  assert.equal(hit({sort:true,pile:true}),"spread");
  assert.equal(hit({work:true,ref:true}),"switch");
  assert.equal(hit({ref:true}),"leave");
  assert.equal(hit({receipt:true}),"pass");
  assert.equal(hit({}),"pick");
  for(const [state,edges] of Object.entries(graph.machines.rail)){
    assert.equal(edges.idle,"idle");
    assert.equal(edges.made,state==="merge"?"result":undefined);
  }
});
test("抽牌时经过别的堆，最终落点决定是否重新摊开来源",()=>{
  const resume=(revealed,placed,formation=false)=>decide("resumePile",{fromRow:true,revealed,placed,formation});
  assert.equal(resume(false,false,true),"skip");
  assert.equal(resume(false,true),"reopen");
  assert.equal(resume(true,true),"reopen");
  assert.equal(resume(true,false),"skip");
});

test("符文落点由来源和当前占位决定，无效目标优先取消",()=>{
  for(const pull of [false,true])for(const occupied of [false,true]){
    const input={pull,occupied,release:false,invalid:false};
    assert.equal(decide("runeDrop",input),pull?(occupied?"swap":"move"):(occupied?"replace":"insert"));
    assert.equal(decide("runeDrop",{...input,invalid:true}),"cancel");
  }
  assert.equal(decide("runeDrop",{pull:true,occupied:false,release:true,invalid:false}),"remove");
});

test("符文提交和视觉落位分离，可从落位或归位重新拿起",()=>{
  const r=registry();
  r.defineMachine("runeMotion",graph.machines.runeMotion);
  r.seal();
  const motion=r.bind("runeMotion");
  for(const [event,expected] of [
    ["lift","held"],["aim","preview"],["leave","held"],["aim","preview"],
    ["commit","landing"],["lift","held"],["cancel","returning"],
    ["lift","held"],["commit","landing"],["settle","idle"],
    ["commit","landing"],["settle","idle"]
  ]){
    assert(motion.send(event));
    assert.equal(motion.state,expected);
  }
  assert(!motion.send("settle"));
});

test("牌堆在展开期间可反向收回，交易结束后落位仍可打断",()=>{
  const {pileMotion,tableFlight}=graph.machines;
  assert.equal(pileMotion[pileMotion.closed.open].close,"closing");
  assert.equal(pileMotion.closing.settle,"closed");
  assert.equal(pileMotion.opening.arrive,"open");
  for(const event of ["commit","cancel"]){
    const state=tableFlight.idle[event];
    assert.equal(tableFlight[state].interrupt,"idle");
    assert.equal(tableFlight[state].settle,"idle");
  }
});
