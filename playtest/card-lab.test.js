const {test}=require("node:test");
const assert=require("node:assert/strict");
const CardTable=require("../web/card-lab/model");
const cards=require("../web/card-lab/sample.json");
test("选孔与选牌顺序无关，卸下恢复原词条",()=>{
  for(const slotFirst of [true,false]){
    const t=new CardTable(cards.map(c=>({...c,effects:c.values})));
    const actions=[()=>t.pickCard("poison"),()=>t.pickSlot("wolf/effect")];
    if(slotFirst)actions.reverse();
    assert.equal(actions[0](),false);
    assert.equal(actions[1](),true);
    assert.equal(t.line("wolf")[2].text,2);
    assert(t.release("wolf/effect"));
    assert.equal(t.line("wolf")[2].text,1);
    assert.equal(t.places.get("poison"),"hand");
  }
});
test("同图符文保留独立身份，过期交换不能覆盖新归属",()=>{
  const t=new CardTable([...cards,{...cards[1],id:"ice2"}]);
  const a="wolf/target",b="wolf/when";
  assert(t.commit(t.plan("ice",a)));
  const old=t.plan("burn",a);
  assert(t.commit(t.plan("ice2",b)));
  assert(t.commit(t.plan("ice",b)));
  assert(!t.commit(old));
  assert.equal(t.at(a),"ice2");
  assert.equal(t.at(b),"ice");
  assert(t.commit(t.plan("burn",a)));
  assert.equal(t.places.get("ice2"),"hand");
  assert.equal(t.at(a),"burn");
});
test("牌的能力与归属限制在同一处判定",()=>{
  const t=new CardTable(cards);
  assert.equal(t.plan("wolf","wolf/target"),null);
  assert.equal(t.plan("ice","wolf/invalid"),null);
  assert.equal(t.plan("ice","hand"),null);
  assert.equal(t.plan("missing","wolf/target"),null);
});
test("同名孔位跨页、跨牌独立，固定位置拒绝镶嵌",()=>{
  const t=new CardTable(cards);
  assert.equal(t.plan("ice","brazier/when"),null);
  assert.equal(t.plan("ice","wolf/3/when"),null);
  assert.equal(t.slots.size,17);
  for(const [id,key] of [["ice","wolf/effect"],["attack","wolf/1/effect"],["burn","wolf/2/effect"],["fear","brazier/effect"]])
    assert(t.commit(t.plan(id,key)));
  assert(t.commit(t.plan("ice","wolf/2/effect")));
  assert.deepEqual([0,1,2].map(i=>t.at(t.place("wolf",i,"effect"))),["burn","attack","ice"]);
  assert.equal(t.at("brazier/effect"),"fear");
});
test("双向换位检查两端资格，孔位始终跟随部下",()=>{
  const t=new CardTable(cards,[{key:"field",count:2,accepts:"deploy"},{key:"bag",count:3,accepts:"store"}]);
  for(const [id,key] of [["wolf","field/0"],["fox","bag/0"],["brazier","bag/1"],["ice","wolf/2/target"]])
    assert(t.commit(t.plan(id,key)));
  assert.equal(t.plan("wolf","bag/1"),null);
  assert.equal(t.plan("ice","field/1"),null);
  assert.equal(t.release("field/0"),false);
  for(const [id,key] of [["wolf","bag/0"],["fox","bag/2"],["wolf","field/1"],["fox","field/1"]])
    assert(t.commit(t.plan(id,key)));
  assert.equal(t.at("field/1"),"fox");
  assert.equal(t.at("bag/2"),"wolf");
  assert.equal(t.at("wolf/2/target"),"ice");
});
test("Rust 符文快照按 uid 读牌，孔位序号与展示顺序无关",()=>{
  const read=require("../web/card-lab/glyphs");
  const ice={uid:1,id:"ice",lock:true,t:3,v:3,talent:0};
  const other={...ice,uid:2,talent:2};
  const snapshot={glyphs:[ice],mobs:[{uid:8,lines:[{},{when:{rune:other}}]}],
    items:[{uid:9,lines:[{do:{rune:{...ice,uid:3}},cond:{rune:{...ice,uid:4}}}]}]};
  const all=read(snapshot);
  assert.equal(all[0].glyph,ice);
  assert.equal(all[1].glyph,other);
  assert.deepEqual(all.map(c=>c.owner?.pos),[undefined,5,0,1]);
  assert.deepEqual(all.map(c=>c.owner?.slot),[undefined,"when","effect","target"]);
  assert.throws(()=>read({...snapshot,glyphs:[other]}),/glyph-2/);
});
test("样机页面只消费卡牌组件，手牌和仓库不得自行复制画布",()=>{
  const {readFileSync,readdirSync}=require("node:fs");
  const dir=__dirname+"/../web/card-lab/";
  for(const name of readdirSync(dir).filter(n=>n.endsWith(".js"))){
    const source=readFileSync(dir+name,"utf8");
    assert.doesNotMatch(source,/\bCardPhysics\b/,name);
    if(["warehouse.js","hand.js"].includes(name))
      assert.doesNotMatch(source,/\.(drawImage|toDataURL|cloneNode)\s*\(/,name);
  }
});
test("卡牌从悬停进入抓取时保留惯性，减弱动效时直接定位",()=>{
  const source=["card-physics","card-kit"].map(name=>
    require("node:fs").readFileSync(__dirname+"/../web/ui/"+name+".js","utf8")).join("\n");
  const kit=require("node:vm").runInNewContext(source+"\nCardKit",{performance:{now:()=>84}});
  const b=kit.body({}),pos={x:0,y:0},vel={x:0,y:0};
  kit.advance(b,pos,vel,{x:40,y:0},100,.016,{lift:1});
  const x=pos.x;
  assert(x>0&&x<40);
  kit.advance(b,pos,vel,{x,y:0},116,.016,{held:true});
  assert(pos.x>x);
  kit.advance(b,pos,vel,{x:77,y:0},132,.016,{reduced:true});
  assert.equal(pos.x,77);
});
test("原牌桌和仓库共用底边孔位与手机精调",()=>{
  const read=name=>require("node:fs").readFileSync(__dirname+"/../web/ui/card-kit/"+name+".js","utf8");
  const api=require("node:vm").runInNewContext(
    read("marks")+"\n"+read("sockets")+"\n({rimIndex,fineSlot,rimX})",
    {clamp:(n,a,b)=>Math.max(a,Math.min(b,n))});
  for(const width of [58,78,114,144]){
    const v={pos:{w:width,h:width*1.36},stack:[1,2,3],fold:{t:0}};
    for(let i=0;i<9;i++){
      const u=.5+api.rimX(Math.floor(i/3),3,i%3)/144;
      assert.equal(api.rimIndex(v,{u,v:.98},true),i);
    }
    const aim={view:v,index:4,current:4,x:184};
    assert.equal(api.fineSlot(aim,192,{clientWidth:390}),4);
    assert.equal(api.fineSlot(aim,209,{clientWidth:390}),5);
  }
});
test("统一会话拒绝穿透、迟到松手和重复提交",()=>{
  const code=require("node:fs").readFileSync(__dirname+"/../web/ui/card-session.js","utf8");
  const session=require("node:vm").runInNewContext(code+"\ncreateCardSession()",{clearTimeout});
  let capture=null,writes=0,leaves=0;
  const view={
    setPointerCapture:id=>capture=id,hasPointerCapture:id=>id===capture,
    releasePointerCapture:()=>capture=null
  };
  session.registerView(view,"glyph:2");
  const start=()=>session.begin(view,{pointerId:1,isPrimary:true,button:0},{});
  session.registerContainer("socket",{
    resolve:(_,hit)=>hit?{type:hit,snap:{w:26}}:null,
    leave:()=>leaves++,commit:()=>++writes
  });
  session.registerContainer("hand",{resolve:()=>({type:"pair"}),commit:()=>++writes});
  const d=start();
  assert.equal(start(),null);
  session.preview(d,"socket");assert.equal(d.snap.w,26);
  session.preview(d,null);assert.equal(d.snap,null);assert.equal(leaves,1);
  assert.equal(session.commit(d,"blocked"),null);
  assert.equal(writes,0);assert.equal(capture,null);
  const next=start();
  assert.equal(session.commit(d,"socket"),null);
  assert.equal(session.commit(next,"socket").result,1);
  assert.equal(session.commit(next,"socket"),null);
  assert.equal(writes,1);
  session.cancel(start());assert.equal(capture,null);
});
test("牌堆落位时指针静止不摊牌，再移动恢复悬停",()=>{
  const code=require("node:fs").readFileSync(__dirname+"/../web/ui/card-session.js","utf8");
  const session=require("node:vm").runInNewContext(code+"\ncreateCardSession()",{clearTimeout});
  const node={setPointerCapture(){},hasPointerCapture:()=>false};
  const e={pointerId:3,isPrimary:true,button:0,pointerType:"mouse",clientX:420,clientY:645};
  session.registerView(node,"glyph:1");
  const d=session.begin(node,e,{held:true,x:e.clientX,pointerY:e.clientY});
  session.settle(d);
  assert.equal(session.canHover(e),false);
  assert.equal(session.canHover({...e,clientX:421}),false);
  assert.equal(session.canHover({...e,clientX:424}),true);
  assert.equal(session.canHover(e),true);
});

test("任意牌数仓库最多两行，手牌一行，窄屏允许溢出拨动",()=>{
  const code=require("node:fs").readFileSync(__dirname+"/../web/ui/card-spread-layout.js","utf8");
  const layout=require("node:vm").runInNewContext(code+"\nspreadGeometry");
  for(const single of [false,true])for(const width of [320,390,1100])for(const count of [1,2,5,6,9,18,130]){
    const {cards,rect,pitch,w}=layout({single,width,count,height:280,cx:width-50,cy:220,cardWidth:110,left:2,right:1,inset:0});
    assert.equal(cards.length,count);
    assert(new Set(cards.map(c=>c.y)).size<=(single?1:2));
    assert(rect.x>=-.01&&rect.x+rect.w<=width+.01);
    assert(pitch<w&&pitch>w/2);
    if(count===130)assert(cards[0].x>width);
  }
});

test("双卡共用折叠目标和拖动进度，换牌继承，清空后还原",()=>{
  const code=require("node:fs").readFileSync(__dirname+"/../web/ui/card-focus.js","utf8");
  const group=require("node:vm").runInNewContext(code+"\ncreateFoldGroup()");
  const host=()=>({hasSlots:true,setFold(v){this.open=v},foldTo(t){this.t=t}});
  const a=host(),b=host(),c=host();
  group.attach([a,b]);group.set(true);group.scrub(.47);
  assert(a.open&&b.open&&a.t===.47&&b.t===.47);
  group.attach([a,c]);assert(c.open);
  group.set(false);assert(!a.open&&!c.open&&b.open);
  group.set(true);group.attach([{hasSlots:false}]);group.attach([a]);assert(!a.open);
});

test("悬停静止时停止施力，同坐标事件不会重新激发",()=>{
  const code=require("node:fs").readFileSync(__dirname+"/../web/ui/card-kit.js","utf8");
  const motion=require("node:vm").runInNewContext(code+"\nCardKit.hoverMotion()");
  assert.equal(motion.strength(0),0);
  assert(motion.sample(11,18,0));
  assert(motion.strength(90)>0);
  assert(!motion.sample(11,18,171));
  assert.equal(motion.strength(220),0);
  assert(motion.sample(12,18,221));
  assert(motion.strength(221)>0);
});

test("比较态保留完整候选牌，牌距随可用宽度变化",()=>{
  const code=require("node:fs").readFileSync(__dirname+"/../web/ui/card-spread-layout.js","utf8");
  const layout=require("node:vm").runInNewContext(code+"\nspreadGeometry");
  const fan=width=>layout({width,height:480,cx:185,cy:240,cardWidth:112,count:9,single:false,inset:352});
  for(const width of [320,375,600,1100]){
    const {rail,h,cards}=fan(width);
    assert(rail&&cards.every(c=>c.y+c.dy-7>=352&&c.y+c.dy+h<=480));
    assert.equal(new Set(cards.map(c=>c.y)).size,1);
  }
  assert(fan(375).pitch<fan(1100).pitch);
});

test("向左摊牌保留封面和等级，选中牌的右邻让出完整牌宽",()=>{
  const code=require("node:fs").readFileSync(__dirname+"/../web/ui/card-spread-layout.js","utf8");
  const layout=require("node:vm").runInNewContext(code+"\nspreadGeometry");
  for(const width of [320,375,1100])for(const count of [5,9,18,130])for(const inset of [0,352]){
    const selected=[2,4];
    const {cards,w}=layout({width,height:480,cx:180,cy:240,cardWidth:112,count,single:false,inset,selected});
    for(const [i,c] of cards.entries()){
      if(!i||cards[i-1].y!==c.y)assert.equal(c.x,cards[0].x);
      else assert(cards[i-1].x-c.x>w*(selected.includes(i)?1:.5));
    }
  }
});

test("按载荷路由，覆盖仓库、手牌、阵位、孔位和取消，注册顺序不改变结果",()=>{
  const read=name=>require("node:fs").readFileSync(__dirname+"/../web/"+name+".js","utf8");
  const {session,cardRoutes,cardSource}=require("node:vm").runInNewContext(
    read("ui/card-session")+"\n"+read("ui/interaction-policy")+"\n"+read("card-lab/interaction-graph")+"\nconst decideInput=compileDecisions(interactionGraph.tables);\n"+read("card-lab/flow")+"\n({session:createCardSession(),cardRoutes,cardSource})",{clearTimeout});
  let writes=0;
  const view={setPointerCapture(){},hasPointerCapture(){return false}};
  session.registerView(view,"id");
  for(const id of new Set(Object.values(cardRoutes).flat())){
    session.registerContainer(id,{
      resolve:(_,targets)=>targets[id]?{type:targets[id]}:null,
      commit:()=>++writes
    });
  }
  session.setRoutes(cardSource,cardRoutes);
  const drop=(origin,targets,expected,cancel=false)=>{
    const n=writes;
    const d=session.begin(view,{pointerId:1,isPrimary:true,button:0},origin);
    const t=session.preview(d,targets);
    assert.equal(t?.type,expected);
    if(cancel)session.cancel(d);else session.commit(d,targets);
    assert.equal(writes,n+Number(!cancel&&!!expected&&expected!=="blocked"));
    assert.equal(session.active,null);
  };
  drop({folio:true},{leafSocket:"insert",collection:"place"},"insert");
  drop({folio:true},{leafSocket:"blocked",collection:"place"},"blocked");
  const bag={return:"remove",collection:"compose"};
  for(const path of [[0],[3,2,0]]){
    drop({path},bag,"remove");
    drop({path},bag,"remove",true);
    drop({path},{...bag,socket:"blocked"},"blocked");
    drop({path},{...bag,socket:"socket"},"socket");
    drop({path},{...bag,shelf:"bookmark"},"bookmark");
    drop({path},{...bag,formation:"deploy"},"deploy");
    drop({path,pull:{}},bag,undefined);
    drop({path,pull:{}},{...bag,socket:"release"},"release");
    drop({path},{collection:"place"},"place");
    drop({path},null,undefined);
  }
  drop({field:{}},{...bag,formation:"withdraw"},"withdraw");
  drop({field:{}},{return:"remove"},undefined);
  drop({field:{}},{collection:"place"},"place");
  drop({field:{}},{collection:"pair"},"pair");
  drop({field:{}},{collection:"place"},"place",true);
  drop({},bag,"compose");
  drop({},{return:"remove"},undefined);
});

test("候选行沿牌列连续拨动，向手牌斜拉时提起原牌",()=>{
  const src=require("node:fs").readFileSync(__dirname+"/../web/ui/card-browse.js","utf8");
  const axis=require("node:vm").runInNewContext(src+"\nrailGesture");
  for(const dir of [1,-1]){
    assert.equal(axis(dir*5,3),"pending");
    assert.equal(axis(dir*10,4),"pending");
    assert.equal(axis(dir*10,2),"browse");
    assert.equal(axis(dir*10,8),"lift");
    assert.equal(axis(dir*184,142),"lift");
    assert.equal(axis(dir*90,1),"browse");
  }
});

test("收展交接期间关闭命中，反向沿同一条轨迹回到底边",()=>{
  const src=require("node:fs").readFileSync(__dirname+"/../web/ui/card-kit/marks.js","utf8");
  const {runePresentation,gemFlight}=require("node:vm").runInNewContext(src+"\n({runePresentation,gemFlight})",
    {W:320,H:436,clamp:(v,min,max)=>Math.max(min,Math.min(v,max))});
  const geo={step:41,leaves:[154,304,454].map(y=>({y,a:0,bend:0}))};
  const frames=[0,.018,.06,.25,.5,.939,.94,1].map(t=>{
    const {phase,rim,icon}=runePresentation(t);
    assert.equal(phase,t<=.018?"rim":t<.94?"transfer":"leaf");
    assert.equal(rim+icon,1);
    return [t,gemFlight(t,geo,2,1)];
  });
  assert.equal(frames[0][1].size,12);
  assert.equal(frames.at(-1)[1].x,43);
  assert.equal(frames.at(-1)[1].y,454);
  for(const [t,at] of frames.reverse())assert.deepEqual(gemFlight(t,geo,2,1),at);
});

test("符文动效按种类、元素、默认依次选择，方向随提交传入",()=>{
  const source=require("node:fs").readFileSync(__dirname+"/../web/card-lab/rune-vfx.js","utf8");
  const create=require("node:vm").runInNewContext(source+"\ncreateRuneVfx");
  const glyph={kind:"glyph",id:"sense-frost",effect:"ice"};
  const fx=create({byEffect:{ice:{inRate:.75}},byId:{"sense-frost":{outRate:1.2,fadeMs:200}}});
  assert.equal(fx.resolve(glyph).outRate,1.2);
  assert.equal(fx.resolve({...glyph,id:"other"}).inRate,.75);
  assert.equal(fx.resolve({...glyph,kind:"mob"}),null);
  assert.equal(fx.resolve({kind:"glyph",effect:"constructor"}),null);
  assert.equal(create().cue(glyph,true),null);
  assert.equal(fx.cue(glyph,true).inward,true);
  assert.equal(fx.cue(glyph,false).inward,false);
  assert.equal(fx.cue(glyph,true).profile.fadeMs,200);
  for(const p of [{inRate:NaN},{outRate:0},{fadeMs:601},{paint:1}])
    assert.throws(()=>create({byEffect:{ice:p}}),/runeVfx/);
});

test("符文变形倍率只影响牌宽，抓点位置和速度不变",()=>{
  const source=require("node:fs").readFileSync(__dirname+"/../web/ui/card-physics.js","utf8");
  const {Body}=require("node:vm").runInNewContext(source+"\nCardPhysics");
  function run(rate){
    const body=new Body({},0),p={x:0,y:0,w:90},v={x:0,y:0,w:0};
    body.resize(p,v,{x:100,y:10,w:34},.016,rate);
    return [p.w,p.x,p.y,v.x,v.y];
  }
  const normal=run(),slow=run(.75),fast=run(1.3);
  assert.deepEqual(normal,run(1));
  assert(slow[0]>normal[0]&&normal[0]>fast[0]);
  assert.deepEqual(normal.slice(1),slow.slice(1));
  assert.deepEqual(normal.slice(1),fast.slice(1));
});

test("闪光只读取物理更新后的终态，不会再次推进折页",()=>{
  const source=["card-layout","card-deck","card-presentation","card-rewards","card-kit"].map(f=>require("node:fs").readFileSync(__dirname+"/../web/ui/"+f+".js","utf8")).join("\n");
  const calls=[],frames=[];
  const kit=require("node:vm").runInNewContext(source+"\nCardKit",{
    cardGPU:{flush:()=>calls.push("flush")},requestAnimationFrame:run=>frames.push(run)
  });
  const light=now=>{
    calls.push("light"+now);
    if(now===16)kit.present.after(light);
  };
  kit.present.after(light);
  kit.present.frame(now=>{calls.push("fold"+now);kit.present.after(light)});
  frames.shift()(16);
  frames.shift()(32);
  assert.deepEqual(calls,["fold16","light16","flush","light32","flush"]);
  assert.equal(frames.length,0);
});

function presentationFixture(timers={}){
  const frames=[];
  const source=["card-layout","card-deck","card-rewards","card-presentation","card-kit"].map(name=>
    require("node:fs").readFileSync(__dirname+"/../web/ui/"+name+".js","utf8")).join("\n");
  const api=require("node:vm").runInNewContext(source+"\nCardKit.present",{
    ...timers,performance:{now:()=>0},requestAnimationFrame:f=>frames.push(f),reportError:e=>{throw e}
  });
  return {api,frames};
}
test("表现层先更新实体再采样效果，同一拍可撤回后续动作",()=>{
  const {api,frames}=presentationFixture(),order=[];
  api.after(()=>order.push("光"));
  api.next(()=>{order.push("牌");api.cancel(ticket)});
  const ticket=api.next(()=>order.push("旧牌"));
  assert.equal(frames.length,1);
  frames.shift()(16);
  assert.deepEqual(order,["牌","光"]);
});
test("反馈被替换后旧回调不清除新反馈，减弱动效时拒绝只闪红",async()=>{
  const {api}=presentationFixture();
  const node={isConnected:true,contains:()=>false,animate(keys){
    let cancel;
    const finished=new Promise((_,reject)=>cancel=reject);
    return {keys,finished,cancel};
  }};
  api.cue(node,"land");
  api.cue(node,"reject");
  await Promise.resolve();
  assert.equal(api.inspect().length,1);
  assert.equal(api.inspect()[0].event,"reject");
  api.setQuiet(()=>true);
  assert.equal(api.inspect().length,0);
  const {keys}=api.cue(node,"reject");
  assert(keys.every(k=>k.translate==="0px 0"));
  assert(keys.some(k=>k.filter.includes("#ff302a")));
  api.stop(node);
  assert.equal(api.inspect().length,0);
});
test("翻面只在侧边交接一次，中断后不留边光也不提交完成",()=>{
  const {api,frames}=presentationFixture(),sides=[],css=new Map();
  const el={node:{style:{setProperty:(k,v)=>css.set(k,v),removeProperty:k=>css.delete(k)}},canvas:{style:{}}};
  const start=()=>api.flip(el,"red",false,v=>sides.push(v),()=>sides.push("完成"));
  const cancel=start();
  frames.shift()(16);
  cancel();
  frames.shift()(32);
  assert.equal(css.size,0);
  assert.equal(el.canvas.style.transform,"");
  assert.deepEqual(sides,[]);
  start();
  for(let i=1;frames.length&&i<100;i++)frames.shift()(i*16);
  assert.deepEqual(sides,[true,"完成"]);
  assert.equal(css.size,0);
});
test("牌桌页面禁止直接创建动画或访问绘制后端，城务共用提牌调度",()=>{
  const fs=require("node:fs"),base=__dirname+"/../web/card-lab/";
  for(const file of fs.readdirSync(base,{recursive:true}).filter(n=>n.endsWith(".js"))){
    const code=fs.readFileSync(base+file,"utf8");
    assert.doesNotMatch(code,/\.animate\s*\(|\bcardGPU\b|\bPIXI\.|CardKit\.(render|frame|draw|turn)\b/,file);
    if(!["machines.js","views.js","hand.js"].includes(file))assert.doesNotMatch(code,/\brequestAnimationFrame\b/,file);
    if(file.startsWith("court/"))assert.doesNotMatch(code,/\bsetTimeout\b/,file);
    if(/^court\/(ledger|talents|route|bounty)\.js$/.test(file))assert.match(code,/CardKit\.present\.reader\(/,file);
  }
});
test("连续换焦从当前牌位续接，收回与页面退出不再抢焦",()=>{
  const {api,frames}=presentationFixture(),events=[];
  const classes={toggle(){},add(){},remove(){}};
  let selected="a",finish=false;
  const main={classList:classes,append(){}},section={},shade={};
  const make=id=>({x:{id},face:{setAttribute(){},focus(){events.push(id)}},
    node:{style:{},classList:classes},home:{append(){events.push("归"+id)}},
    body:{resize(p,v,target){if(finish)Object.assign(p,target);else p.x+=10}}});
  const cards={a:make("a"),b:make("b")};
  const reader=api.reader({main,section,shade,selected:()=>selected,lookup:id=>cards[id],
    home:()=>({x:0,y:0,w:40,h:60,f:0}),focus:()=>({x:100,y:20,w:80,h:120,f:1}),
    draw(){},lock(){},arrive(){},settled(){events.push("静止")}});
  reader.shift(null,"a");
  const pose=cards.a.p;
  selected="b";reader.shift("a","b");
  assert.equal(cards.a.p,pose);
  assert.equal(frames.length,1);
  assert.equal(reader.size,2);
  finish=true;frames.shift()(16);
  assert.deepEqual(events,["归a","b"]);
  assert.equal(section.inert,true);
  selected=null;reader.shift("b",null);
  assert.deepEqual(events,["归a","b","归b","静止"]);
  assert.equal(shade.inert,true);
  finish=false;selected="a";reader.shift(null,"a");
  reader.dispose();finish=true;frames.shift()(32);
  assert.equal(reader.size,0);
  assert.equal(events.length,4);
});
test("共用卡牌组件由表现层调度，拨牌移出边缘即撤回连续滚动",()=>{
  const fs=require("node:fs"),base=__dirname+"/../web/ui/";
  const files=["card-browse.js","card-stack.js",...fs.readdirSync(base+"card-kit").filter(n=>n.endsWith(".js")).map(n=>"card-kit/"+n)];
  for(const file of files){
    assert.doesNotMatch(fs.readFileSync(base+file,"utf8"),/\.style(?:\.\w+\s*=|\.setProperty\()|\b(?:request|cancel)AnimationFrame\b|\.animate\s*\(|\bcardGPU\b|\bPIXI\./,file);
  }
  const {api,frames}=presentationFixture(),row={scrollLeft:0,getBoundingClientRect:()=>({left:0,width:200,right:200})};
  const create=require("node:vm").runInNewContext(fs.readFileSync(base+"card-browse.js","utf8")+"\ncreateCardBrowse",{
    CardKit:{present:api},document:{elementFromPoint:()=>null}
  });
  const browse=create({stride:()=>30,clear(){}});
  browse.start(row,100,0,false);
  browse.move(199,0);
  assert(row.scrollLeft>0);
  const x=row.scrollLeft;
  browse.move(100,0);
  frames.shift()(16);
  assert.equal(row.scrollLeft,x);
  browse.move(199,0);
  const end=row.scrollLeft;
  browse.finish();
  frames.shift()(32);
  assert.equal(row.scrollLeft,end);
  assert.equal(frames.length,0);
});

test("正式牌桌的动态布局和关键帧必须由表现层提供",()=>{
  const fs=require("node:fs"),dir=__dirname+"/../web/card-lab/";
  const read=name=>fs.readFileSync(dir+name,"utf8");
  const css=read("../ui/card-motion.css")+read("../ui/card-court-motion.css");
  const tokens=new Map([...css.matchAll(/--motion-([\w-]+):([^;]+);/g)].map(m=>[m[1],m[2]]));
  const referenced=new Set();
  for(const file of fs.readdirSync(dir,{recursive:true})){
    if(file.endsWith(".js")){
      assert.doesNotMatch(read(file),/\.style\b|setAttribute\(["']style["']/,file);
    }
    if(!/\.(css|html)$/.test(file))continue;
    const source=read(file);
    assert.doesNotMatch(source,/@keyframes\b/,file);
    for(const [,value] of source.matchAll(/(?:transition|animation)\s*:\s*([^;}]+)/g)){
      if(/^none(?:!important)?$/.test(value.trim()))continue;
      const name=value.trim().match(/^var\(--motion-([\w-]+)\)$/)?.[1];
      assert(tokens.has(name),file+" "+value);
      referenced.add(name);
    }
  }
  assert.deepEqual(referenced,new Set(tokens.keys()));
  for(const [,name] of css.matchAll(/@keyframes\s+(\w+)/g)){
    assert([...tokens.values()].some(value=>value.startsWith(name+" ")),name);
  }
});
test("城务焦点与归位跟随容器重排，符文让位框和实际样式同步",()=>{
  const {api}=presentationFixture(),layout=api.layout;
  const main={clientWidth:390,clientHeight:600,getBoundingClientRect:()=>({x:20,y:110})};
  const card={home:{getBoundingClientRect:()=>({x:50,y:200,width:80,height:110})}};
  assert.deepEqual({...layout.home(main,card)},{x:70,y:145,w:80,h:110,f:0});
  const big=layout.focus(main);
  assert.equal(big.x,195);assert.equal(big.y,300);
  main.clientHeight=330;
  assert(layout.focus(main).w<big.w);
  const paper={style:{}},node={getBoundingClientRect:()=>({left:30,top:7,width:160})};
  for(const progress of [0,.5,1]){
    const p=layout.aside(paper,node,{x:60,y:80},progress);
    assert.deepEqual([p.x,p.y,p.w],[paper.style.left,paper.style.top,paper.style.width].map(parseFloat));
    assert.equal(p.w,17-3.5*progress);
  }
});
test("停留中途重抓可取消，减弱动效仍执行收尾通知",()=>{
  const timers=[],canceled=[],events=[];
  const {api}=presentationFixture({
    setTimeout(fn,ms){timers.push({fn,ms});return timers.length-1},
    clearTimeout(id){canceled.push(id)}
  });
  const old=api.hold("handSuccess",()=>events.push("旧"));
  api.cancel(old);
  api.setQuiet(()=>true);
  api.hold("handCancel",()=>events.push("归位"));
  assert.deepEqual(timers.map(t=>t.ms),[650,0]);
  assert.deepEqual(canceled,[0]);
  for(const t of timers)t.fn();
  assert.deepEqual(events,["归位"]);
});
