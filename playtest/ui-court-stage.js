// 正式牌桌实测。全程通过真实指针换装，读写检查只读核心存档。
const {chromium}=require("playwright"),assert=require("node:assert/strict");
async function run(browser,phone){
  const {p,f,width,errors,loc,hit,tap,open,wait,focus,outside,swipe}=await require("./court-reader")(browser,phone);
  const shot=async name=>{
    if(process.env.STAGE_DIR)await p.screenshot({path:process.env.STAGE_DIR+"/"+width+"-"+name+".png"});
  };
  const checkArt=async()=>assert(await f.locator("#court .actor").evaluateAll(actors=>actors.length>0&&actors.every(a=>{
    const r=a.getBoundingClientRect(),frame=a.closest(".paper").getBoundingClientRect();
    return Math.abs(r.height-r.width*54/48)<1&&r.top>=frame.top+frame.height*.07&&r.bottom<=frame.bottom;
  })));
  const saved=()=>f.evaluate(()=>game.state.bosses.find(b=>b.id==="shade").costumes||null);
  const before=await saved();
  // 后期档首层为兽形鼠王，把能换装的死神换到首层以覆盖普通牌成长入口。
  await p.evaluate(()=>__T.edit(s=>{
    s.runes.capture=1;
    const [a,b]=s.floors;[a.boss,b.boss]=[b.boss,a.boss];
  }));
  await hit(f.locator(".townLink"));await open("team");
  await tap("[data-shortcut=crew]");await loc(".actor").waitFor();
  assert.equal(await f.locator("#court .actor").count(),await f.evaluate(()=>host.cast().length));
  await checkArt();
  for(const clip of ["idle","walk","attack","hurt","down","cheer"]){
    await tap('section [data-pose="'+clip+'"]');
    assert.equal(await loc('section [data-pose="'+clip+'"]').getAttribute("aria-pressed"),"true");
    if(clip==="attack")await shot("crew");
  }
  await focus("actor-0");await tap(".flying [data-pose=attack]");await checkArt();await shot("solo");
  await swipe(30);await wait("actor-0");await swipe();await wait("actor-1");await outside(width-6);
  assert.equal(await loc('section [data-pose=cheer]').getAttribute("aria-pressed"),"true");
  await focus("actor-6");await p.keyboard.press("Escape");await wait();
  await tap("#exit");await loc(".showcase").waitFor();
  const dress=async()=>{
    await hit(f.locator("#court .flying button").filter({hasText:"外观"}));
    await loc(".wearing").waitFor();await wait();
  };
  await focus("boss.shade");await dress();await checkArt();await shot("outfit");
  const choice=k=>tap('[data-mode="'+k+'"]');
  await choice("hair");await shot("hair");await checkArt();
  await choice("cape");await focus("cape-court");await swipe(30);await wait("cape-court");
  await swipe();await wait("cape-moon");await outside(6);
  assert.deepEqual(await saved(),before);
  await focus("cape-moon");await tap(".flying .cost");await wait();
  await choice("hat");await focus("hat-cap");await tap(".flying .cost");await wait();
  await choice("gear");await shot("gear");
  await focus("gear-hunter");await tap(".flying [data-pose=attack]");await checkArt();await shot("try");
  await p.keyboard.press("Escape");await wait();await tap("footer button:nth-child(2)");await wait("boss.shade");
  assert.deepEqual(await saved(),before);
  await dress();await choice("cape");await focus("cape-pine");
  await tap(".flying .cost");await wait();await choice("hair");await focus("hair-lich");
  await tap(".flying .second");await wait("boss.shade");
  const now=await saved();assert.equal(now.base.cape,"pine");assert.equal(now.base.hair,"lich");
  await shot("worn");
  await dress();await tap("[data-restore]");assert.deepEqual(await saved(),now);
  await tap("[data-wear]");await wait("boss.shade");assert.deepEqual(await saved(),before);
  await outside(6);
  await tap("#exit");
  for(const s of ["#formation [data-kind=boss]",".inspectMore","[data-id=growth]"])await hit(f.locator(s).first());
  await hit(f.locator("#review button").filter({hasText:"换装"}));
  await loc(".wearing").waitFor();await choice("hat");await focus("hat-pin");
  await tap(".flying .second");
  assert(await f.evaluate(()=>!court.active&&focusCards.length===1&&desk.trade.state==="idle"));
  assert.equal((await saved()).base.hat,"pin");
  await p.reload();await p.waitForFunction(()=>window.__T?.state.bosses.length>1);
  assert.equal(await p.evaluate(()=>__T.state.bosses.find(b=>b.id==="shade").costumes.base.hat),"pin");
  assert.deepEqual(errors,[]);console.log(width,"试穿、保存、取消、恢复及演武通过");
  await p.close();
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const phone of [true,false])await run(b,phone)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
