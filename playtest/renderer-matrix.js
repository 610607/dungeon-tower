// 牌桌六条路径。只在隔离上下文导入后期档，不写回存档文件。
const recordPage=require("./record-page");
const fs=require("node:fs"),assert=require("node:assert/strict"),{chromium}=require("playwright");
const root=process.env.SHOTS||"../review/six",probe=!!process.env.PROBE;
const dense=probe&&process.env.DENSE==="1";
const scenes=["hand","pile","field","store","court","pair"];
const original=process.env.ORIGINAL||root+"/original.html";
const build=process.env.BUILD||"dist/embedded.html";
const only=process.argv.slice(2);
async function run(browser,scene,version){
 const dir=root+(probe?"/probe/":"/")+scene+"/"+version,frames=[],errors=[];
 fs.mkdirSync(dir,{recursive:true});
 const p=await recordPage(browser,{viewport:{width:390,height:844},deviceScaleFactor:dense?3:1});
 p.setDefaultTimeout(5000);p.setDefaultNavigationTimeout(30000);
 p.on("pageerror",e=>errors.push(e.message));
 if(version!=="godot")await p.route("http://localhost/**",r=>r.fulfill({path:version==="canvas"?original:build,contentType:"text/html"}));
 const cd=await p.context().newCDPSession(p);
 if(dense)await cd.send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:3,mobile:false});
 const tick=n=>recordPage.advance(p,n*16);
 let f;
 try{
  if(version==="godot")await require("./open-table")(p,tick);
  else await p.goto("http://localhost/");
  await tick(10);
  f=await (await p.waitForSelector("#card-table",{timeout:30000})).contentFrame();
  await f.waitForSelector("#grid>*",{timeout:20000});
  await recordPage.advance(p,512-await f.evaluate(()=>performance.now()));
  assert(await p.evaluate(raw=>__import(raw,0),fs.readFileSync("web/preview/late.save","utf8")));
  // 导入不会清空外层战斗循环的小数余量。先暂停，再给两版相同的四个规则步。
  await f.evaluate(()=>{if(!host.paused)skirmish.activate("watch")});
  await p.evaluate(()=>{for(let i=0;i<4;i++)__T.step(.1)});

  if(scene==="bounty"){
    await p.evaluate(()=>{__T.step(60);__T.edit(s=>{s.maps=5;s.mapOpen=true;s.runes.capture=1})});
  }
  if(scene==="court"){
    await p.evaluate(()=>__T.step(60));
    await p.evaluate(()=>__T.edit(s=>{
      const log=s.floors[0].log;
      if(log?.now?.length&&!log.prev?.length)log.prev=log.now.slice(0,2);
    }));
  }
  await tick(25);await p.waitForTimeout(160);
  // 相同存档准备。旧入口暂停换档会遗漏第一次读数，两版都在录制开始前刷新一次。
  await f.evaluate(scene=>{
    campaign.update([]);
    if(scene==="hand"){
      const keys=Object.keys(catalog).filter(k=>k.startsWith("mob:")&&!visibleSeats.has(k)&&!heldKeys().has(k));
      for(const key of keys.slice(0,3))add(key);
    }
    if(scene==="loot"){
      game.unguarded.edit(s=>{s.packs=Array.from({length:5},()=>({region:s.region,tier:2}))});
      skirmish.refresh(true);
    }
    if(scene==="store"){mode="grid";kind="mob";refreshStore()}
  },scene);
  await p.waitForTimeout(250);
  for(let i=0;i<6;i++){await tick(20);await p.waitForTimeout(45)}
  // 资源到达和 ResizeObserver 可能在某个动画拍内部重建战场。用同一停表时刻
  // 重新布阵，让两端都从完整的首个 16ms 子步进入，绝不改动弹簧位置。
  await recordPage.mountField(f);
  await tick(60);
  assert(await f.evaluate(()=>host.paused&&desk.motion.state==="rest"));
  assert(await f.evaluate(()=>[...formation.querySelectorAll("[data-kind][data-key]")].every(n=>campaign.meters.has(n.dataset.key))));
  // CSS 合成器默认按墙钟推进，慢帧可能在截图前跑完一次过渡。
  await cd.send("Animation.setPlaybackRate",{playbackRate:0});
  await f.evaluate(scene=>{
    const seen=new WeakMap();
    CardKit.present.timeline?.step(performance.now());
    window.syncStyles=()=>{
      const t=performance.now();
      // document.getAnimations 不遍历城务的影子树，冻结浏览器时钟后须一并采样。
      const courtRoot=document.querySelector("#court>div")?.shadowRoot;
      const animations=[...new Set([...document.getAnimations(),...courtRoot?.getAnimations()||[]])];
      const driven=CardKit.present.timeline?.step(t,animations);
      for(const a of animations){
        if(driven?.has(a))continue;
        if(!seen.has(a)){a.pause();seen.set(a,t)}
        a.currentTime=t-seen.get(a);
        // 暂停时仅设置 currentTime 不会兑现 finished，开箱下一拍还要等待上一段真正完成。
        if(scene==="loot"&&a.id&&a.currentTime>=a.effect.getComputedTiming().endTime)a.finish();
      }
    };
    window.snapshotMatrix=()=>{
      syncStyles();
      const list=(s,parent=document)=>[...parent.querySelectorAll(s)];
      const rect=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(v=>Math.round(v*100)/100)};
      const root=document.querySelector("#court>div")?.shadowRoot;
      const machines=Object.fromEntries(["input","carry","target","trade","browse","motion","dock","pile","page","runeMotion"].map(k=>[k,desk[k]?.state]));
      return {now:performance.now(),battleTime:game.state.time,
       meters:list("#formation [data-kind][data-key]").map(n=>[n.dataset.key,campaign.meters.get(n.dataset.key)]),...machines,rune:runeMotion.machine.state,city:court.active?court.state:null,
       hand:hand.entries,seats:list("#formation [data-kind=mob]").map(n=>n.dataset.key),
       top:shelfRange.position,first:grid.querySelector(".tile")?.dataset.key,
       focus:focusCards.map(c=>[c.key,c.node?.progress,c.node?.termLayout?.base]),anchor:anchorIndex,
       // The seat rectangle stays fixed while its paper yields. Sample the live
       // layer, including the transfer to a separate stack after release.
       ...(scene==="guestpan"?{
         lane:rect(formation.querySelector(".encounters")),
         visitors:list("#formation .person").map(n=>["seat/visitor:"+n.dataset.person,...rect(n)]),
         more:formation.querySelector(".railMore")?.textContent||"",
       }:{}),
       ...(scene==="field"?{papers:Object.fromEntries(list("#formation [data-kind=mob][data-key]").map(n=>{
         const key=n.dataset.key;
         const stack=tableFlights.get(key)?.stack || (drag?.entry===key && drag.cargo) || n.motion;
         const pos=stack?.layers[0]?.pos;
         return [key,pos?[pos.x,pos.y,pos.w,pos.angle??pos.a??null]:null];
       }))}:{}),
       flights:[...tableFlights].map(([k,v])=>[k,v.machine.state]),
       boxes:list("#dock>.tile,.spreadRow>.tile,canvas.flying,#read .fullCard,#formation .tile[data-pos]").map(n=>[n.dataset.key||n.nodeName,...rect(n)]),
       ...(scene==="bounty"||scene==="loot"?{
         loot:desk.loot.state,packs:game.state.packs.length,maps:game.state.maps,
         crew:game.state.contract?.crew.map(c=>c.kind),
         layout:[...list(".lootTray,.lootSlot,.lootTally"),...(root?list("[data-id],.message,#shade",root):[])].map(n=>{
           const style=getComputedStyle(n);
           return [n.dataset.id||n.className,...rect(n),n.inert,style.opacity,style.visibility,style.pointerEvents];
         })
       }:{}),
       report:root?.querySelector(".flying .cost")?.textContent,
       courtBoxes:root?list(".flying",root).map(n=>[n.dataset.id,...rect(n)]):[],
       gpu:typeof cardGPU==="undefined"?null:{...cardGPU.stats,count:cardGPU.count}};
    };
  },scene);
  const point=async(s,x=.5,y=.42)=>{
    const r=await f.locator(s).first().boundingBox({timeout:2000});assert(r,s);
    return [r.x+x*r.width,r.y+y*r.height];
  };
  const step=async(label,n)=>{
    for(let i=0;i<n;i++){
      if(probe&&scene!=="loot"&&i<n-1){await tick(n-1);i=n-1}
      await tick(1);
      const snap=await f.evaluate(()=>snapshotMatrix());
      if(dense){
        // CSS 缩小图可能掩盖折页分块的一列接缝。两种分辨率使用同一暂停拍。
        const file=dir+"/"+String(frames.length).padStart(4,"0");
        await p.screenshot({path:file+".png",scale:"css"});
        await p.screenshot({path:file+"@3x.png",scale:"device"});
      }else if(!probe){
        // 等待合成器提交这一拍，避免慢机偶尔截到上一拍的图层。
        const data=await recordPage.capture(cd);
        require("./record-frame")(root,dir,frames.length,data);
      }
      frames.push({label,...snap});
    }
    const last=frames.at(-1);
    if(probe)console.log(scene,label,last.browse,last.dock,last.pile,last.city,last.top,last.seats[0]);
    return last;
  };
  const click=async(s,label,n=30)=>{
    await p.mouse.click(...(typeof s==="string"?await point(s):s));return step(label,n);
  };
  const dragTo=async(a,b,label,cancel=false)=>{
    await p.mouse.move(...a);await p.mouse.down();
    for(let i=1;i<=7;i++){await p.mouse.move(...a.map((v,j)=>v+(b[j]-v)*i/7));await step(label,2)}
    await step(label,10);
    if(cancel)await p.keyboard.press("Escape");
    await p.mouse.up();return step(cancel?"取消归位":"落位",35);
  };
  const field=i=>'#formation [data-kind=mob][data-pos="'+i+'"]';
  const start=await step("初始",2);
  if(scene==="hand"){
    assert.equal(start.hand.length,3);
    assert.equal(start.dock,"low");
    await p.mouse.move(193,825);
    const high=await step("展开",37);
    assert.equal(high.dock,"raised");assert.equal(high.browse,"idle");
    await p.mouse.move(195,501);
    const low=await step("收拢",52);
    assert.equal(low.dock,"low");assert.deepEqual(low.hand,start.hand);
  }else if(scene==="pile"){
    assert.equal((await click("#grid>.pile","摊开")).pile,"open");
    const pos=await f.evaluate(()=>{
      for(const n of document.querySelectorAll(".spreadRow>.tile")){
        const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height*.4;
        if(document.elementFromPoint(x,y)?.closest(".tile")===n)return [x,y];
      }
    });
    assert(pos);
    assert.equal((await click(pos,"成员详情")).browse,"single");
    assert.equal((await click([8,500],"还牌",36)).pile,"open");
    await p.keyboard.press("Escape");assert.equal((await step("合堆",32)).pile,"closed");
  }else if(scene==="guestpan"){
    assert.equal(start.more,"+3");
    await p.mouse.move(200,80);
    for(const [label,dx,more] of [["行尾",440,""],["返回行首",-440,"+3"]]){
      await p.mouse.wheel(dx,0);
      await p.waitForTimeout(400);
      const end=await step(label,12);
      assert.equal(end.more,more);
      assert.equal(end.top,start.top);
    }
  }else if(scene==="field"){
    const a=await point(field(0)),b=await point(field(3));
    assert.deepEqual((await dragTo(a,b,"预览",true)).seats,start.seats);
    const result=await dragTo(a,b,"换位");
    const keys=start.seats.slice();[keys[0],keys[3]]=[keys[3],keys[0]];
    assert.deepEqual(result.seats,keys);assert.equal(result.flights.length,0);
  }else if(scene==="store"){
    await p.mouse.move(180,420);
    for(const d of [250,-250]){
      await p.mouse.wheel(0,d);await p.waitForTimeout(140);
      const s=await step(d>0?"下滚":"上滚",12);
      if(d>0)assert(s.top>start.top);else assert.equal(s.top,start.top);
    }
    const a=await point("#grid .tile"),b=await point(field(0));
    const deploy=await dragTo(a,b,"上阵");
    assert.equal(deploy.seats[0],start.first);assert.equal(deploy.first,start.seats[0]);
    const result=await dragTo(b,a,"归库");
    assert.deepEqual(result.seats,start.seats);assert.equal(result.first,start.first);
  }else if(scene==="bounty"){
    await click(".townLink","城务",23);
    await click('#plans [data-tool="city:hunt"]',"悬赏",28);
    const card=await click('#court [data-id="knight"] .face',"查看悬赏",42);
    assert.equal(card.city?.[1],"knight");
    const accepted=await click("#court .flying .cost","接取与让位",68);
    assert.equal(accepted.maps,start.maps-1);
    assert.deepEqual(accepted.crew,["knight","hunter","novice"]);
    await click("#court #exit","归位",18);
  }else if(scene==="loot"){
    const shown=await click('#formation [data-tool="pack"]',"开箱与翻牌",100);
    assert.equal(shown.loot,"shown");
    assert.equal(shown.packs,start.packs-1);
    const taken=await click(".lootTray .take","收下与归库",42);
    assert.equal(taken.loot,"idle");assert.equal(taken.layout.length,0);
  }else if(scene==="court"){
    await click(".townLink","城务",23);
    for(const [k,id] of [["rune","capture"],["report","gold0"]]){
      await click('#plans [data-tool="city:'+k+'"]',k==="rune"?"天赋树":"战报",28);
      const card='#court [data-id="'+id+'"] .face';
      const info=await click(card,"提牌",42);assert.equal(info.city?.[1],id);
      if(k==="report"){
        const cost="#court .flying .cost",before=await f.locator(cost).first().textContent();
        await click(cost,"翻面",38);assert.notEqual(await f.locator(cost).first().textContent(),before);
      }
      const closed=await click([7,420],"退回一层",42);
      assert.equal(closed.city?.[0],"浏览");await click("#court #exit","返回城务",18);
    }
  }else{
    await click(field(0),"单牌");
    const pair=await click(".compareCards","双牌");assert.equal(pair.browse,"pair");
    const opened=await click(".pairFold","对照展开",40);
    if(dense)assert.equal(await f.evaluate(()=>devicePixelRatio),3,"探针未进入三倍设备像素比");
    assert(opened.focus.every(c=>c[1]>.98));
    const rows=()=>f.evaluate(()=>focusCards.map(c=>c.node.termLayout.terms.map(t=>t.row)));
    const terms=await rows();
    const flip=await click(".pairRoles button:nth-child(2)","切基准",20);
    assert.equal(flip.anchor,1);assert.deepEqual(await rows(),terms);
    await click(".pairRoles button:first-child","反切",18);
    await click(".pairFold","双牌收起",38);
    const end=await click(".swapIn","换上",42);
    assert.equal(end.browse,"idle");assert.notDeepEqual(end.seats,start.seats);assert.equal(end.flights.length,0);
  }
  assert.deepEqual(errors,[]);
  assert.equal(frames.at(-1).trade,"idle");
  if(version!=="canvas"){
    assert(frames.every(x=>x.gpu?.mode===version));
    if(scene==="pair")assert(frames.filter(x=>x.browse==="pair").every(x=>x.gpu.count===0));
  }
  if(version==="godot"){
    const calls=await p.evaluate(()=>({...TowerStage.counts}));
    fs.writeFileSync(dir+"/calls.json",JSON.stringify(calls,null,2));
    if(dense&&scene==="pair")assert(calls.tiled>0,"未经过双倍密度折页分块");
    for(const key of ["plate","sprite","policy"])assert(calls[key]>0,scene+" 缺少 Godot 调用 "+key);
    if(scene==="court"||scene==="bounty")assert(calls.courtFace>0,scene+" 缺少 Godot 城务卡面布局");
    assert.equal(calls.hostTween||0,0,"牌桌动画未编译到 Godot");
  }
  fs.writeFileSync(dir+"/frames.json",JSON.stringify(frames));console.log("OK",scene,version,frames.length);
 }catch(e){
  console.error("FAIL",scene,version,e.stack.slice(0,470),errors.slice(0,2));
  await p.screenshot({path:dir+"/failure.png"}).catch(()=>{});
  process.exitCode=1;
 }finally{await p.close()}
}
(async()=>{
 const launch={executablePath:process.env.CHROMIUM_PATH};
 // 独立诊断。主矩阵和性能验收都用默认配置。
 if(only.at(-1)==="--diagnose-raster"){
   only.pop();
   launch.args=["--disable-partial-raster","--disable-threaded-animation","--disable-threaded-scrolling",
     "--run-all-compositor-stages-before-draw","--disable-gpu-compositing","--disable-accelerated-2d-canvas"];
 }
 const browser=await chromium.launch(launch);
 try{
   for(const scene of only.length?only:scenes)
    for(const version of process.env.ONLY?[process.env.ONLY]:["canvas","pixi"])await run(browser,scene,version);
 }finally{await browser.close()}
})();
