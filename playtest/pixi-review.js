// 两种模式分开跑。固定时钟逐帧录制，或真实时钟测量（期间不截图）。
const recordPage=require("./record-page");
const fs=require("node:fs"),assert=require("node:assert/strict"),{chromium}=require("playwright");
const out=process.env.SHOTS||"../review/pixi2",record=process.argv.includes("--record");
const native=process.argv.includes("--godot");
const exchange=process.argv.includes("--exchange");
if(exchange&&(!native||(!record&&!process.argv.includes("--verify"))))throw Error("互换录制需要 --godot --record");
const pair=native?["before","godot"]:["canvas","pixi"];
async function exercise(browser,name,round){
  const pixi=name!=="canvas",dir=out+"/"+name;
  fs.mkdirSync(dir,{recursive:true});
  const options={viewport:{width:390,height:844}};
  const p=record?await recordPage(browser,options):await browser.newPage(options);
  const errors=[],frames=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.route("http://localhost/**",r=>r.fulfill({path:name==="before"?process.env.BEFORE:pixi?(name==="godot"&&process.env.TABLE_HTML)||process.env.BUILD||"dist/embedded.html":process.env.ORIGINAL||"dist/canvas.html",contentType:"text/html"}));
  const wait=ms=>record?recordPage.advance(p,ms):p.waitForTimeout(ms);
  const launch=performance.now();
  if(name==="godot")await require("./open-table")(p,record?n=>wait(n*16):null);
  else await p.goto("http://localhost/");
  await wait(160);
  const f=await (await p.waitForSelector("#card-table")).contentFrame();
  await f.waitForSelector("#grid>*");
  const readyMs=performance.now()-launch;
  // 浏览器导航耗时会让两个 iframe 的输入落到不同的帧内时刻。
  if(record){
    const delay=(native?1024:320)-await f.evaluate(()=>performance.now());
    assert(delay>=0);await wait(delay);
  }
  assert(await p.evaluate(raw=>__import(raw,0),fs.readFileSync("web/preview/late.save","utf8")));
  // 逐帧验收暂停战斗，避免外部挂机事件改变战场与血条。性能测试维持实战。
  if(record){
    await f.evaluate(()=>{if(!host.paused)skirmish.activate("watch")});
    await p.waitForTimeout(240);
    for(let i=0;i<6;i++){await wait(320);await p.waitForTimeout(45)}
    // 与主矩阵共用暂停换档协议，确认读数来自导入后的战位。
    if(native)await recordPage.mountField(f);
    await wait(960);
    assert(await f.evaluate(()=>host.paused&&desk.motion.state==="rest"));
  }else await wait(1440);
  const field='#formation [data-kind=mob][data-pos="0"]',item='#formation [data-kind=item][data-pos="1"]';
  const point=async(s,x=.5,y=.4)=>{
    const r=await f.locator(s).first().boundingBox({timeout:4000});
    return [r.x+x*r.width,r.y+y*r.height];
  };
  const slot=async i=>point("#read .fullCard",.135,await f.evaluate(i=>readout.firstChild.slotRows[i],i));
  const ids=()=>f.evaluate(()=>catalog[focusCards[0].key].pages.flat().map(s=>s.rune));
  const cdp=await p.context().newCDPSession(p);
  const metrics=async()=>Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(m=>[m.name,m.value]));
  if(!record)await cdp.send("Performance.enable");
  else{
    await cdp.send("Animation.setPlaybackRate",{playbackRate:0});
    await f.evaluate(()=>{
      const seen=new WeakMap();
      CardKit.present.timeline?.step(performance.now());
      window.syncReplay=()=>{
        const now=performance.now();
        const animations=document.getAnimations();
        const driven=CardKit.present.timeline?.step(now,animations);
        for(const a of animations){
          if(driven?.has(a))continue;
          if(!seen.has(a)){a.pause();seen.set(a,now)}
          a.currentTime=now-seen.get(a);
        }
      };
    });
  }
  const start=record?null:await metrics();
  const cpu=!record&&pixi&&process.env.PROFILE_CPU==="1";
  if(!record&&pixi&&(process.env.PROFILE||cpu))await f.evaluate(require("./renderer-profile"));
  const stopCPU=cpu?await require("./renderer-cpu")(cdp,f):null;
  if(!record)await f.evaluate(()=>{
    window.intervals=[];window.longTasks=[];
    new PerformanceObserver(l=>longTasks.push(...l.getEntries().map(e=>e.duration))).observe({entryTypes:["longtask"]});
    let last=performance.now();
    requestAnimationFrame(function sample(t){
      if(t>last)intervals.push(t-last);
      last=t;requestAnimationFrame(sample);
    });
  });
  let capture=!exchange;
  async function step(label,n){
    if(!record)return wait(16*n);
    for(let i=0;i<n;i++){
      await wait(16);
      await f.evaluate(()=>syncReplay());
      // 互换前的展开和翻面也要提交合成，否则背景角标可能停留在上一次栅格缓存。
      if(!capture){
        await recordPage.capture(cdp);
        continue;
      }
      const frame=await f.evaluate(exchange=>({
        ...exchange?{slots:catalog[focusCards[0].key].pages.flat().map(s=>s.rune),chosen:chosen?.index??-1,
          intent:drag?.exchange??null,aside:[...document.querySelectorAll('.runeAside')].map(node=>{
            const r=node.getBoundingClientRect();return [r.x,r.y,r.width,r.height];
          })}:{},
        now:performance.now(),battleTime:game.state.time,
        meters:[...formation.querySelectorAll("[data-kind][data-key]")].map(n=>[n.dataset.key,campaign.meters.get(n.dataset.key)]),
        motion:desk.motion.state,rune:runeMotion.machine.state,focus:focusCards.map(c=>[c.key,c.node?.progress]),
        flying:[...document.querySelectorAll("canvas.flying")].map(c=>{
          const r=c.getBoundingClientRect();return [r.x,r.y,r.width,r.height];
        }),gpu:typeof cardGPU==="undefined"?null:cardGPU.stats
      }),exchange);
      const data=await recordPage.capture(cdp);
      require("./record-frame")(out,dir,frames.length,data);
      frames.push({label,...frame});
    }
  }
  const click=async s=>p.mouse.click(...await point(s));
  async function move(a,b,label){
    await p.mouse.move(...a);await p.mouse.down();
    for(let i=1;i<=9;i++){
      await p.mouse.move(...a.map((x,j)=>x+(b[j]-x)*i/9));await step(label,2);
    }
    await step(label,12);
  }
  await step("table",2);
  await move(await point(field),[178,420],"carry");
  await p.keyboard.press("Escape");await p.mouse.up();await step("return",34);
  await click(field);await step("focus",38);
  await p.mouse.move(...await point("#read canvas"));await step("foil",6);
  await p.mouse.click(5,500);await step("close",36);
  await click(item);await step("item",36);
  const edit="#detailNav button:nth-child(2)";
  await click(edit);await step("fold",42);
  await click(edit);await step("edit",32);
  const base=await ids();
  if(exchange){
    capture=true;
    const select=async()=>{await p.mouse.click(...await slot(1));await step("选择槽位",16)};
    const preview=async label=>{
      await move(await slot(2),await slot(4),label);
      assert.deepEqual(await ids(),base);
      assert.equal(await f.evaluate(()=>drag?.exchange),"swap");
      assert(await f.evaluate(()=>runeMotion.machine.state==="preview"&&!!document.querySelector(".runeAside")));
    };
    await select();
    await preview("互换预览");
    await p.keyboard.press("Escape");await p.mouse.up();await step("取消互换",48);
    assert.deepEqual(await ids(),base);
    assert.equal(await f.evaluate(()=>chosen?.index),1);
    await select();
    await preview("再次提牌");
    await p.mouse.up();await step("双符文让位落定",48);
    const expected=base.slice();
    [expected[2],expected[4]]=[base[4],base[2]];
    assert.deepEqual(await ids(),expected);
    assert.equal(await f.locator(".runeAside").count(),0);
    assert(await f.evaluate(()=>runeMotion.machine.state==="idle"&&!runeMotion.flights.size));
    await click(".undoRune");await step("撤销互换",48);
    assert.deepEqual(await ids(),base);
  }else{
    await move(await slot(2),await point("#runeFan"),"lift");
    assert.equal(await f.evaluate(()=>drag?.exchange),"remove");
    await p.mouse.up();await step("remove",48);
    assert.equal((await ids())[2],null);
    await move(await point('#runeFan [data-key="glyph:'+base[2]+'"]'),await slot(2),"aim");
    assert.equal(await f.evaluate(()=>drag?.exchange),"insert");
    await p.mouse.up();await step("insert",48);
    assert.deepEqual(await ids(),base);
  }
  const data=await f.evaluate(()=>({gpu:typeof cardGPU==="undefined"?null:cardGPU.stats,trace:window.cardTrace,longFrames:window.cardLongFrames,intervals:window.intervals,longTasks:window.longTasks,
    left:document.querySelectorAll(".pixiOwner,.godotOwner,.flying").length,rune:runeMotion.machine.state}));
  if(stopCPU)await stopCPU(dir,round,data.trace);
  if(!record){
    const end=await metrics();
    data.mainMsPerSecond=1000*(end.TaskDuration-start.TaskDuration)/(end.Timestamp-start.Timestamp);
    data.wall=end.Timestamp-start.Timestamp;
    data.readyMs=readyMs;
  }
  if(name==="godot"){
    data.calls=await p.evaluate(()=>TowerStage.counts);
    if(record)fs.writeFileSync(dir+"/calls.json",JSON.stringify(data.calls,null,2));
    for(const key of ["plate","sprite","leaves","rune"])assert(data.calls[key]>0,"符文缺少 Godot 调用 "+key);
    assert.equal(data.calls.hostTween||0,0,"符文动画未编译到 Godot");
  }
  if(pixi)data.renderer=await f.evaluate(()=>{
    const canvas=document.querySelector("#pixiCards")||parent.document.querySelector("#godot-stage");
    if(!canvas)throw new Error(cardGPU.stats.reason||"PixiJS unavailable");
    const gl=canvas.getContext("webgl2")||canvas.getContext("webgl");
    const ext=gl.getExtension("WEBGL_debug_renderer_info");
    return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  });
  console.log(name,round,frames.length,data.gpu,data.left,data.rune,errors.slice(0,2));
  fs.writeFileSync(dir+"/"+(record?"frames":"perf"+round)+".json",JSON.stringify(record?frames:data));
  assert.deepEqual(errors,[]);assert.equal(data.left,0);assert.equal(data.rune,"idle");
  if(pixi){
    assert.equal(data.gpu.mode,name==="godot"?"godot":"pixi");
    for(const key of ["faces","bends","foils","particles","meshes"])assert(data.gpu[key]>0,key);
  }
  await p.close();
}
function verify(){
  const [reference,candidate]=pair.map(t=>JSON.parse(fs.readFileSync(out+"/"+t+"/frames.json","utf8")));
  assert.equal(candidate.length,reference.length);
  for(const [i,expected] of reference.entries()){
    const actual=candidate[i];
    for(const k of ["now","label","motion","rune","focus","flying","battleTime","meters","slots","chosen","intent","aside"]){
      assert.deepEqual(actual[k],expected[k],i+" "+expected.label+" "+k);
    }
    assert.equal(actual.gpu.mode,pair[1],i+" 降级");
  }
  console.log("逐帧时钟、状态、焦点与飞行框一致",candidate.length);
}
(async()=>{
  if(process.argv.includes("--verify"))return verify();
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    for(let i=0;i<(record?1:Number(process.env.ROUNDS||3));i++){
      const order=native?(i%2?[...pair].reverse():pair):!record&&process.env.PROFILE&&process.env.BEFORE
        ? i%2?["pixi","before"]:["before","pixi"]
        : !record&&process.env.BEFORE
        ? [["canvas","before","pixi"],["before","pixi","canvas"],["pixi","canvas","before"]][i%3]
        : i%2?["pixi","canvas"]:["canvas","pixi"];
      for(const name of process.env.ONLY?[process.env.ONLY]:order)await exercise(b,name,i);
    }
    if(record&&!process.env.ONLY)verify();
  }finally{await b.close()}
})();
