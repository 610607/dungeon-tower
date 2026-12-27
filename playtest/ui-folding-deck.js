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
 const hero=".deckHero:not([inert])",action=hero+" .leafActions button:last-child";
 const open=async id=>{await tap('#dock [data-tool="'+id+'"]');await f.waitForFunction(()=>foldingDeck.state==="open")};
 const close=async()=>{await tap(".deckTop button:first-of-type");await f.waitForFunction(()=>!foldingDeck.active)};
 const focus=async id=>assert.equal(await f.locator(hero).getAttribute("data-id"),id);
 await wait(1200);
 const settled=id=>f.waitForFunction(id=>court.state?.[0]===(id?"详情":"浏览")&&court.state[1]===id,id);
 const select=async id=>{await tap('#court [data-id="'+id+'"] .face');await settled(id)};
 const leave=async()=>{await tap("#court #close");await settled(null)};
 const exit=async()=>{await tap("#court #exit");await f.waitForFunction(()=>!court.active)};
 const pay="#court .flying .cost";
 await tap('#dock [data-tool="city:rune"]');
 await tap('#court [data-branch=loot]');
 await select("drop_rate_1");
 await tap(pay);assert.equal(await p.evaluate(()=>__T.nodeLv("drop_rate_1")),5);
 await leave();
 await select("pack_luck_1");
 // 同一张牌在归位途中重新提起，不可换实体或跳到起点。
 const delta=await f.evaluate(async()=>{
   const root=document.querySelector("#court>div").shadowRoot;
   const card=root.querySelector(".flying");
   root.querySelector("#close").click();
   await new Promise(r=>requestAnimationFrame(r));
   const a=card.getBoundingClientRect();
   card.querySelector(".face").click();
   const b=card.getBoundingClientRect();
   return Math.hypot(a.x-b.x,a.y-b.y,a.width-b.width);
 });
 assert(delta<1);await settled("pack_luck_1");
 assert.equal(await f.locator("#court .flying").count(),1);
 await tap("#court .pin");
 assert(await f.evaluate(()=>handTree.keys.includes("ref:leaf:tal:pack_luck_1")));
 await leave();await exit();
 await tap('#dock [data-tool="leaf:tal:pack_luck_1"]');await settled("pack_luck_1");
 await leave();await exit();
 await tap('#dock [data-tool="city:region"]');
 await select("camp:woods");await tap(pay);await settled(null);
 assert.equal(await p.evaluate(()=>__T.campOf("village")),"woods");
 await tap('#court [data-id^="loot:"] .face');
 await tap(pay);assert(await p.evaluate(()=>__T.huntInfo("village").key));
 await leave();await select("map:village");await leave();
 await select("heat");
 const heat=await p.evaluate(()=>__T.heatOf("village"));
 await tap(pay+".second");
 assert.equal(await p.evaluate(()=>__T.heatOf("village")),heat+1);
 await leave();await exit();
 await open("city:set");await tap(action);
 assert(await p.evaluate(()=>__T.state.autoOpenOn));
 await tap('.deckRail [data-leaf="auto_scrap"]');await tap(action);
 await f.waitForFunction(()=>court.state?.[0]==="详情"&&court.state[1].startsWith("auto_scrap"));
 await leave();await exit();await focus("auto_scrap");
 await tap('[data-section="set/prefs"]');
 await tap('.deckRail [data-leaf="quick"]');await tap(action);
 assert(!await f.evaluate(()=>host.quick));
 await tap('[data-section="set/saves"]');
 assert.equal(JSON.parse(await f.locator("#save-box").inputValue()).format,"tower-table-1");
 if(!rec){
   await tap('.deckRail [data-leaf="save_import"]');
   await f.locator("#save-box").fill("invalid");
   await tap(action);await tap("#review button.active");
   assert.equal(await f.locator("#folio output").innerText(),await f.evaluate(()=>host.text("save_bad")));
   assert.equal(await f.evaluate(()=>foldingDeck.state),"open");
 }
 await tap('.deckRail [data-leaf="reset"]');await tap(action);await tap("#review button:first-child");
 await focus("reset");await close();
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
