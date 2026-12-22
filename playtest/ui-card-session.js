// 对真实 WASM 实例做点选、键盘、取消和双向阵位操作。使用独立浏览器上下文。
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
async function run(browser,phone){
  const p=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1280,height:800},
    isMobile:phone,hasTouch:phone,reducedMotion:"reduce"});
  p.setDefaultTimeout(7000);
  const errors=[];
  p.on("pageerror",e=>{console.error(e);errors.push(e.message)});
  await p.goto((process.env.WAREHOUSE_URL||"http://127.0.0.1:8713/warehouse.html")+"?sample=1");
  const at=i=>p.locator('#dock [data-entry="'+i+'"]');
  const source=at(0),fox=at(1);
  const tap=async(n,rim=false)=>{
    const box=await n.boundingBox();
    const x=box.x+box.width/2,y=box.y+(rim?box.height-4:box.height/2);
    if(phone)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
    await p.waitForTimeout(150);
  };
  await source.waitFor();await require("./hand-open")(p);
  const owner=()=>p.evaluate(()=>catalog[hand.entries[0]].owner);
  const uid=await p.evaluate(()=>catalog[hand.entries[1]].uid);
  await tap(fox,true);await tap(source);
  assert.deepEqual(await owner(),[uid,4]);
  await tap(fox,true);await tap(p.locator("#choice button").first());
  assert.equal(await owner(),null);
  await tap(fox);
  await tap(p.locator("#read canvas"));
  await tap(source);
  if(phone)await tap(p.locator("#read canvas").last());
  const row=p.locator("#read canvas").first();
  await p.waitForFunction(()=>document.querySelector("#read canvas:first-child")?.slotRows?.length);
  const [x,y]=await row.evaluate(n=>{
    const r=n.getBoundingClientRect();
    return [r.left+r.width*.52,r.top+n.slotRows[4]*r.height];
  });
  if(phone)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
  assert.deepEqual(await owner(),[uid,4]);
  await row.focus();await p.keyboard.press("f");await p.waitForTimeout(150);
  assert(await row.evaluate(n=>n.back&&!n.slotRows));
  await tap(row);
  assert(await row.evaluate(n=>!n.back&&!!n.slotRows));
  await tap(p.locator("#trail button").first());
  assert(await p.evaluate(()=>!focusCards.length));
  await tap(fox,true);await p.keyboard.press("Delete");assert.equal(await owner(),null);
  assert(await p.evaluate(()=>!focusCards.length));
  const box=await source.boundingBox(),r=await fox.boundingBox();
  const start=[box.x+box.width/2,box.y+box.height/2],end=[r.x+r.width/2,r.y+r.height-4];
  if(phone){
    const c=await p.context().newCDPSession(p);
    const touch=(type,[x,y])=>c.send("Input.dispatchTouchEvent",{type,touchPoints:x?[{x,y}]:[]});
    await touch("touchStart",start);await p.waitForTimeout(260);
    await touch("touchMove",end);await p.waitForTimeout(200);
    await touch("touchCancel",[]);
  }else{
    await p.mouse.move(...start);await p.mouse.down();await p.mouse.move(...end,{steps:6});
    await p.keyboard.press("Escape");await p.mouse.up();
  }
  assert(await p.evaluate(()=>!session.active&&!drag));
  assert.equal(await owner(),null);
  await tap(fox,true);await tap(source);assert.deepEqual(await owner(),[uid,4]);
  await tap(p.locator("#battleToggle"));
  const slot=p.locator("#formation [data-kind=mob]").first();
  await fox.dragTo(slot);
  assert.equal(await slot.getAttribute("data-key"),"mob:"+uid);
  assert.deepEqual(await owner(),[uid,4]);
  await slot.dragTo(p.locator("#trail button").first());
  assert.equal(await slot.getAttribute("data-key"),null);
  assert.deepEqual(await owner(),[uid,4]);
  await tap(p.locator('#types [data-type="boss"]'));
  const view=p.locator('#layouts .view');
  if(await view.getAttribute("data-mode")==="stacks")await tap(view);
  const lord=p.locator('#formation [data-kind="boss"]'),candidate=p.locator("#grid .tile[data-key^='boss:']").first();
  const key=await candidate.getAttribute("data-key");
  assert.notEqual(key,await lord.getAttribute("data-key"));
  await candidate.dragTo(slot);
  assert.equal(await slot.getAttribute("data-key"),null);
  await candidate.dragTo(lord);
  assert.equal(await lord.getAttribute("data-key"),key);
  await tap(lord);
  await tap(p.locator(".spreadRow .tile[data-key^='boss:']").nth(1));
  const pair=p.locator("#read canvas");
  assert.equal(await pair.count(),2);
  assert(await pair.evaluateAll(ns=>ns.every(n=>!n.hasSlots&&!n.frontLabel.includes("undefined"))));
  await tap(pair.last());
  assert(await pair.last().evaluate(n=>n.classList.contains("baseline")));
  await pair.first().focus();await p.keyboard.press("f");await p.waitForTimeout(200);
  assert(await pair.first().evaluate(n=>n.back));
  await tap(p.locator("#trail button").first());
  if(await p.locator(".spreadRow:not(.folding)").count())await p.keyboard.press("Escape");
  await lord.dragTo(p.locator("#trail button").first());
  assert.equal(await lord.getAttribute("data-key"),null);
  assert.deepEqual(errors,[]);
  console.log(phone?"touch OK":"mouse OK");
  await p.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const phone of [false,true])await run(browser,phone)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
