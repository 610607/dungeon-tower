// 无录屏。固定模拟时步，逐拍等待真实浏览器帧。记录包含 Godot 和合成调度的间隔。
const fs=require("node:fs"),assert=require("node:assert/strict");
const {chromium}=require("playwright");
const save=fs.readFileSync("web/preview/late.save","utf8");
const versions={current:process.env.NATIVE||"dist/index.html"};
if(process.env.PREVIOUS_NATIVE)versions.previous=process.env.PREVIOUS_NATIVE;
if(process.env.REFERENCE_NATIVE)versions.reference=process.env.REFERENCE_NATIVE;
async function run(browser,version){
 const p=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 p.on("console",m=>{if(/SCRIPT ERROR/.test(m.text()))errors.push(m.text())});
 await p.route("http://localhost/**",r=>r.fulfill({path:versions[version],contentType:"text/html"}));
 if(process.env.NATIVE_TRACE)await p.addInitScript(require("./native-trace"));
 await p.addInitScript(raw=>{
   window.__nativeReview=(g,h,hand)=>{
     if(!g.loadSave(raw,0))throw Error("late.save");
     window.traceWindow?.attach(g);
     hand([]);
     window.prepare=()=>{h.probe("freeze",true);h.probe("reset")};
   }
 },save);
 await p.goto("http://localhost/");
 await p.waitForFunction(()=>window.TowerNative?.frame>1);
 await p.evaluate(()=>prepare());
 const records={};
 let state;
 async function advance(n,label){
   const result=await p.evaluate(async n=>{
     const h=TowerNative,times=[],trace=[];
     window.traceWindow?.begin();
     let last=performance.now(),draws=h.draws;
     for(let i=0;i<n;i++){
       const start=h.frame;
       h.probe("step");
       do{
         await new Promise(requestAnimationFrame);
         if(performance.now()-last>10000)throw Error("Godot frame timeout");
       }while(h.frame<=start);
       const now=performance.now();
       times.push(now-last);
       if(window.traceWindow)trace.push({...traceWindow.sample(),progress:JSON.parse(h.state).foldProgress});
       last=now;
     }
     window.traceWindow?.stop();
     return {times,trace,draws:h.draws-draws,state:JSON.parse(h.state)};
   },n);
   state=result.state;
   if(label){
     const {times,draws}=result;
     const sorted=[...times].sort((a,b)=>a-b);
     records[label]={times,draws,p95:sorted[Math.ceil(n*.95)-1],over50:times.filter(t=>t>50).length,mean:times.reduce((x,y)=>x+y)/n};
     if(result.trace.length)records[label].trace=result.trace;
   }
 }
 async function tap(id,label,n=40){
   const [x,y,w,h]=state.boxes[id];
   await p.mouse.click(x+w/2,y+h/2);
   await advance(n,label);
 }
 await advance(6);
 await tap("seat/item:4289");
 await tap("expand","singleOpen");
 assert(state.expanded&&state.boxes["slot/glyph:163"]);
 const [x,y,w]=state.boxes["focus/item:4289"];
 await p.mouse.click(x+w*.5,y+18);
 await advance(40,"singleClose");
 assert(!state.expanded&&state.focus.length===1&&!state.boxes["slot/glyph:163"]);
 await tap("back");
 await tap("seat/mob:4366");
 await tap("compare");
 assert.equal(state.focus.length,2);
 await tap("expand","pairOpen");
 assert.equal(state.foldProgress,1);
 await tap("expand","pairClose");
 assert.equal(state.foldProgress,0);
 await p.close();
 assert.deepEqual(errors,[]);
 return {version,records};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--enable-unsafe-swiftshader"]});
 try{
   const order=Object.keys(versions),runs=[];
   for(const key of [...order,...order.reverse()]){
     const data=await run(browser,key);
     runs.push(data);
     console.log(key,Object.entries(data.records).map(([event,r])=>[event,r.p95,r.over50]));
     fs.writeFileSync(process.env.OUTPUT||"detail-performance.json",JSON.stringify(runs));
   }
 }finally{await browser.close()}
})();
