// Run after python3 web/build.py. Each scenario gets a private browser profile.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const path=require("node:path");
const url=process.env.TABLE_URL||"http://127.0.0.1:8713/";

async function exercise(browser,phone){
  const viewport=phone?{width:390,height:844}:{width:1280,height:800};
  const p=await browser.newPage({viewport,isMobile:phone,hasTouch:phone});
  const errors=[];
  p.on("pageerror",e=>{errors.push(e.message);console.error(e.message.slice(0,180))});
  p.setDefaultTimeout(9000);
  const ready=async()=>{
    const f=await (await p.waitForSelector("#card-table")).contentFrame();
    await f.waitForSelector("#grid .tile, #grid .emptyShelf, #grid h3");
    return f;
  };
  await p.goto(url);
  let f=await ready();
  const tap=async (selector,page=f)=>{
    await page.locator(selector).first()[phone?"tap":"click"]();
    await p.waitForTimeout(300);
  };
  const back=()=>tap("#return-table",p);
  const key=id=>'[data-tool="city:'+id+'"]';
  const shot=async id=>{
    if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,(phone?"mobile":"desktop")+id+".png")});
  };
  assert(await f.evaluate(()=>game.unguarded===parent.__T&&Object.keys(catalog).length===5));
  // 界面更新绑状态机：战场挂件走着时 live、暂停 frozen、进系统页 hidden；卡牌停稳以后物理回到 rest。
  const gauges=()=>f.evaluate(()=>desk.gauges.state);
  await p.waitForTimeout(300);
  assert.equal(await gauges(),"live");
  await tap("#formation [data-tool=watch]");
  const time=await p.evaluate(()=>__T.state.time);
  await p.waitForTimeout(450);
  assert.equal(await p.evaluate(()=>__T.state.time),time);
  assert.equal(await gauges(),"frozen");
  // 暂停以后挂件不再重画，卡牌物理停稳
  await f.waitForFunction(()=>desk.motion.state==="rest");
  const paints=await f.evaluate(()=>{const n=formation.querySelector("[data-kind][data-key]");window.__face=n.motion.layers[0].canvas.toDataURL();return 1});
  await p.waitForTimeout(600);
  assert(await f.evaluate(()=>desk.motion.state==="rest"&&formation.querySelector("[data-kind][data-key]").motion.layers[0].canvas.toDataURL()===window.__face),paints);
  await tap("#formation [data-tool=watch]");
  assert.equal(await gauges(),"live");
  // 手牌开局是空的、不占高；入门在页签一行
  assert(await f.evaluate(()=>!hand.entries.length&&!document.querySelector("#bench").offsetHeight&&desk.dock.state==="away"));
  await tap('#trail button:text("入门")');
  await tap("#review .active");
  await f.waitForSelector('#court[data-page=ledger] .paper');
  assert(!await p.locator("#return-table").isVisible());
  await tap("#court #exit");
  assert.equal(await gauges(),"live");
  await shot("table");
  await tap("#formation [data-kind=boss]");
  await tap(".inspectMore");
  await tap("[data-id=growth]");
  await shot("growth");
  await tap("#review button:first-child");
  await f.evaluate(()=>dismiss());
  await tap('#trail button:text("城务")');
  await shot("functions");
  assert(await f.evaluate(()=>!formation.hidden&&city));
  const geometry=()=>f.evaluate(()=>[shelfRange.position,...["#shelf","#plans .tile","#dock"].flatMap(s=>{
    const r=document.querySelector(s).getBoundingClientRect();return [r.x,r.y,r.width,r.height];
  })]);
  const before=await geometry();
  await tap("#battleToggle");
  const compact=await geometry();
  assert.equal(compact[0],before[0]);
  assert(compact[2]<before[2]&&compact[4]>before[4],"收起战场后仓库获得更多高度");
  assert(await f.evaluate(()=>formation.hidden&&city));
  assert.equal(await gauges(),"hidden");
  await tap("#battleToggle");
  assert(await f.evaluate(()=>{
    const box=s=>document.querySelector(s).getBoundingClientRect();
    const row=box(".defenders");
    return city&&!formation.hidden&&box("#formation").top>=box(".treasury").bottom&&box("#formation").bottom<=box("header").top&&box("header").bottom<=box("#shelf").top&&
      box(".encounters").bottom<=row.top&&box(".fieldItems").right<=row.left&&
      box(".battleCards").left>=row.right;
  }));
  assert.deepEqual(await geometry(),before);
  await tap("#battleToggle");
  await tap("#plans "+key("chain"));
  await tap("#court .enter");
  await back();
  assert(await p.evaluate(t=>__T.state.time>t,time));
  await tap("#plans "+key("expand"));
  await tap("#court .enter");
  const n=await p.evaluate(()=>__T.state.magic);
  await tap("#review button:first-child");
  assert(await p.evaluate(t=>__T.state.magic>=t,n));
  const saved=await f.evaluate(()=>{
    const plan=makePlan(slotKeys(game.state.floors[0]));
    savePlans();add(references.key(plan.id));library.put("A",{cards:plan.entries});save();
    return {id:plan.id,hand:hand.entries};
  });
  await tap("#plans "+key("set"));
  await f.waitForFunction(()=>foldingDeck.state==="open");
  await tap('[data-section="set/saves"]');
  const raw=await f.locator("#save-box").inputValue();
  assert.equal(JSON.parse(raw).format,"tower-table-1");
  assert(await p.evaluate(raw=>{localStorage.clear();return __import(raw)},raw));
  await p.reload();f=await ready();
  assert.deepEqual(await f.evaluate(()=>({id:book.plans.at(-1).id,hand:hand.entries})),saved);
  assert(await f.evaluate(()=>library.list.some(e=>e.name==="A")));
  await tap(".treasury > button:last-child");
  await f.waitForSelector('#court[data-page=ledger] [data-id=summary0]');
  await tap('#court [data-id=summary0] .face');
  await f.waitForFunction(()=>court.state[0]==="详情");
  await shot("summary");
  assert.deepEqual(errors,[]);
  console.log(phone?"touch":"desktop","ok");
  await p.close();
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const phone of [false,true])await exercise(b,phone)}finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,700));process.exitCode=1});
