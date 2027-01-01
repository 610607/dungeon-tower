// 同档、实战、无录屏。相同输入顺序，正反序轮换各版本，记录浏览器帧间隔与主线程。
const fs=require("node:fs"),assert=require("node:assert/strict"),http=require("node:http");
const {chromium}=require("playwright");
const save=fs.readFileSync("web/preview/late.save","utf8");
const files={pixi:process.env.PIXI,embedded:process.env.EMBEDDED,native:process.env.NATIVE||"dist/index.html"};
if(process.env.NATIVE_ONLY){delete files.pixi;delete files.embedded}
if(process.env.PREVIOUS_NATIVE) files.previous=process.env.PREVIOUS_NATIVE;
const pages=Object.fromEntries(Object.entries(files).map(([k,file])=>[k,fs.readFileSync(file)]));
const server=http.createServer((req,res)=>{
 const page=pages[req.url.slice(1)];
 if(!page)return res.writeHead(404).end();
 res.writeHead(200,{"Content-Type":"text/html","Content-Length":page.length});res.end(page);
});
async function measure(browser,version,round){
 const native=version==="native"||version==="previous";
 const p=await browser.newPage({viewport:{width:390,height:844}});
 try{
  const cd=await p.context().newCDPSession(p);
  await cd.send("Performance.enable");
  if(process.env.SLOW)await cd.send("Emulation.setCPUThrottlingRate",{rate:+process.env.SLOW});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.addInitScript(({native,save})=>{
    window.calls={};
    for(const [cls,methods] of [[CanvasRenderingContext2D,["drawImage","getImageData","putImageData","fillText"]],[WebGL2RenderingContext,["readPixels","texImage2D","texSubImage2D","drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]]]){
     for(const name of methods){
      const orig=cls.prototype[name];
      cls.prototype[name]=function(...a){
        calls[name]=(calls[name]||0)+1;
        if(name==="drawImage"&&a[0]?.id==="godot-stage")calls.stage=(calls.stage||0)+1;
        return orig.apply(this,a);
      };
     }
    }
    if(native)window.__nativeReview=g=>{if(!g.loadSave(save,0))throw Error("late.save");window.traceWindow?.attach(g)};
  },{native,save});
  if(process.env.NATIVE_TRACE&&native)await p.addInitScript(require("./native-trace"));
  const wall=performance.now();
  await p.goto("http://localhost:"+server.address().port+"/"+version);
  if(native)await p.waitForFunction(()=>window.TowerNative?.frame>0);
  else{
    const f=await (await p.waitForSelector("#card-table")).contentFrame();
    await f.waitForSelector("#grid>*");
    assert(await p.evaluate(save=>__import(save,0),save));
    await f.waitForSelector('#formation [data-kind="mob"][data-pos="0"]');
  }
  const startup=performance.now()-wall;
  await p.waitForTimeout(900);
  const measure=async phase=>{
   const metrics=async()=>Object.fromEntries((await cd.send("Performance.getMetrics")).metrics.map(m=>[m.name,m.value]));
   await Promise.all(p.frames().map(f=>f.evaluate(()=>window.calls={})));
   const before=await metrics();
   await p.evaluate(()=>{
     const h=window.TowerNative;
     window.sample={times:[],start:performance.now(),last:performance.now(),draws:h?.draws};
     if(window.traceWindow){sample.trace=[];traceWindow.begin()}
     function frame(){
       const now=performance.now();
       sample.times.push(now-sample.last);sample.last=now;
       if(sample.trace)sample.trace.push(traceWindow.sample());
       sample.id=requestAnimationFrame(frame);
     }
     sample.id=requestAnimationFrame(frame);
   });
   if(phase==="drag"){
     for(let j=0;j<3;j++){
       await p.mouse.move(129,143);await p.mouse.down();
       for(let i=1;i<=14;i++){
         await p.mouse.move(129+140*i/14,143+12*Math.sin(i*Math.PI/14));
         await p.waitForTimeout(18);
       }
       await p.keyboard.press("Escape");await p.waitForTimeout(80);await p.mouse.up();
       await p.waitForTimeout(410);
     }
   }else await p.waitForTimeout(2900);
   const after=await metrics();
   const result=await p.evaluate(()=>{
     cancelAnimationFrame(sample.id);
     if(sample.trace)traceWindow.stop();
     const dt=sample.last-sample.start,t=sample.times.slice().sort((a,b)=>a-b);
     const pct=q=>t[Math.ceil(q*t.length)-1];
     return {trace:sample.trace,frames:t.length,ms:dt,fps:t.length*1000/dt,p50:pct(.5),p95:pct(.95),p99:pct(.99),over50:t.filter(x=>x>50).length,
       draws:window.TowerNative?TowerNative.draws-sample.draws:null,times:sample.times};
   });
   const calls={};
   for(const f of p.frames()){
     const stats=await f.evaluate(()=>window.calls);
     for(const [k,n] of Object.entries(stats||{}))calls[k]=(calls[k]||0)+n;
   }
   result.busy=(after.TaskDuration-before.TaskDuration)*100/(after.Timestamp-before.Timestamp);
   if(native)for(const k of ["drawImage","getImageData","putImageData","fillText","readPixels"])assert(!calls[k],k);
   return {...result,calls};
  };
  const idle=await measure("idle"),drag=await measure("drag");
  assert.deepEqual(errors,[]);
  console.log(version,round,Math.round(startup),[idle,drag].map(x=>[x.fps,x.p95,x.p99,x.over50/x.frames*100,x.busy,x.draws].map(v=>v==null?null:+v.toFixed(2))),drag.calls);
  return {version,round,startup,idle,drag};
 }finally{await p.close()}
}
(async()=>{
 const results=[];
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--enable-unsafe-swiftshader"]});
 try{
  for(const [round,order] of [Object.keys(files),Object.keys(files).reverse()].slice(0,Number(process.env.ROUNDS)||2).entries()){
    for(const version of order){
      results.push(await measure(b,version,round));
      fs.writeFileSync(process.env.OUTPUT,JSON.stringify(results));
    }
  }
 }finally{await b.close();server.close()}
})();
