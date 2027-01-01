// 同一后期档。按 Godot 命中框操作，不依赖牌桌 DOM。--record 逐拍截图。
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const {chromium}=require("playwright");
const out=process.env.OUT,record=process.argv.includes("--record");
const trace=record||process.argv.includes("--trace");
const scenes=["hand","pile","field","store","court","pair","bounty","loot","runes","exchange"];
const raw=fs.readFileSync("web/preview/late.save","utf8");
async function run(browser){
 const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:Number(process.env.TABLE_DPR||1)}),errors=[];
 const cd=await p.context().newCDPSession(p);
 p.on("pageerror",e=>errors.push(e.message));
 p.on("console",m=>{if(m.type()==="error"||/SCRIPT ERROR/.test(m.text())){if(errors.length<10)console.error(m.text().slice(0,200));errors.push(m.text().slice(0,180))}});
 await p.route("http://localhost/**",r=>r.fulfill({path:process.env.NATIVE||"dist/index.html",contentType:"text/html"}));
 await p.addInitScript(raw=>{
   window.stats={};
   for(const [cls,methods] of [[CanvasRenderingContext2D,["drawImage","getImageData","putImageData","fillText"]],[WebGL2RenderingContext,["readPixels","texImage2D","texSubImage2D"]]]){
     for(const m of methods){
       const fn=cls.prototype[m];
       cls.prototype[m]=function(...args){stats[m]=(stats[m]||0)+1;return fn.apply(this,args)};
     }
   }
   window.__nativeReview=(g,h,hand)=>{
     window.inspectGame=()=>g.state;
     window.advanceContract=untilRunning=>{
       for(let i=0;i<1200;i++){
         const c=g.battleView(0).contract;
         if(untilRunning?c?.running:!c){h.probe("combat",true);return}
         g.step(.1);
       }
       throw Error("contract timeout")
     };
     const submit=h.command;
     window.submissions=[];
     h.command=payload=>{
       submissions.push(JSON.parse(payload)[0]);
       return submit.call(h,payload);
     };
     // 对照脚本从新档运行中的牌桌导入后期档，每条路径都从这个初始计数开始。
     const initialCuts=g.state.chainCut||0;
     window.setup=scene=>{
       if(!g.loadSave(raw,0))throw Error("late.save");
       if(!["runes","exchange","runeInterrupt"].includes(scene))for(let i=0;i<4;i++)g.step(.1);
       if(scene.startsWith("bounty")){g.step(60);g.edit(s=>{s.maps=5;s.mapOpen=true;s.runes.capture=1})}
       if(scene==="guests"){g.edit(s=>{s.runes.capture=1});g.release(3327)}
       if(scene==="prison")g.edit(s=>{s.runes.capture=1});
       if(scene==="loot"||scene==="repeat")g.edit(s=>{s.packs=Array.from({length:5},()=>({region:s.region,tier:2}))});
       if(scene==="reportData"){
         g.step(60);
         g.edit(s=>{
           // Supplemental layout stress only. Do not modify the reference matrix.
           const log=s.floors[0].log;
           const visit={...log.now[0],end:"captured",gain:1234567,rx:{shatter:8,unnerve:4},free:2,
             tin:[1,0,0,0,8,2,0],tout:[0,0,0,1,2,0,6]};
           const before={...visit,gain:345678,rx:{unnerve:6,fright_fire:2},tin:[0,0,0,0,3,0,2],tout:[1,0,0,0,2,3,0]};
           log.now=[visit];log.prev=[before];
           s.floors[1].log={...log,now:[{...visit,tin:[1,2,3,4,5,0,0],tout:[0,0,3,4,5,6,7]}]};
         });
       }
       if(scene==="court"||scene==="reportBook"){g.step(60);g.edit(s=>{let l=s.floors[0].log;if(l?.now?.length&&!l.prev?.length)l.prev=l.now.slice(0,2)})}
       hand([]);
       if(scene==="socketRefine")hand(["glyph:163"]);
       if(scene==="refine")hand(["glyph:116"]);
       if(scene==="workshop")g.cardWork({op:"junk",keys:["item:1836"],set:true,owners:{}});
       if(scene==="workshop")g.edit(s=>{
         const x=structuredClone(s.mobs.find(m=>m.uid===951));
         x.uid=++s.uidSeq;s.mobs.push(x);
       });
       if(["hand","longhand","handpile","edgepan","insert"].includes(scene)){
         const {cards}=JSON.parse(h.snapshot());
         const ids=Object.keys(cards).filter(k=>cards[k].kind==="mob"&&cards[k].location==="bag").slice(0,["longhand","edgepan"].includes(scene)?18:3);
         hand(scene==="insert"?[ids[0],{entries:ids.slice(1)}]:scene==="handpile"?[{entries:ids}]:ids);
       }
       if(h.probe){h.probe("freeze",true);h.probe("reset",initialCuts)}
     };
     setup("hand");
   };
 },raw);
 const launch=performance.now();
 await p.goto("http://localhost/");
 await p.waitForFunction(()=>window.TowerNative?.frame>1,null,{timeout:45000});
 const start=performance.now()-launch;
 const perf=await p.evaluate(async()=>{
    const h=TowerNative,init=stats,draws=h.draws;window.stats={};
    const times=[];let last=performance.now(),n=h.frame;
    while(times.length<90){
      await new Promise(requestAnimationFrame);
      if(h.frame!==n){const now=performance.now();times.push(now-last);last=now;n=h.frame}
    }
    const samples=times.slice().sort((a,b)=>a-b),live=stats;
    window.stats={};
    return {init,live,draws:h.draws-draws,frames:times.length,fps:1000*times.length/times.reduce((a,b)=>a+b),p95:samples[85],p99:samples[89],slow:times.filter(x=>x>50).length,times};
 });
 console.log("perf",start,JSON.stringify({...perf,times:undefined}));
 fs.mkdirSync(out,{recursive:true});
 fs.writeFileSync(out+"/perf.json",JSON.stringify({start,...perf}));
 let s,frames,dir,scene;
 const tick=async(label,n=1,save=true)=>{
   for(let i=0;i<(trace?n:1);i++){
     const raw=await p.evaluate(async count=>{
       const h=TowerNative,goal=h.frame+count;
       for(let j=0;j<count;j++)h.probe("step");
       const t=performance.now();
       while(h.frame<goal){
         await new Promise(requestAnimationFrame);
         if(performance.now()-t>30000)throw Error("no frame "+[h.frame,goal])
       }
       return h.state;
     },trace?1:n);
     s=JSON.parse(raw);
     if(save){
       if(record){
         const {data}=await cd.send("Page.captureScreenshot",{format:"png",fromSurface:true,optimizeForSpeed:false});
         require("./record-frame")(out,dir,frames.length,data);
         if(scene.startsWith("bounty")&&s.tab==="hunt"){
           // Test the rendered navigation, not just the presence of hit boxes.
           const image=require("pngjs").PNG.sync.read(Buffer.from(data,"base64"));
           for(const id of ["store","court","tokens"]){
             const [x,y,w,h]=s.boxes[id]||[id==="store"?2:id==="court"?125:272,200,id==="store"?69:id==="court"?140:116,39];
             let bright=0;
             for(let j=Math.ceil(y+6);j<y+h-6;j++)for(let i=Math.ceil(x+3);i<x+w-3;i++){
               if(image.data[(j*image.width+i)*4]>80)bright++;
             }
             assert(bright>10,"悬赏导航不可见 "+id+" "+frames.length);
           }
         }
       }
       const {boxes,...state}=s;state.boxes=Object.fromEntries(Object.entries(boxes).filter(([k])=>/^(seat|focus|hand|drag|slot|loot|spread|tray|grid)\//.test(k)));
       if(scene==="guestpan")state.hasMore=!!boxes.visitors;
       if(scene==="pair")state.rail=Object.fromEntries(Object.entries(boxes).filter(([k])=>k.startsWith("rail/")));
       if(scene==="pair"||scene==="source")state.sources=Object.fromEntries(Object.entries(boxes).filter(([k])=>k.startsWith("source/")));
       frames.push({label,...state});
     }
   }
   if(!record&&n>=10)console.log(scene,label,s.tab,s.states.browse,s.states.pile,s.states.runeMotion,s.states.loot,s.seats[0],s.first,s.scroll,s.drag,s.crew);
   return s;
 };
 const waitReader=async()=>{
   for(let i=0;i<8&&["lift","return","flip"].includes(s.reader);i++)await tick("等待归位或提牌完成",5);
   assert.equal(s.reader,s.focus.length?"detail":"list");
 };
 const pt=id=>{
   if(Array.isArray(id))return id;
   const key=id==="grid/"?"grid/"+s.first:Object.keys(s.boxes).find(k=>k===id||id.endsWith("/")&&k.startsWith(id)&&s.boxes[k][2]>0&&s.boxes[k][3]>30);
   if(!key)throw Error("missing "+id+" "+Object.keys(s.boxes).join(","));
   const [x,y,w,h]=s.boxes[key];return [x+w/2,y+h/2];
 };
 // pixi-review presses 13.5% across the reader. The socket docks at 14%.
 const runePoint=id=>{
   const key=Object.keys(s.boxes).find(k=>k.startsWith("focus/"));
   const [x,,w]=s.boxes[key];
   return [x+w*.135,pt(id)[1]];
 };
 const click=async(id,label,n=30,save=true)=>{await p.mouse.click(...pt(id));return tick(label,n,save)};
 const esc=async(label,n)=>{await p.keyboard.press("Escape");await p.mouse.up();return tick(label,n)};
 const drag=async(a,b,label,long=false)=>{
   a=pt(a);b=pt(b);await p.mouse.move(...a);await p.mouse.down();
   const m=long?9:7;
   for(let i=1;i<=m;i++){await p.mouse.move(...a.map((v,j)=>v+(b[j]-v)*i/m));await tick(label,2)}
   await tick(label,long?12:10);
 };
 const up=async(label,n)=>{await p.mouse.up();return tick(label,n)};
 const mob="seat/mob:4366";
 const failures=[];
 for(scene of (process.env.SCENES||scenes.join(",")).split(",")){
   frames=[];dir=path.join(out,scene);fs.mkdirSync(dir,{recursive:true});
   try{
     await p.evaluate(scene=>setup(scene),scene);
     await tick("ready",2,false);
     if(scene==="store"){
       for(const key of ["mob","filter","grid"])await click(key,"",2,false);
     }
     if(scene==="exchange"||scene==="runeInterrupt"){await click("seat/item:4289","",35,false);await click("expand","",35,false);await click("phrase","",16,false)}
     else await tick(scene==="runes"?"table":"初始",2);
     const seats=s.seats,first=s.first;
     switch(scene){
      case "guestpan":{
       const all=s.guests.slice(),last=all.at(-1);
       const visible=()=>Object.keys(s.boxes).filter(k=>k.startsWith("seat/visitor:")&&s.boxes[k][2]>0);
       assert(all.length>5);
       assert(!s.boxes["seat/"+last]);
       const origin=s.scroll;
       await drag("seat/"+all[3],[35,28],"斜拖来客");
       assert.equal(s.states.input,"pan");
       await up("行尾",10);
       assert.equal(s.scroll,origin);
       assert.equal(s.focus.length,0);
       assert(!visible().includes("seat/"+all[0]));
       const end=pt("seat/"+last);
       assert(Math.abs(end[0]-(288.40625+46.796875/2))<.05);
       assert(!s.boxes.visitors);
       await click([end[0]-10,end[1]],"行尾详情",25);
       assert.deepEqual(s.focus,[last]);
       await click([10,350],"退出详情",35);
       assert.equal(s.focus.length,0);
       assert.deepEqual(pt("seat/"+last),end);
       await drag("seat/"+all.at(-3),[380,190],"向右越界");
       await esc("取消",12);
       assert.equal(s.scroll,origin);
       assert.equal(s.states.input,"idle");
       assert(visible().includes("seat/"+all[0]));
       await p.mouse.move(200,80);await p.mouse.wheel(0,200);
       await p.waitForTimeout(100);await tick("滚轮浏览",5);
       assert.equal(s.scroll,origin);
       assert(!visible().includes("seat/"+all[0]));
       await cd.send("Emulation.setTouchEmulationEnabled",{enabled:true});
       try{
         for(const [x,y] of [[126,85],[191,65],[260,48],[375,28]]){
           await cd.send("Input.dispatchTouchEvent",{type:x===126?"touchStart":"touchMove",touchPoints:[{x,y}]});
           await tick("触摸斜拖",2);
         }
         assert.equal(s.states.input,"pan");
         await cd.send("Input.dispatchTouchEvent",{type:"touchCancel",touchPoints:[]});
         await tick("触摸取消",6);
         assert.equal(s.states.input,"idle");
         assert.equal(s.scroll,origin);
         assert(visible().includes("seat/"+all[0]));
       }finally{
         await cd.send("Emulation.setTouchEmulationEnabled",{enabled:false});
       }
       await click("visitors","行尾角标",4);
       assert(s.boxes.visitors);
       assert(!s.pile&&!s.focus.length);
       await tick("自动滚动落定",16);
       assert(!s.boxes.visitors);
       assert.deepEqual(pt("seat/"+last),end);
       await drag("seat/"+all.at(-3),[385,92],"拖回行首");await up("行首",6);
       await click("visitors","再次前进",4);
       await p.mouse.move(181,80);await p.mouse.down();await tick("打断自动滚动",2);
       const snapshot=visible().map(pt);
       await tick("保持行内偏移",10);assert.deepEqual(visible().map(pt),snapshot);
       await esc("取消按住",8);
       assert.equal(s.scroll,origin);
       await click("collapse","收战场",18);
       assert.equal(visible().length,0);
       await click("collapse","展开战场",18);
       assert.deepEqual(visible().map(pt),snapshot);
       break;
      }
      case "guests":{
       const all=s.guests.slice();
       assert.deepEqual(Object.keys(s.boxes).filter(k=>k.startsWith("seat/visitor:")).sort((a,b)=>s.boxes[a][0]-s.boxes[b][0]),all.slice(0,5).map(k=>"seat/"+k));
       assert(all.length>5);
       const inspect=async k=>{
         if(!s.boxes["spread/"+k]||s.boxes["spread/"+k][3]<40){
           await p.mouse.move(195,700);await p.mouse.wheel(0,500);
           await p.waitForTimeout(100);await tick("滚动来客",5);
         }
         await click("spread/"+k,"来客详情",24);
         assert.deepEqual(s.focus,[k]);
       };
       await p.mouse.move(...pt("visitors"));await p.mouse.down();
       await p.waitForTimeout(560);await up("长按摊开来客",22);
       assert.equal(s.pile,all.length);
       const active=await p.evaluate(()=>inspectGame().visitors.find(x=>!x.leader&&!x.done&&x.fi===0).id);
       const guest="visitor:"+active;
       await inspect(guest);
       await click("guest","标记降服",22);
       assert.equal(s.marked,active);assert.equal(s.pile,all.length);
       await inspect(guest);await click("guest","取消标记",22);assert(!s.marked);
       await esc("收起来客",22);assert.equal(s.pile,0);
       await click("seat/"+all[0],"俘虏",24);
       await click("guest","查看牢房",30);
       assert.equal(s.tab,"jail");assert.deepEqual(s.focus,["city:jail:378"]);
       await click([6,418],"退回牢房",20);await waitReader();
       await esc("返回原页",25);assert.equal(s.tab,"store");
       assert.equal(s.pile,0);assert.deepEqual(s.seats,seats);break}
      case "longhand":{
       const last=s.hand.at(-1)[0];
       assert(s.handLimit>0);
       await p.mouse.move(195,805);await tick("抬手",18);
       await p.mouse.wheel(0,1600);await p.waitForTimeout(90);await tick("滚到末张",22);
       assert.equal(s.handOffset,s.handLimit);
       const r=s.boxes["hand/"+last];assert(r&&r[0]+r[2]<=390);
       await click("hand/"+last,"末张详情",22);assert.deepEqual(s.focus,[last]);
       await esc("归还末张",28);assert.equal(s.handOffset,s.handLimit);
       await p.mouse.move(195,805);await p.mouse.wheel(0,-1600);await p.waitForTimeout(90);
       await tick("回到首张",20);assert.equal(s.handOffset,0);break}
      case "socketRefine":{
       const key="glyph:163";
       const current=()=>p.evaluate(k=>JSON.parse(TowerNative.details(k)),key);
       assert.deepEqual((await current()).owner,[4289,0]);
       await click("hand/"+key,"手牌查看已装符文",30);await click("more","更多",6);
       await click("op/refine","从槽位升阶",18);
       const picks=Object.keys(s.boxes).filter(k=>k.startsWith("pick/glyph:")).slice(0,2);
       assert.equal(picks.length,2);
       for(const k of picks)await click(k,"选择背包材料",10);
       await click("refine","核对宿主和升阶结果",24);
       const r=await current();
       assert.deepEqual(r.owner,[4289,0]);assert.equal(r.rarity,1);
       if(s.boxes.keepAim)await click("keepAim","保留目标",10);
       await esc("返回手牌",30);assert.deepEqual(s.hand,[[key]]);
       break}
      case "refine":{
       await click("hand/glyph:116","符文",25);await click("more","更多",6);
       await click("op/refine","升阶",14);
       for(const id of [206,241])await click("tray/glyph:"+id,"选择材料",8);
       await click("refine","升阶结果",14);
       assert.equal(await p.evaluate(()=>inspectGame().glyphs.find(x=>x.uid===116).t),2);
       if(s.boxes.keepAim)await click("keepAim","保留目标",10);
       await esc("归位",20);break}
      case "workshop":{
       const count=()=>p.evaluate(()=>inspectGame().mobs.length), before=await count();
       await click("merge","合成",7);await click("auto","自动填入",7);
       await click("confirm","预览",7);assert.equal(await count(),before);
       await click("confirm","合成结果",100);assert.equal(await count(),before-2);
       await click("take","收下",35);assert(!s.loot.length);
       await click("work","回到仓库",12);assert.equal(s.tab,"store");
       const items=()=>p.evaluate(()=>inspectGame().items.length), start=await items();
       await click("scrap","分解",7);await click("auto","填入杂物",7);
       await click("confirm","预览",8);assert.equal(await items(),start);
       await click("confirm","分解结果",10);assert.equal(await items(),start-1);
       await click("work","回到仓库",12);break}
      case "search":{
       await click("collapse","收战场",8);assert(!s.boxes[mob]);
       await click("collapse","开战场",8);assert(s.boxes[mob]);
       await click("filter","筛选",8);await click([55,255],"搜索框",3);
       await p.keyboard.type("skeleton");await tick("查牌",6);
       assert(s.first.startsWith("mob:"),s.first);
       await click("search/level","按等级",6);
       await click("search/clear","清空",6);assert.equal(s.first,first);
       await click("filter","收起",8);break}
      case "ownership":{
       const key="glyph:1030",spread="spread/"+key,ref="hand/"+key;
       const owner=()=>p.evaluate(k=>JSON.parse(TowerNative.details(k)).owner,key);
       const menu=async id=>{
         await p.mouse.click(...pt(id),{button:"right"});await tick("符文菜单",6);
         assert(s.boxes["op/owner"]&&s.boxes["op/free"]&&!s.boxes["op/take"]);
       };
       await p.evaluate(()=>{submissions.length=0});
       await p.mouse.move(194,570);await p.mouse.wheel(0,200);await p.waitForTimeout(100);
       await tick("滚动仓库",12);
       await click("grid/"+key,"展开已装符文牌堆",28);
       assert.equal(s.pile,119);assert.deepEqual(await owner(),[4366,1]);
       await click(spread,"查看已装成员",30);assert.deepEqual(s.focus,[key]);
       await click("more","更多",6);await click("op/owner","定位宿主",48);
       assert.deepEqual(s.focus,["mob:4366"]);assert(s.expanded);assert.equal(s.chosen,1);
       assert(s.boxes["slot/"+key]&&!s.boxes[spread]);
       await esc("收起宿主",30);await esc("返回牌堆",30);
       assert.equal(s.pile,119);assert(s.boxes[spread]);
       await drag(spread,[195,815],"试提已装符文",true);await esc("取消",32);
       assert.deepEqual(s.hand,[]);assert.deepEqual(await owner(),[4366,1]);
       await drag(spread,[195,815],"拖到手牌",true);await up("引用落定",34);
       assert.deepEqual(s.hand,[[key]]);assert.deepEqual(await owner(),[4366,1]);
       assert(!s.boxes["grid/"+key]&&!s.boxes[spread]);
       await menu(ref);await click("op/free","卸下符文",34);
       assert.equal(await owner(),null);assert.deepEqual(s.hand,[[key]]);
       assert.deepEqual(await p.evaluate(()=>submissions),["hand","glyph"]);
       await p.mouse.click(...pt(ref),{button:"right"});await tick("卸下后菜单",5);
       assert(!s.boxes["op/free"]&&!s.boxes["op/owner"]);
       await click("op/drop","归还仓库",28);
       assert.deepEqual(s.hand,[]);assert(s.boxes["grid/"+key]);
       break}
      case "actions":{
       await p.mouse.click(...pt(mob),{button:"right"});await tick("打开菜单",5);
       assert.equal(s.states.actions,"open");
       await click("op/lock","锁定",10);
       await p.mouse.click(...pt(mob),{button:"right"});await tick("重新打开",5);
       await click("op/unlock","解锁",10);
       await p.mouse.move(...pt(mob));await p.mouse.down();await p.waitForTimeout(540);
       await tick("长按",3);await up("松手",5);assert.equal(s.states.actions,"open");
       await click([6,530],"关闭",8);assert(!s.focus.length);
       await click(mob,"查看",20);await click("more","更多",5);
       await esc("收菜单",5);assert.equal(s.focus.length,1);
       await esc("收牌",20);assert(!s.focus.length);
       await click("pause","停战",4);assert.equal(s.states.battle,"paused");
       await click("pause","继续",4);assert.equal(s.states.battle,"running");
       break}
      case "roster":{
       const pick=async id=>{
         await waitReader();
         await click("town/city:"+id,id,14);
         await waitReader();
       };
       await click("court","城务",7);await pick("team");await pick("unit:5");
       await click("action","专精",12);assert.equal(s.tab,"spec/5");
       await pick("node:pow");await click([6,350],"退回",10);assert(!s.focus.length);
       await waitReader();await click("store","名册",10);assert.equal(s.tab,"team");
       await pick("unit:42");await click("action/2","衣橱",15);assert.equal(s.tab,"dress/42");
       await pick("outfit:skeleton");await click("action","试穿",16);
       assert(!await p.evaluate(()=>inspectGame().bosses.find(x=>x.uid===42).costumes?.base));
       const worn=()=>p.evaluate(()=>JSON.parse(TowerNative.snapshot()).cards["boss:42"].look?.outfit);
       assert.equal(await worn(),undefined);
       await pick("fitting");await click("action","穿上",15);assert.equal(s.tab,"team");
       assert.equal(await p.evaluate(()=>inspectGame().bosses.find(x=>x.uid===42).costumes.base.outfit),"skeleton");
       assert.equal(await worn(),"skeleton");
       await pick("crew");await click("clip/attack","演武",15);
       await pick("actor:ivan");await click([7,420],"还牌",14);assert(!s.focus.length);
       break}
      case "prison":{
       await click("court","城务",10);await click("town/city:jail","牢房",10);
       const id=await p.evaluate(()=>inspectGame().jail[0].id);
       const card="town/city:jail:"+id;
       await click(card,"详情",14);await waitReader();await click("action","预览",6);
       await click([7,420],"取消",14);await waitReader();assert(!s.focus.length);
       await click(card,"详情",14);await waitReader();await click("action","预览",8);
       assert.equal(await p.evaluate(()=>inspectGame().jail.length),3);
       await click("action","释放",14);assert.equal(await p.evaluate(()=>inspectGame().jail.length),2);
       break}
      case "hand":
       await p.mouse.move(193,825);await tick("展开",37);assert(s.raised);
       await p.mouse.move(195,501);await tick("收拢",52);assert(!s.raised);break;
      case "insert":{
       const [[held],[first,second]]=s.hand;
       await p.mouse.move(195,825);await tick("抬手",25);
       const hover=async()=>{
         await drag("hand/"+held,"hand/"+first,"悬停");
         assert(!s.pile);
         await tick("停留摊开",42);assert.equal(s.states.pileMotion,"open");assert.equal(s.pile,2);
       };
       await hover();await esc("取消",22);assert.deepEqual(s.hand,[[held],[first,second]]);
       assert.equal(s.states.pile,"closed");
       await hover();
       const [x,y]=pt("spread/"+first);
       await p.mouse.move(x+14,y);await tick("指定右侧",5);
       await up("中间插入",24);
       assert.deepEqual(s.hand,[[first,held,second]]);
       assert.equal(s.states.pile,"closed");
       break}
      case "edgepan":{
       const initial=s.hand;
       await p.mouse.move(195,825);await tick("展开",22);
       await drag("hand/"+initial[0][0],[384,790],"拖到右缘");
       await tick("边缘横移",110);assert.equal(s.handOffset,s.handLimit);
       await esc("取消拖动",24);assert.deepEqual(s.hand,initial);
       await tick("停止横移",24);assert.equal(s.handOffset,s.handLimit);break}
      case "organize":{
       await click("sort","进入理牌",10);
       await click("bundle","开始组堆",10);
       const bag=await p.evaluate(()=>Object.entries(JSON.parse(TowerNative.snapshot()).cards).filter(([,r])=>r.location==="bag").map(([k])=>k));
       const keys=Object.keys(s.boxes).filter(k=>k.startsWith("grid/")&&s.boxes[k][3]>80&&bag.includes(k.slice(5))).slice(0,3).map(k=>k.slice(5));
       assert.equal(keys.length,3);
       for(const k of keys)await click("grid/"+k,"多选",12);
       assert.deepEqual(s.picked,keys);assert(!s.hand.length);
       await click("bind","组堆",24);
       assert.deepEqual(s.hand,[keys]);assert.equal(s.undoCount,1);
       await click("hand/"+keys[0],"拆堆",22);
       assert.deepEqual(s.hand,keys.map(k=>[k]));
       await click("sortUndo","撤回拆堆",22);assert.deepEqual(s.hand,[keys]);
       await click("sortUndo","撤回组堆",22);assert.deepEqual(s.hand,[]);
       await click("bundle","开始选择",8);await click("grid/"+keys[0],"选择",10);
       await esc("取消选择",15);assert.equal(s.states.selection,"idle");assert(!s.picked.length);
       await click("grid/","单张收入",22);assert.equal(s.hand.length,1);
       await click("store","返回",14);assert(!s.undoCount);
       break}
      case "pilecarry":{
       const home=pt("grid/"),slot=pt("seat/item:3163"),width=s.boxes["seat/item:3163"][2];
       await click(home,"开堆",24);
       await drag("spread/"+first,slot,"预览上阵",true);
       assert.equal(s.drag,first);
       const flight=s.boxes["drag/"+first];
       assert(Math.abs(flight[2]-width)<.3);
       await esc("取消上阵",30);
       assert.equal(s.states.pile,"open");assert(s.boxes["spread/"+first]);
       await drag("spread/"+first,[195,810],"抽到手牌",true);
       assert(Math.abs(s.boxes["drag/"+first][2]-66.3)<.3);
       await up("收下单张",30);assert.deepEqual(s.hand,[[first]]);
       assert.equal(s.states.pile,"closed");
       await drag("hand/"+first,slot,"手牌上阵",true);await up("提交上阵",30);
       assert(s.boxes["seat/"+first]);assert.deepEqual(s.hand,[]);
       assert.deepEqual(await p.evaluate(()=>JSON.parse(TowerNative.snapshot()).hand),[]);
       await p.evaluate(()=>{submissions.length=0});
       await drag("seat/"+first,[195,810],"撤到手牌",true);await up("手牌落定",30);
       assert.deepEqual(s.hand,[[first]]);assert(!s.boxes["seat/"+first]);
       assert.deepEqual(await p.evaluate(()=>submissions),["withdraw"]);
       assert.deepEqual(await p.evaluate(()=>JSON.parse(TowerNative.snapshot()).hand),[first]);
       await drag("hand/"+first,slot,"再次上阵",true);await up("手牌清空",30);
       assert.deepEqual(s.hand,[]);assert(s.boxes["seat/"+first]);
       await drag("seat/"+first,[6,505],"撤回仓库",true);await up("回到仓库",30);
       assert(!s.boxes["seat/"+first]);assert.deepEqual(s.hand,[]);
       assert.equal(await p.evaluate(k=>JSON.parse(TowerNative.snapshot()).cards[k].location,first),"bag");
       break}
      case "restack":{
       const start=pt("grid/");
       await click(start,"开始摊开",4);assert.equal(s.states.pileMotion,"opening");
       await esc("折返",3);assert.equal(s.states.pileMotion,"closing");
       await click(start,"重新摊开",20);assert.equal(s.states.pileMotion,"open");
       const cards=Object.keys(s.boxes).filter(k=>k.startsWith("spread/")&&s.boxes[k][3]>65);
       assert.equal(cards.length,9);
       await click("spread/"+s.first,"借出",25);
       assert.equal(s.states.pile,"borrowed");
       const other=cards.find(k=>s.boxes[k]?.[1]>510);
       assert(other);await click(other,"切换成员",26);
       assert.deepEqual(s.focus,[other.split("/")[1]]);
       await click([8,500],"还牌",30);assert.equal(s.states.pile,"open");
       const header="spread/"+first;
       await p.mouse.move(188,590);await p.mouse.wheel(0,800);await p.waitForTimeout(120);await tick("向下滚动",10);
       assert(!s.boxes[header]);assert.equal(s.scroll,0);
       await esc("合堆",18);assert.equal(s.states.pileMotion,"closed");
       assert.deepEqual(pt("grid/"),start);break}
      case "handpile":{
       const keys=s.hand[0];assert.equal(keys.length,3);
       await p.mouse.move(195,825);await tick("抬手",22);
       await click("hand/"+keys[0],"手牌摊开",20);
       assert.equal(s.states.pileMotion,"open");
       const row=keys.map(k=>s.boxes["spread/"+k]);
       assert(row.every((r,i)=>r&&r[1]+r[3]<730&&(!i||r[0]>row[i-1][0])));
       await esc("手牌合堆",18);assert.deepEqual(s.hand,[keys]);break}
      case "pile":
       await click("grid/","摊开");assert(s.pile);
       await click("spread/"+s.first,"成员详情");assert.equal(s.focus.length,1);
       await click([8,500],"还牌",36);assert(s.pile&&!s.focus.length);
       await esc("合堆",32);assert(!s.pile);break;
      case "field":{
       // Match the original grip instead of starting at the card centre.
       const grip=id=>{const [x,y,w,h]=s.boxes[id];return [x+w*.5,y+h*.42]};
       const a=grip(mob),b=grip("seat/mob:3257");
       const stock=()=>Object.entries(s.boxes).filter(([id])=>id.startsWith("grid/"));
       const shelf=stock();
       assert(s.boxes.work);
       await drag(a,b,"预览");
       assert.equal(s.states.dock,"low");assert(!s.boxes.work);
       assert.deepEqual(stock(),shelf);
       await esc("取消归位",35);assert.deepEqual(s.seats,seats);
       assert.equal(s.states.dock,"away");assert(s.boxes.work);
       await drag(a,b,"换位");await up("落位",35);assert.equal(s.seats[0],3257);break}
      case "store":{
       await p.mouse.move(180,420);
       for(const d of [250,-250]){await p.mouse.wheel(0,d);await p.waitForTimeout(100);await tick(d>0?"下滚":"上滚",12);assert.equal(s.scroll>0,d>0)}
       const a=pt("grid/"),b=pt(mob);
       await drag(a,b,"上阵");await up("落位",35);assert.equal(s.first,"mob:4366");assert.equal("mob:"+s.seats[0],first);
       await drag(b,a,"归库");await up("落位",35);assert.deepEqual(s.seats,seats);break}
      case "reportScroll":{
       await p.setViewportSize({width:390,height:554});
       await tick("短屏",10);await click("report","短屏战报",20);
       await p.mouse.move(210,441);await p.mouse.wheel(0,840);await tick("滚至底部",16);
       assert(s.scroll>0);
       const before=s.scroll;
       await click("town/city:summary2","提起第三层",36);
       assert.equal(s.focus[0],"city:summary2");
       await p.mouse.wheel(0,-500);await tick("详情锁定背景",12);
       assert.equal(s.scroll,before);
       await click([9,300],"空白归位",36);assert.equal(s.scroll,before);
       await p.mouse.move(210,420);await p.mouse.wheel(0,-840);await tick("滚回首层",16);
       assert.equal(s.scroll,0);
       await p.setViewportSize({width:390,height:844});await tick("恢复",12);break;
      }
      case "talentBook":{
       await p.mouse.move(195,525);await p.mouse.wheel(0,190);await p.waitForTimeout(100);await tick("记录仓库位置",15);
       const shelf=s.scroll;assert(shelf>0);
       await click("court","城务",23);await click("town/city:tree","军团",28);
       assert.equal(s.shelf,shelf);
       const pos=s.scroll,read=()=>p.evaluate(()=>[inspectGame().runes.capture||0,inspectGame().magic]);
       const [lv,money]=await read();assert.equal(lv,0);
       await click("town/city:capture","降服提牌",4);
       await click("action","提牌中不可学习",36);assert.deepEqual(await read(),[lv,money]);
       await click("action","学习降服",36);assert.equal(s.folio.card,"city:capture");
       assert.deepEqual(await read(),[1,money-3000000]);
       await click("action","满级不可重购",10);assert.deepEqual(await read(),[1,money-3000000]);
       await p.keyboard.press("ArrowRight");await tick("下一张",36);assert.notEqual(s.folio.card,"city:capture");
       await p.mouse.move(150,386);await p.mouse.down();await p.mouse.move(254,388,{steps:4});await p.mouse.up();
       await tick("横滑返回",36);assert.equal(s.folio.card,"city:capture");
       await click([6,440],"空白退出",42);assert.equal(s.reader,"list");assert.equal(s.scroll,pos);
       await p.mouse.move(195,540);await p.mouse.wheel(0,240);await p.waitForTimeout(100);await tick("向下滚动",15);
       const moved=s.scroll;assert(moved>pos);
       for(const id of ["loot","greed","expand","legion"])await click("branch/"+id,"切换分支 "+id,14);
       assert.equal(s.scroll,moved);
       await click("store","返回城务",20);await click("town/city:tree","重返军团",20);
       assert.equal(s.scroll,moved);
       await esc("退出天赋树",16);await esc("返回仓库",16);
       assert.equal(s.tab,"store");assert.equal(s.scroll,shelf);break;
      }
      case "reportData":{
       await click("report","直达战报",26);
       for(const [id,title] of [["gold0","赏金"],["rx0","反应"],["tag0","同列状态"],["tag1","双列状态"]]){
         await click("town/city:"+id,title,34);assert.equal(s.folio.card,"city:"+id);
         await click("action",title+"换装前",29);assert(s.folio.back);
         await esc("退出背面",32);assert.equal(s.reader,"list");assert(!s.back);
       }
       break;
      }
      case "reportBook":{
       await click("court","城务",23);await click("town/city:report","楼层战报",28);
       assert(s.boxes["town/city:summary2"]&&!s.boxes["town/city:gold2"]);
       await click("town/city:summary2","空楼层",34);
       assert(!s.boxes["action/1"]);assert(!s.back);
       await click([10,448],"空白退出",32);
       await click("town/city:summary0","留存详情",32);
       await click("action","查看换装前",34);
       assert(s.folio.back);assert.equal(s.reader,"detail");
       const arrow=async(dir,label,n)=>{await p.keyboard.press(dir);await tick(label,n)};
       await arrow("ArrowRight","保持背面切换赏金",36);
       assert.equal(s.folio.card,"city:gold0");assert(s.folio.back);
       await click("action/1","本层目标",64);assert.equal(s.tab,"goal/0");assert.equal(s.focus[0],"city:goal0");
       await click("action","返回原战报",64);assert.equal(s.tab,"report");assert(s.folio.back);assert.equal(s.folio.card,"city:gold0");
       await click("action","切回当前",6);assert.equal(s.reader,"flip");
       await arrow("ArrowRight","翻面期间切换反应",48);
       assert.equal(s.folio.card,"city:rx0");assert(!s.folio.back);
       await click("action","反应翻面",30);assert(s.folio.back);
       await p.mouse.move(254,388);await p.mouse.down();await p.mouse.move(150,385,{steps:4});await p.mouse.up();
       await tick("横扫切换状态",38);assert.equal(s.folio.card,"city:tag0");assert(s.folio.back);
       await click("action","状态翻面",6);await click([6,440],"翻面时请求收起",54);
       assert(!s.focus.length&&!s.back);assert.equal(s.reader,"list");
       await click("town/city:gold0","再次提牌",36);
       await click("action/1","再次查看目标",64);
       await click([10,440],"点空白返回原列表",42);assert.equal(s.tab,"report");assert(!s.focus.length);
       await click("store","返回城务",20);assert.equal(s.tab,"court");break;
      }
      case "court":
       await click("court","城务",23);
       for(const [k,id] of [["tree","capture"],["report","gold0"]]){
         await click("town/city:"+k,k==="tree"?"天赋树":"战报",28);
         await click("town/city:"+id,"提牌",42);assert.equal(s.focus[0],"city:"+id);
         if(k==="report"){await click("action","翻面",38);assert(s.back)}
         await click([7,420],"退回一层",42);assert(!s.focus.length);await click("store","返回城务",18);
       }break;
      case "bountyWin":{
       await click("court","城务",23);await click("town/city:hunt","悬赏",28);
       const chief="town/city:mage",prize="town/city:loot:item:prism";
       await click(prize,"查看棱镜",38);await click("action","换焦到法师",40);
       assert.equal(s.focus[0],"city:mage");
       await click("action/1","连战",55);
       assert.equal(s.maps,4);assert.equal(s.bounty.planned,3);
       await p.evaluate(()=>advanceContract(true));await tick("法师进场",5);
       await click(chief,"查看挑战",40);await click("action","打完本场",8);
       assert.equal(s.bounty.planned,1);
       await esc("收起",42);
       await click("town/city:hunter","查看随从",42);await click("action","收起随从",42);
       assert.equal(s.focus.length,0);
       const y=s.bounty.members[prize.slice(5)][1],before=s.bounty.message;
       await p.evaluate(()=>advanceContract(false));await tick("专属装备入库",10);
       assert.equal(s.crew.length,0);assert.notEqual(s.bounty.message,before);
       assert(s.bounty.members[prize.slice(5)][1]<y-4.8);
       await tick("等待撤队",16);assert(s.boxes["town/city:hunter"]);
       await tick("奖励归位",58);assert(!s.boxes["town/city:hunter"]);assert.equal(s.bounty.planned,0);
       await click(prize,"查看奖励",38);await click([14,440],"空白收起",43);assert.equal(s.focus.length,0);
       break;
      }
      case "bountyQueue":{
       await click("court","城务",23);await click("town/city:hunt","悬赏",28);
       const leader="town/city:priest";
       await click(leader,"牧师",42);await click("action/1","三场",55);
       assert.equal(s.maps,4);assert.equal(s.crew[0],"priest");assert.equal(s.bounty.planned,3);
       await click(leader,"排队",42);await click("action","退令保留详情",10);
       assert.equal(s.maps,5);assert(s.boxes["action/1"]);assert.equal(s.bounty.planned,3);
       await click("action","重试",40);
       assert.equal(s.maps,4);assert.equal(s.bounty.planned,1);
       await click(leader,"再次排队",42);await click("action","再次退令",10);
       await click("action/1","核对撤队",8);assert.equal(s.maps,5);
       await click("action/1","撤队归位",60);assert.equal(s.maps,4);
       assert.deepEqual(s.crew,[]);assert.equal(s.bounty.planned,0);
       assert(!s.boxes["town/city:hunter"]);assert(s.boxes[leader]);break;
      }
      case "bounty":
       await click("court","城务",23);await click("town/city:hunt","悬赏",28);
       await click("town/city:knight","查看悬赏",42);await click("action","接取与让位",68);
       assert.deepEqual(s.crew,["knight","hunter","novice"]);assert.equal(s.maps,4);await click("store","归位",18);break;
      case "source":{
       const original="mob:4366",peer="mob:5354",next="mob:4268";
       const source=k=>"source/"+k;
       const rect=k=>s.boxes[source(k)];
       await p.evaluate(()=>{submissions.length=0});
       await click(mob,"查看战场牌",36);
       assert(rect(original)&&!s.boxes["tray/"+original]);
       await click("compare","展开候选排",36);
       assert.deepEqual(s.focus,[original,peer]);
       assert(Math.abs(rect(original)[0]-320)<1);
       assert(Math.abs(rect(peer)[0]-259)<1);
       assert(Math.abs(s.boxes["tray/"+next][0]-229)<1);
       const first=rect(original),second=rect(peer);
       assert(first[1]>second[1]);
       await click("base/1","切换基准",28);
       assert(rect(original)[1]<rect(peer)[1]);
       assert(Math.abs(rect(peer)[0]-second[0])<.15);
       await click("base/0","切回基准",28);
       const [x,y]=s.boxes["tray/"+next];
       await click([x+12,y+27],"点候选替换",30);
       assert.deepEqual(s.focus,[original,next]);
       assert(rect(next)&&!rect(peer)&&s.boxes["tray/"+peer]);
       await drag(source(next),[380,735],"从来源位置滑动",true);
       await up("松手保留比较",34);
       assert(!s.drag&&s.focus.length===2);
       assert(!rect(original)||rect(original)[0]===0||rect(original)[0]>first[0]+4);
       await click("base/1","找回另一张",34);
       assert(rect(original)[2]>56);
       const remaining=rect(original);
       await click(source(next),"只收起一侧",1);
       assert(Math.abs(rect(original)[0]-remaining[0])<2,"移除一侧不能重发整排");
       await tick("保留另一侧",34);
       assert.deepEqual(s.focus,[original]);assert.equal(s.anchor,0);
       await click(source(original),"收起单牌",34);
       assert(!s.focus.length);assert.deepEqual(s.seats,seats);
       assert.deepEqual(await p.evaluate(()=>submissions),[]);
       break}
      case "pairTap":{
       await click(mob,"单牌");
       const tray=Object.entries(s.boxes).filter(([id])=>id.startsWith("tray/mob:"));
       assert(tray.length>3);
       const first=tray.sort((a,b)=>b[1][0]-a[1][0])[0];
       assert.equal(first[0],"tray/mob:5354");
       // Reserve one pitch for the lifted seat without drawing a duplicate.
       assert(Math.abs(first[1][0]-288)<1);
       assert(!s.boxes["tray/mob:4366"]);
       await click("compare","比较");
       const keys=s.focus.slice();
       assert.deepEqual(keys,["mob:4366","mob:5354"]);
       const pointOn=(i,y)=>{
         const [x,top,w,h]=s.boxes["focus/"+keys[i]];
         return [x+.5*w,top+h*y];
       };
       assert(s.boxes.swap);
       await click(pointOn(1,.4),"点头像设基准",8);
       assert.equal(s.anchor,1);
       assert(!s.expanded&&!s.boxes.swap);
       await click(pointOn(1,.72),"展开途中",4);
       assert(s.expanded&&s.foldProgress>0&&s.foldProgress<1);
       await click("base/0","中途换基准",2);
       assert(s.anchor===0&&s.expanded&&s.foldProgress<1);
       await click("expand","反向收起",4);
       assert(!s.expanded&&s.foldProgress>0);
       await click("base/1","还原基准",3);
       assert.equal(s.anchor,1);
       await click(pointOn(1,.72),"点正文展开",30);
       assert(s.expanded);
       for(const i of [0,1]){
         await click("more/"+i,"两侧操作",4);
         assert.equal(s.states.actions,"open");
         assert(s.boxes["op/lock"]||s.boxes["op/unlock"]);
         assert.equal(!!s.boxes["op/withdraw"],i===0);
         await esc("仅关闭菜单",4);
         assert(s.expanded&&s.anchor===1);
         assert.deepEqual(s.focus,keys);
       }
       await click(pointOn(0,.56),"读词条",4);
       assert(s.expanded&&s.anchor===1);
       await click(pointOn(1,.06),"点标题收起",30);
       assert(!s.expanded);
       await click(pointOn(0,.39),"还原基准",6);
       assert(s.boxes.swap);
       assert.equal(s.anchor,0);
       assert.deepEqual(s.focus,keys);
       await click([5,500],"返回",40);
       assert.deepEqual(s.focus,[]);
       assert.deepEqual(s.seats,seats);
       break;
      }
      case "pair":
       await click(mob,"单牌");await click("compare","双牌");assert.equal(s.focus.length,2);
       await click("expand","对照展开",40);assert(s.expanded);assert.equal(s.foldProgress,1);
       await click("base/1","切基准",20);assert.equal(s.anchor,1);
       await click("base/0","反切",18);await click("expand","双牌收起",38);assert.equal(s.foldProgress,0);
       await click("swap","换上",42);assert.equal(s.seats[0],5354);break;
      case "repeat":{
       const box=pt("pack"),priorScroll=s.scroll;
       await click(box,"开箱",3);
       assert.equal(s.states.loot,"revealing");
       await click(box,"跳过发牌",3);
       assert.equal(s.states.loot,"shown");assert.equal(s.packs,4);
       assert(!s.boxes.pack,"露出的宝箱不能穿透点击");
       await p.mouse.move(210,435);await p.mouse.wheel(0,240);
       await tick("手势隔离",5);
       await drag([100,361],[100,205],"拖过奖励");
       await up("松手",5);
       assert.equal(s.scroll,priorScroll);assert.equal(s.packs,4);
       assert.equal(s.states.input,"idle");assert.equal(s.states.loot,"shown");
       await click("again","再开一箱",100);
       assert.equal(s.packs,3);assert.equal(s.states.loot,"shown");
       const keys=s.loot.slice(),pos=pt("take");assert(keys.length);
       await click(pos,"收下",3);
       assert.deepEqual(s.returningRewards,keys);
       assert.equal(s.states.loot,"stowing");
       await click(pos,"重复触摸",3);assert.equal(s.packs,3);
       await tick("落定",36);assert.equal(s.states.loot,"idle");
       assert.deepEqual(s.returningRewards,[]);assert.equal(s.packs,3);break}
      case "loot":{
       const chest=pt("pack"),start=frames.length;
       await click(chest,"开箱与翻牌",100);assert.equal(s.packs,4);assert.equal(s.states.loot,"shown");
       if(trace){
         assert.equal(s.loot.length,2);
         const turns=[];
         for(const key of s.loot){
           const path=frames.slice(start).map(f=>f.boxes["loot/"+key]);
           const [x,y,w,h]=path[0];
           assert(Math.hypot(x+w/2-chest[0],y+h/2-chest[1])<.01,"从实际宝箱中心出牌");
           const edge=path.findIndex(box=>box[2]<3);
           assert(edge>0&&edge<path.length-1,"必须经过翻面窄边");
           assert(path.at(-1)[2]>100&&path.at(-1)[1]>200,"奖励牌在战场下方落定");
           turns.push(edge);
         }
         assert.notEqual(turns[0],turns[1],"按顺序翻牌");
       }
       await click("take","收下与归库",42);assert(!s.loot.length);assert.equal(s.states.loot,"idle");break}
      case "singleFold":{
       await click("seat/item:4289","详情",35);
       const before=s.slots;
       const title=()=>{
         const [x,y,w]=s.boxes["focus/item:4289"];
         return [x+w*.5,y+18];
       };
       await click("expand","展开途中",7);
       assert(s.foldProgress>.7&&s.foldProgress<.8);
       assert(!Object.keys(s.boxes).some(k=>k.startsWith("slot/")||k.startsWith("socket/")));
       await click(title(),"半途收起",5);
       assert(!s.expanded&&s.foldProgress>0&&s.foldProgress<.7);
       await click("expand","再次展开",42);
       const slot="slot/glyph:580";
       assert.equal(s.phraseMix,1);
       const reading=s.boxes[slot];
       await click("phrase","转到编辑",6);
       assert(s.phraseMix>0&&s.phraseMix<1);
       await click("phrase","恢复阅读",20);
       assert.equal(s.phraseMix,1);
       assert(Math.abs(s.boxes[slot][0]-reading[0])<.1);
       await click(slot,"点句中印记",20);
       assert.equal(s.phraseMix,0);
       const [x,,w]=s.boxes["focus/item:4289"],[sx,,sw]=s.boxes[slot];
       assert(Math.abs(sx+sw/2-x-.14*w)<.1);
       await click(title(),"合拢",42);
       assert(!s.expanded&&s.foldProgress===0&&s.chosen===-1);
       assert(!s.boxes[slot]&&!s.boxes.phrase);
       assert.deepEqual(s.slots,before);
       await click("expand","再打开",6);
       await click([5,500],"空白退出",34);
       assert.deepEqual(s.focus,[]);
       assert.equal(s.foldProgress,0);
       break;
     }
     case "runes":
       await drag(mob,[178,420],"carry",true);await esc("return",34);await click(mob,"focus",38);
       await p.mouse.move(...pt("focus/"));await tick("foil",6);await click([5,500],"close",36);
       await click("seat/item:4289","item",36);await click("expand","fold",42);assert.equal(s.phraseMix,1);
       await click("phrase","edit",32);
       assert.equal(s.phraseMix,0);
       const cardWidth=Math.min(104,Math.max(57,Math.min(390*.23,844*.13)));
       const fanHeight=cardWidth*152/112+41;
       await drag(runePoint("slot/glyph:163"),[195,844-fanHeight*.6],"lift",true);await up("remove",48);assert.equal(s.slots[0][2].rune,null);
       const [x,y,w,h]=s.boxes["tray/glyph:163"];
       assert(Math.abs(x+w*.5-157.55)<1,"returned rune must stay by the release point");
       await drag([x+w*.5,y+h*.4],runePoint("socket/0"),"aim",true);await up("insert",48);assert.equal(s.slots[0][2].rune,163);break;
      case "runeInterrupt":{
       const before=s.slots;
       const held="slot/glyph:163", returner="slot/glyph:580";
       const count=()=>p.evaluate(()=>submissions.filter(cmd=>cmd==="glyph").length);
       const initial=await count();
       await drag(held,returner,"交换",true);
       await up("回填",5);
       assert.equal(s.states.runeMotion,"landing");
       assert.equal(s.slots[0][2].rune,580);
       await click("undo","回填中撤销",2);
       assert(!s.runePoses,"undo must stop the old sheet handoff");
       assert.deepEqual(s.slots,before);
       await tick("等待交还",32);
       assert.deepEqual(s.slots,before);
       assert.equal(await count(),initial+2);
       await drag(held,returner,"再交换",true);
       await up("回填",3);
       await p.mouse.move(...pt(returner));
       await p.mouse.down();
       await p.mouse.move(145,383);
       await tick("途中提起",2);
       assert.equal(s.drag,"glyph:580");
       assert.equal(s.states.runeMotion,"preview");
       assert.deepEqual(s.previews,{"0":"glyph:163","4":"glyph:580"});
       await esc("取消再提",30);
       assert.equal(s.slots[0][2].rune,580);
       assert.equal(s.states.runeMotion,"idle");
       assert.equal(await count(),initial+3);
       await click("undo","撤销",35);
       assert.deepEqual(s.slots,before);
       await drag(held,returner,"最后一次交换",true);
       await up("回填",2);
       await click([5,500],"点空白退出",36);
       assert.deepEqual(s.focus,[]);
       assert.equal(s.states.runeMotion,"idle");
       assert(!Object.keys(s.boxes).some(k=>k.startsWith("slot/")||k.startsWith("drag/")));
       assert.equal(await count(),initial+5);
       break;
      }
      case "exchange":
       for(const cancel of [true,false]){
         await click("slot/glyph:573","选择槽位",16);
         assert.equal(s.chosen,cancel?1:-1);
         assert.equal(s.intent,null);
         await drag(runePoint("slot/glyph:163"),runePoint("slot/glyph:580"),cancel?"互换预览":"再次提牌",true);
         assert.equal(s.states.runeMotion,"preview");
         assert.deepEqual(s.previews,{"0":"glyph:580","4":"glyph:163"});
         assert.equal(s.chosen,-1);
         assert.equal(s.intent,"swap");
         assert.equal(s.slots[0][2].rune,163);
         if(cancel){await esc("取消互换",48);assert.equal(s.slots[0][2].rune,163)}
         else{await up("双符文让位落定",48);assert.equal(s.slots[0][2].rune,580)}
         assert.deepEqual(s.previews,{});
         assert.equal(s.chosen,cancel?1:-1);
         assert.equal(s.intent,null);
       }
       await click("undo","撤销互换",48);assert.equal(s.slots[0][2].rune,163);break;
     }
     assert.equal(s.states.trade,"idle");assert.equal(s.states.input,"idle");
     if(trace)require("./native-transitions")(scene,frames);
     console.log("OK",scene,frames.length);
   }catch(e){failures.push(scene);console.error(scene,e.stack?.slice(0,650))}
   fs.writeFileSync(dir+"/frames.json",JSON.stringify(frames));
   if(!record)await p.screenshot({path:dir+"/end.png"});
 }
 const counts=await p.evaluate(()=>stats);
 console.log("calls",counts,errors.length,failures);
 fs.writeFileSync(out+"/results.json",JSON.stringify({errors,failures,counts}));
 for(const m of ["readPixels","drawImage","getImageData","putImageData","fillText"])assert.equal(counts[m]||0,0,m);
 assert.deepEqual(failures,[]);assert.deepEqual(errors,[]);
}
(async()=>{
 assert(out,"OUT");
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--enable-unsafe-swiftshader"]});
 try{await run(b)}finally{await b.close()}
})();
