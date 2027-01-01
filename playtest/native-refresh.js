// Compare new and full layout on identical live combat steps (outside the frozen matrix).
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const subframes=process.env.COMBAT_FRAMES==="1";
// Hold a seat across several combat ticks without crossing another target.
const hold=process.env.COMBAT_HOLD==="1";
const withHand=process.env.COMBAT_HAND==="1";
const release=hold?28:15;
const steps=release+5;
const save=fs.readFileSync("web/preview/late.save","utf8");
async function capture(browser,full,build){
 const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:Number(process.env.COMBAT_DPR||1)});
 const errors=[],frames=[];
 try{
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error"||m.text().includes("SCRIPT ERROR"))errors.push(m.text().slice(0,140))});
  await p.route("http://localhost/**",r=>r.fulfill({path:build||process.env.NATIVE||"dist/index.html",contentType:"text/html"}));
  if(subframes)await p.addInitScript(require("./native-trace"));
  await p.addInitScript(({raw,withHand})=>{
   window.__nativeMeasure=(tick,layout,stepUs,layoutUs,actorUs,cacheUs,field,stock,reuse=false)=>{
    window.latest={tick,layout,field,stock,reuse,layoutUs};
   };
   window.__nativeReview=(g,h,hand)=>{
    window.restart=()=>{
     h.probe("freeze",true);
     if(!g.loadSave(raw,0))throw Error("late.save");
     if(withHand){
      const {cards}=JSON.parse(h.snapshot());
      const ids=Object.keys(cards).filter(k=>cards[k].kind==="mob"&&cards[k].location==="bag").slice(0,3);
      hand(ids);
     }else hand([]);
     h.probe("reset");
    };
   };
  },{raw:save,withHand});
  await p.goto("http://localhost/");
  await p.waitForFunction(()=>window.TowerNative?.frame>1,null,{timeout:60000});
  await p.evaluate(()=>restart());
  const step=(count,combat)=>p.evaluate(async({count,combat,full})=>{
   const h=TowerNative,goal=h.frame+count;
   window.latest=null;
   if(combat)h.probe("combat",full);
   for(let i=0;i<count;i++)h.probe("step");
   const limit=performance.now()+15000;
   while(h.frame<goal){
    if(performance.now()>limit)throw Error("combat clock");
    await new Promise(requestAnimationFrame);
   }
   return {state:JSON.parse(h.state),activity:window.latest};
  },{count,combat,full});
  await step(4,false);
  if(subframes)await p.evaluate(()=>traceWindow.begin());
  const record=async result=>{
   const png=await p.screenshot();
   const draws=subframes?await p.evaluate(()=>traceWindow.sample().drawCalls):null;
   frames.push({...result,png,draws});
  };
  for(let i=0;i<steps;i++){
   if(i===8){await p.mouse.move(129,144);await p.mouse.down()}
   if(i>=8&&i<release)await p.mouse.move(hold?169:151+(i-8)*18,146);
   if(i===release){await p.keyboard.press("Escape");await p.mouse.up()}
   const result=await step(1,true);
   assert(result.activity?.tick&&result.activity.field,"battle cache must refresh");
   if(full)assert(result.activity.layout);
   if(withHand)assert.equal(result.state.hand.length,3);
   if(i>=8&&i<release)assert.equal(result.state.drag,"mob:4366");
   await record(result);
   if(subframes){
    for(let j=1;j<5;j++){
     const sample=await step(1,false);
     await record(sample);
    }
   }else await step(4,false);
  }
  assert.deepEqual(errors,[]);
  return frames;
 }finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--enable-unsafe-swiftshader"]});
 try{
  const full=await capture(b,!process.env.MATCH_LAYOUT,process.env.REFERENCE_TABLE),reused=await capture(b,false);
  const fast=reused.filter(s=>s.activity?.tick&&!s.activity.layout);
  assert(fast.length>0);
  assert.equal(reused.length,steps*(subframes?5:1));
  assert.equal(full.length,reused.length);
  const changed=[];
  for(let i=0;i<full.length;i++){
   const a=full[i],z=reused[i];
   assert.deepEqual(a.state,z.state,"state "+i);
   if(!a.png.equals(z.png)){
    if(process.env.OUT)for(const [name,val] of [["full",a],["fast",z]])
      fs.writeFileSync(process.env.OUT+"/"+name+i+".png",val.png);
    changed.push(i);
   }
  }
  if(process.env.OUT){
   const requests=full.flatMap((a,i)=>{
    const b=reused[i];
    if(!a.activity)return [];
    return [[i,+a.activity.stock,+b.activity.stock,+a.activity.layout,+b.activity.layout,+a.activity.tick,+a.activity.reuse,+b.activity.reuse,a.activity.layoutUs,b.activity.layoutUs]];
   });
   fs.writeFileSync(process.env.OUT+"/refresh.csv","frame,referenceStock,currentStock,referenceLayout,currentLayout,combatStep,referenceReuse,currentReuse,referenceUs,currentUs\n"+requests.map(row=>row.join(",")).join("\n")+"\n");
   console.log("stock requests",...[1,2].map(k=>requests.reduce((sum,row)=>sum+row[k],0)));
  }
  if(subframes){
   if(!hold){
    // The script never crosses into the warehouse. Neither the cancellation
    // nor the end of the return flight should invalidate its cached image.
    const start=release*5;
    const end=reused.findIndex((f,i)=>i>start&&!f.state.flights["mob:4366"]);
    assert(reused[start].state.flights["mob:4366"]&&end>start,"missing return flight");
    for(const i of [start,end]){
     assert.equal(reused[i].activity?.stock,false,"warehouse redraw on seat return at "+i);
    }
   }
   const counts=full.map((a,i)=>[i,a.draws,reused[i].draws,Number(!changed.includes(i))]);
   if(process.env.OUT)fs.writeFileSync(process.env.OUT+"/combat.csv","frame,reference,current,equal\n"+counts.map(row=>row.join(",")).join("\n")+"\n");
   for(const tick of [true,false]){
    const rows=counts.filter(([i])=>(i%5===0)===tick);
    console.log(tick?"combat step":"between steps",...[1,2].map(k=>rows.reduce((n,r)=>n+r[k],0)));
   }
  }
  assert.deepEqual(changed,[],"changed frames "+changed.join(","));
  console.log("OK combat",full.length,"reused",fast.length,"stock cache updates",fast.filter(s=>s.activity.stock).length);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
