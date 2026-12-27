// 正式版强制检查。后期档已有猎人、法师和贵族，补开收编并让法师担任队长。
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
async function run(browser,phone){
  const {p,f,width,errors,loc,hit,tap,open,wait,focus,outside,swipe}=await require("./court-reader")(browser,phone);
  await p.evaluate(()=>__T.edit(s=>{
    s.runes.capture=s.runes.recruit=1;
    s.jail.find(v=>v.kind==="mage").leader=true;
  }));
  const stats=()=>f.evaluate(()=>[game.state.magic,game.state.jail.length,game.state.bosses.length,game.state.mobs.length]);
  const [hunter,mage,noble]=await f.evaluate(()=>game.state.jail.map(v=>"guest-"+v.id));
  await hit(f.locator(".townLink"));await open("team");
  await tap("[data-shortcut=crew]");
  await tap("[data-pose=attack]");
  await tap("#exit");await wait();
  const ids=await f.locator("#court .group").first().locator(".paper").evaluateAll(a=>a.map(n=>n.dataset.id));
  await focus(ids[0]);
  await swipe(await f.evaluate(()=>interactionGraph.timing.cycle-2));
  await wait(ids[0]);
  await swipe();await wait(ids[1]);await outside(6);
  await focus(ids[0]);
  const souls=await f.evaluate(()=>game.state.souls);
  await tap(".flying .cost");await wait();
  assert(await f.evaluate(n=>game.state.souls<n,souls));
  await focus("mob.skeleton");
  const copies=loc(".flying .copy select");
  const uid=await copies.evaluate(n=>n.options[1].value);
  await copies.selectOption(uid);assert.equal(await copies.inputValue(),uid);
  const y=await loc("#view").evaluate(n=>n.scrollTop);
  assert(y>0);
  await p.keyboard.press("Escape");await wait();
  await tap("[data-mode=jail]");
  await loc(".policy select").selectOption("6");
  assert.equal(await f.evaluate(()=>game.state.jailFilter),6);
  await tap("[data-mode=team]");
  assert.equal(await loc("#view").evaluate(n=>n.scrollTop),y);
  await focus("mob.skeleton");assert.equal(await copies.inputValue(),uid);await outside(6);
  await tap("#exit");await open("jail");
  const before=await stats();
  await focus(hunter);await tap(".flying .second");await wait(hunter,"待确认");
  assert.equal(await f.evaluate(()=>desk.trade.state),"confirm");
  await swipe();await wait(mage);await outside(width-6);
  assert.equal(await f.evaluate(()=>desk.trade.state),"idle");
  await focus(noble);await tap(".flying .cost");await wait(noble,"待确认");
  await tap(".flying .cost");await wait(noble);await outside(5);
  assert.deepEqual(await stats(),before);
  await focus(noble);await tap(".flying .cost");await wait(noble,"待确认");
  await tap(".flying .second");await wait();
  const paid=await stats();assert(paid[0]>before[0]);assert.equal(paid[1],before[1]-1);
  await focus(mage);await tap(".flying .copy button");await wait(mage,"待确认");
  await tap(".flying .second");await wait();
  assert.equal((await stats())[2],before[2]+1);
  await focus(hunter);await tap(".flying .cost");await wait();
  assert.deepEqual((await stats()).slice(1),[0,before[2]+1,before[3]+1]);
  assert(await f.evaluate(()=>hand.entries.includes("mob:"+game.state.mobs.at(-1).uid)));
  await loc("[data-shortcut=deploy]").waitFor();
  if(phone)await tap("[data-shortcut=deploy]");
  else{
    await tap("[data-mode=team]");
    await focus("mob.hunter");
    await tap(".flying .cost");
  }
  assert(await f.evaluate(()=>!court.active&&!city&&!formation.hidden&&desk.trade.state==="idle"));
  assert.deepEqual(errors,[]);
  console.log(width,"名册、牢房读牌与交易通过");
  await p.close();
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const phone of [true,false])await run(b,phone)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
