// 正式构建，使用后期档的死神，不预写草稿。
const {chromium}=require("playwright"),assert=require("node:assert/strict");
async function run(browser,phone){
  const {p,f,width,errors,loc,hit,tap,open,wait,focus,outside,swipe}=await require("./court-reader")(browser,phone);
  const shot=async name=>{
    if(process.env.SPEC_DIR)await p.screenshot({path:process.env.SPEC_DIR+"/"+width+"-"+name+".png"});
  };
  const draft=()=>f.evaluate(()=>game.specDraft(game.state.bosses.find(b=>b.id==="shade")));
  const op=k=>tap('[data-op="'+k+'"]');
  const enter=async()=>{
    await hit(f.locator('#court .flying .cost').filter({hasText:"专精"}));
    await f.waitForSelector("#court[data-page=spec] .base");await wait();
  };
  await hit(f.locator(".townLink"));await open("team");await focus("boss.shade");await enter();
  const initial=await draft();
  assert.equal(await f.locator("#court .paper").count(),initial.nodes.length);
  await tap(".zoom button:last-child");
  assert(await loc("#view").evaluate(n=>n.scrollWidth>n.clientWidth));
  await tap(".zoom button:first-child");
  await shot("tree");
  await focus("pow");await shot("detail");
  await swipe(await f.evaluate(()=>interactionGraph.timing.cycle-2));await wait("pow");
  await swipe();await wait("hp");await outside(width-5);
  await focus("pow");await tap(".flying .cost");await wait("pow");
  const edited=await draft();
  assert(edited.dirty);assert.equal(edited.nodes[0].cur,initial.nodes[0].cur);
  assert.equal(edited.nodes[0].lv,initial.nodes[0].lv-1);
  await p.keyboard.press("Escape");await wait();await op("undo");assert(!(await draft()).dirty);
  await op("clear");await focus("skill2");
  assert(await loc(".flying .second").isDisabled());await outside(6);
  await focus("chase");await tap(".flying .second");await outside(6);
  await focus("reave");await shot("cross");await tap(".flying .second");await outside(6);
  await focus("chase");await shot("refund");
  assert.match(await loc(".flying .copy").innerText(),/夺魄/);
  assert.equal(await f.locator("#court .dropping").count(),1);
  await tap(".flying .cost");assert.equal((await draft()).nodes.find(n=>n.id==="reave").lv,0);
  await outside(6);await op("undo");await op("apply");assert((await draft()).prev);
  await op("clear");await op("swap");await wait("swap","待确认");await shot("swap");
  await p.keyboard.press("Escape");await wait();assert((await draft()).dirty);
  await op("swap");await tap(".confirm button:last-child");
  assert.deepEqual((await draft()).nodes.map(n=>n.cur),initial.nodes.map(n=>n.cur));
  await op("clear");await tap("#exit");await wait("boss.shade");await enter();
  assert((await draft()).dirty);await op("cancel");assert(!(await draft()).dirty);
  await tap("#exit");await wait("boss.shade");await outside(6);
  // 后期档尚未取得幻术师，只在隔离浏览器中替换最后一位层主。
  if(phone){
    await tap("#exit");
    await p.evaluate(()=>__T.edit(s=>{s.bosses.at(-1).id="doppel"}));
    await open("team");await focus("boss.doppel");await enter();await focus("reserve");
    const pick=loc(".flying .copy button:nth-of-type(2)");
    await hit(pick);await shot("pick");
    assert.equal(await pick.getAttribute("aria-pressed"),"true");
    assert(await f.evaluate(()=>!game.specDraft(game.state.bosses.at(-1)).dirty));
    await outside(6);await tap("#exit");await wait("boss.doppel");await outside(6);
  }
  await tap("#exit");
  for(const s of ["#formation [data-kind=boss]",".inspectMore","[data-id=growth]","#review .active"])await hit(f.locator(s).first());
  await f.waitForSelector("#court[data-page=spec] .base");
  assert.equal(await f.locator("#court .paper").count(),9);
  await focus("hp");
  const total=await f.evaluate(()=>game.specDraft(game.state.bosses[0]).total);
  await p.evaluate(()=>__T.edit(s=>{s.bossPtBonus=(s.bossPtBonus||0)+1}));
  await f.locator("#court nav span").filter({hasText:"/ "+(total+1)}).waitFor();
  await wait("hp");await outside(6);await op("clear");await tap("#exit");
  assert(await f.evaluate(()=>!court.active&&focusCards.length===1&&desk.trade.state==="idle"));
  await p.reload();await p.waitForFunction(()=>window.__T?.state.bosses.length>1);
  assert(await p.evaluate(()=>__T.specDraft(__T.state.bosses[0]).dirty));
  assert.deepEqual(errors,[]);console.log(width,"层主专精读牌与重配通过");
  await p.close();
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const phone of [true,false])await run(b,phone)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
