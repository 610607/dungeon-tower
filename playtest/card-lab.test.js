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
  drop({field:{}},bag,undefined);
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
