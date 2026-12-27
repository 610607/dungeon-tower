const {chromium}=require("playwright");
const assert=require("node:assert/strict");
async function exercise(browser,m){
 const size=m?{width:390,height:844}:{width:1280,height:800};
 const rec=process.env.RECORD;
 const p=await browser.newPage({viewport:size,isMobile:m,hasTouch:m,recordVideo:rec?{dir:rec,size}:undefined});
 const errors=[];
 p.setDefaultTimeout(8000);
 p.on("pageerror",e=>{console.log(e.message.slice(0,160));errors.push(e.message)});
 await p.goto(process.env.TABLE_URL||"http://127.0.0.1:8713/");
 const f=await (await p.waitForSelector("#card-table")).contentFrame();
 await f.waitForSelector("#grid .tile, #grid .emptyShelf");await require("./hand-open")(f);
 // 手牌开局是空的，先把要用的城务牌放进去
 await f.evaluate(()=>{for(const id of ["rune","region","set"])add(references.key("city:"+id))});
 if(!process.env.SEEDED)await p.evaluate(()=>__T.edit(s=>{
   s.feats??={};s.runes??={};s.feats.tab_rune=1;s.feats.tab_region=1;s.runes.drop_rate_1=4;s.runes.auto_open_1=1;
   s.magic=34560;s.autoOpenOn=false;s.heatMax={village:5};s.heat={village:2};s.open=["village","border"];
 }));
 const wait=n=>p.waitForTimeout(n);
 if(rec)await f.evaluate(()=>{
   addEventListener("pointerdown",e=>{
     const dot=document.createElement("i");
     (document.querySelector("dialog[open]")||document.body).append(dot);
     dot.style.cssText="pointer-events:none;position:fixed;z-index:99999;left:"+(e.clientX-15)+"px;top:"+(e.clientY-15)+"px;width:30px;height:30px;border-radius:100%;border:2px solid #fff1be;background:#ffd87a44";
     dot.animate([{transform:"scale(.5)"},{transform:"scale(1.6)",opacity:0}],460).onfinish=()=>dot.remove();
   },true);
 });
 const tap=async s=>{
   console.log(s);
   const n=f.locator(s).first();
   if(!m&&rec){await n.hover();await wait(220)}
   await n[m?"tap":"click"]();await wait(rec?950:450);
 };
 const hero="#court .flying .face";
 const focus=id=>f.waitForFunction(id=>court.state?.[0]==="详情"&&court.state[1]===id,id);
 const select=async id=>{await tap('#court [data-id="'+id+'"] .face');await focus(id)};
 const back=async()=>{await tap('#court #close');await f.waitForFunction(()=>court.state[0]==="浏览")};
 await wait(1200);
 await tap('#dock [data-tool="city:rune"]');await tap("#court [data-branch=loot]");await select("drop_rate_1");
 const cd=m?await p.context().newCDPSession(p):null;
 const send=(type,x,y)=>m?cd.send("Input.dispatchTouchEvent",{type:"touch"+type[0].toUpperCase()+type.slice(1),touchPoints:type==="end"||type==="cancel"?[]:[{x,y}]}):
   type==="start"?p.mouse.down():type==="move"?p.mouse.move(x,y):p.mouse.up();
 const count=()=>f.evaluate(()=>handTree.keys.length);
 const dragCard=async(selector,mode="place")=>{
   const b=await f.locator(selector).first().boundingBox(),initial=await count();
   let x=b.x+b.width*.5,y=b.y+b.height*.12;
   const glide=async(a,b,n)=>{
     for(let i=1;i<=n;i++){await send("move",x+(a-x)*i/n,y+(b-y)*i/n);await wait(rec?26:12)}
     x=a;y=b;
   };
   if(!m)await p.mouse.move(x,y);
   await send("start",x,y);await wait(100);
   await glide(x,y+(y>size.height-205?-65:62),5);
   await wait(220);
   assert(await f.evaluate(()=>drag?.held));
   const dock=await f.locator("#court #dock").boundingBox();
   assert(dock,"hand not shown");
   const target=await f.locator("#dock [data-entry]").first().boundingBox();
   await glide(mode==="pair"?target.x+target.width/2:size.width*.51,mode==="cancel"?size.height*.38:mode==="pair"?target.y+target.height*.5:dock.y+12,14);
   await wait(350);
   const type=await f.evaluate(()=>drag?.target?.type);
   console.log(selector,mode,type);
   assert.equal(type,mode==="repeat"?"blocked":mode==="cancel"?undefined:mode);
   if(process.env.SHOTS)await p.screenshot({path:"/tmp/drag64"+(m?"m":"d")+mode+".png"});
   await send(mode==="cancel"&&m?"cancel":"end");await wait(1050);
   assert.equal(await count(),initial+(["cancel","repeat"].includes(mode)?0:1));
   assert.equal(await f.evaluate(()=>court.state[0]),"详情");
 };
 await dragCard(hero,"cancel");
 await dragCard(hero);
 await dragCard(hero,"repeat");
 await back();await select("pack_luck_1");
 await dragCard(hero,"pair");
 await back();await tap("#court #exit");
 assert(await f.evaluate(()=>!court.active&&document.querySelector("#bench").contains(dock)));
 assert.deepEqual(errors,[]);
 await wait(650);
 await p.close();
 if(rec)console.log(await p.video().path());
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{for(const m of [false,true])if(!process.env.ONLY||process.env.ONLY===(m?"mobile":"desktop"))await exercise(b,m)}
 finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,620));process.exitCode=1});
