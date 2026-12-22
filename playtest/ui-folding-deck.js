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
 await f.waitForSelector("#grid .tile");await require("./hand-open")(f);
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
 await open("city:rune");await focus("tal:drop_rate_1");
 await tap(action);assert.equal(await p.evaluate(()=>__T.nodeLv("drop_rate_1")),5);
 await tap('.wing:not([inert]) [data-leaf="tal:pack_luck_1"]');
 await focus("tal:pack_luck_1");
 // Reverse mid-flight. Both the outgoing detail and incoming reference should
 // start the next spring at exactly their current screen-space position.
 const displacement=await f.evaluate(async()=>{
   const center=n=>{
     const r=n.getBoundingClientRect();
     return [r.left+r.width/2,r.top+r.height/2,r.width];
   };
   const before=()=>document.querySelector(".deckHero:not([inert])");
   const pick=id=>document.querySelector('.wing [data-leaf="'+id+'"]').click();
   pick("tal:drop_rate_1");
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const old=before(),start=center(old);
   const face=center(document.querySelector('.deckFlight[data-id="tal:drop_rate_1"]'));
   if(face.some((v,i)=>Math.abs(v-start[i])>1))throw Error("Reference and detail lost alignment");
   pick("tal:pack_luck_1");
   return Math.max(...center(old).map((v,i)=>Math.abs(v-start[i])));
 });
 assert(displacement<1,"Interrupted card moved "+displacement+" px");
 await f.waitForFunction(()=>!document.querySelector(".deckFlight"));
 assert.equal(await f.locator(".deckHero").count(),1);
 await focus("tal:pack_luck_1");
 await tap(hero+" .deckPin");
 assert(await f.evaluate(()=>handTree.keys.includes("ref:leaf:tal:pack_luck_1")));
 await close();
 await open("leaf:tal:pack_luck_1");await focus("tal:pack_luck_1");await close();
 await open("city:region");
 await tap('.wing:not([inert]) [data-leaf="camp:woods"]');await focus("camp:woods");
 await tap(action);assert.equal(await p.evaluate(()=>__T.campOf("village")),"woods");
 await tap(".wing.right:not([inert]) .tile");
 await tap(action);assert(await p.evaluate(()=>__T.huntInfo("village").key));
 await tap('.wing [data-leaf="camp:woods"]');await focus("camp:woods");
 await tap('.wing [data-leaf="map:village"]');await focus("map:village");
 await tap('[data-section="region/heat"]');
 const heat=await p.evaluate(()=>__T.heatOf("village"));
 await tap(action);
 assert.equal(await p.evaluate(()=>__T.heatOf("village")),heat+1);
 await close();
 await open("city:set");await tap(action);
 assert(await p.evaluate(()=>__T.state.autoOpenOn));
 await tap('.deckRail [data-leaf="auto_scrap"]');await tap(action);
 await tap(".deckTop button:last-child");await focus("auto_scrap");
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
