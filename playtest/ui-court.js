// 正式版入口。补齐后期档缺少的悬赏令和对照记录，实际操作走触屏和交易机。
const {chromium}=require("playwright");
const fs=require("node:fs"),assert=require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors=[];
    p.on("pageerror",e=>{errors.push(e.message);console.error(e.stack.slice(0,360))});
    await p.route("http://localhost/**",r=>r.fulfill({path:process.env.TABLE_HTML||"dist/index.html",contentType:"text/html"}));
    await p.goto("http://localhost/");
    const f=await (await p.waitForSelector("#card-table")).contentFrame();
    await f.waitForSelector("#grid>*");
    assert(await p.evaluate(raw=>__import(raw,0),fs.readFileSync("web/preview/late.save","utf8")));
    await p.evaluate(()=>{__T.step(60)});
    await p.evaluate(()=>__T.edit(s=>{
      s.maps=5;s.mapOpen=true;s.runes.capture=1;
      s.floors[1].mobs.pop();
      const log=s.floors[0].log;
      if(log?.now?.length)log.prev=log.now.slice(0,2);
    }));
    const tap=s=>f.locator(s).first().tap();
    const city=k=>tap('#plans [data-tool="city:'+k+'"]');
    const settled=id=>f.waitForFunction(id=>court.state?.[0]===(id?"详情":"浏览")&&court.state[1]===id,id);
    const focus=async id=>{
      await tap('#court [data-id="'+id+'"] .face');await settled(id);
      assert.equal(await f.locator('#court [data-id="'+id+'"]').count(),1);
    };
    await tap(".townLink");
    // 宽屏左右留白在 main 以外，触屏松手也只能收起一层。
    await p.setViewportSize({width:1280,height:844});
    await city("rune");await focus("capture");
    await p.touchscreen.tap(16,420);await settled(null);
    assert(await f.evaluate(()=>court.active&&city));
    await tap("#court #exit");
    await p.setViewportSize({width:390,height:844});
    await city("expand");
    await tap("#court .choice:nth-of-type(2)");
    await tap("#court .enter");
    assert.match(await f.locator("#review h2").innerText(),/B2/);
    await tap("#review button:first-child");
    await city("skills");
    await tap("#court .choice:last-of-type");
    assert.doesNotMatch(await f.locator("#court .lead p").innerText(),/<[^>]*>/);
    await tap("#court #exit");
    await city("report");
    for(const k of ["gold0","rx0","tag0"]){
      await focus(k);
      const action=f.locator("#court .flying .cost").first();
      const before=await action.textContent();
      await action.tap();
      await f.waitForFunction(a=>court.state[0]==="详情"&&document.querySelector("#court>div").shadowRoot.querySelector(".flying .cost").textContent!==a,before);
      await p.touchscreen.tap(7,420);await settled(null);
    }
    await tap("#court #exit");
    await city("hunt");await focus("knight");
    const n=await f.evaluate(()=>game.state.maps);
    await tap("#court .flying .cost");await settled(null);
    const state=await f.evaluate(()=>[game.state.maps,game.state.contract?.crew.map(x=>x.kind),desk.trade.state]);
    assert.deepEqual(state,[n-1,["knight","hunter","novice"],"idle"]);
    await tap("#court #exit");
    assert.deepEqual(errors,[]);
    console.log("城务选层、战报三类翻面、悬赏扣令和组队通过");
  }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,800));process.exitCode=1});
