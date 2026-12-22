// python3 web/card-lab/build.py && node playtest/ui-card-lab.js
const {chromium}=require("playwright");
const {pathToFileURL}=require("node:url");
const assert=require("node:assert/strict");
const path=require("node:path");
async function exercise(browser,phone){
  const viewport=phone?{width:390,height:844}:{width:1280,height:800};
  const p=await browser.newPage({viewport,hasTouch:phone,isMobile:phone});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.goto(process.env.CARD_URL||pathToFileURL(path.resolve("dist/card-lab.html")).href);
  await p.waitForSelector("[data-card=wolf]",{timeout:5000});
  const c=await p.context().newCDPSession(p);
  const touch=(type,x,y)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y}]});
  const wait=()=>p.waitForTimeout(530);
  const shot=async name=>{
    if(process.env.CARD_SHOTS)await p.screenshot({path:path.join(process.env.CARD_SHOTS,"lab-"+(phone?"phone":"desktop")+name+".png")});
  };
  async function point(id,u=.5,v=.5){
    const b=await p.locator('[data-card="'+id+'"]').boundingBox();
    assert(b,id+" visible");
    return [b.x+u*b.width,b.y+v*b.height];
  }
  async function tap(...args){
    const xy=await point(...args);
    if(phone)await p.touchscreen.tap(...xy);else await p.mouse.click(...xy);
    await wait();
  }
  async function drag(id,end,preview=false,origin=.5){
    const start=await point(id,.5,origin);
    if(phone)await touch("touchStart",...start);
    else {await p.mouse.move(...start);await p.mouse.down()}
    for(let i=1;i<=12;i++){
      const xy=start.map((x,j)=>x+(end[j]-x)*i/12);
      if(phone)await touch("touchMove",...xy);else await p.mouse.move(...xy);
    }
    if(preview){await wait();await shot("-drag")}
    if(phone)await touch("touchEnd");else await p.mouse.up();
    await wait();
  }
  async function check(expect){
    const actual=await p.evaluate(()=>Object.fromEntries(table.places));
    for(const [key,value] of Object.entries(expect))assert.equal(actual[key],value,key);
    assert.equal(await p.locator(".hit").count(),18);
    assert.deepEqual(errors,[]);
  }
  const slot=i=>point("wolf",.67,(109+Math.floor(i/3)*150+i%3*41)/544);
  const cell=async key=>{
    const b=await p.locator('[data-place="'+key+'"]').boundingBox();
    return [b.x+b.width/2,b.y+b.height/2];
  };
  async function exit(){
    const el=p.locator(".exit");
    if(phone)await el.tap();else await el.click();
    await wait();
  }
  await wait();await shot("");
  await p.evaluate(()=>window.beforeCards=new Map([...views].map(([id,v])=>[id,[v.paper,v.body]])));
  await drag("fox",await cell("field/1"));
  await check({fox:"field/1",wolf:"field/0"});
  await shot("-pair");
  await drag("fox",await cell("bag/2"));
  await check({fox:"bag/2"});
  await drag("wolf",await cell("bag/1"));
  await check({wolf:"field/0",brazier:"bag/1"});
  await drag("fox",await cell("field/0"));
  await check({fox:"field/0",wolf:"bag/2","glyph-301":"wolf/when"});
  await tap("fox");await shot("-fox");
  await tap("fox",.5,.935);await shot("-fox-open");
  await drag("fox",[5,5],false,.07);
  await check({fox:"field/0",wolf:"bag/2"});
  assert(await p.evaluate(()=>focused&&host().open));
  await drag("fox",await cell("bag/2"),false,.07);
  await check({fox:"bag/2",wolf:"field/0"});
  assert(await p.evaluate(()=>[...beforeCards].every(([id,[paper,body]])=>views.get(id).paper===paper&&views.get(id).body===body)));
  await tap("wolf");
  await tap("wolf",.82,.1);await shot("-back");
  await tap("wolf");
  const pull=await point("wolf",.5,.94);
  await drag("wolf",[pull[0],pull[1]+90],false,.94);
  await shot("-open");
  assert(await p.locator("[data-card=glyph-301]").isVisible());
  await tap("wolf",.5,.075);
  assert(!await p.locator("[data-card=glyph-301]").isVisible());
  await tap("glyph-101");
  if(phone){await shot("-rune");await tap("glyph-101")}
  await tap("wolf",.6,191/544);
  await check({"glyph-101":"wolf/target"});
  await tap("wolf",.56,150/544);
  await tap("glyph-201");await check({"glyph-201":"wolf/effect"});
  await drag("poison",await slot(1),true);
  await check({poison:"wolf/effect","glyph-201":"hand"});
  await drag("glyph-101",await slot(1));
  await check({"glyph-101":"wolf/effect",poison:"wolf/target"});
  await shot("-inset");
  await drag("poison",[viewport.width/2,viewport.height*.88]);
  await check({poison:"hand"});
  await tap("glyph-301");
  const out=p.locator("#out");await out.waitFor({timeout:1500});
  if(phone)await out.tap();else await out.click();
  await wait();await check({"glyph-301":"hand"});
  await drag("glyph-101",[10,10]);await check({"glyph-101":"wolf/effect"});
  await drag("glyph-201",await slot(0));await check({"glyph-201":"wolf/when"});
  await drag("fear",await slot(5));await check({fear:"wolf/1/target"});
  await drag("glyph-101",await slot(7));await check({"glyph-101":"wolf/2/effect"});
  await drag("fear",await slot(7));await check({"glyph-101":"wolf/1/target",fear:"wolf/2/effect"});
  await shot("-full");
  await exit();await tap("brazier");await shot("-item");
  await drag("poison",await point("brazier",.6,311/448),true);
  await check({poison:"hand"});
  await drag("poison",await point("brazier",.6,352/448),true);
  await check({poison:"brazier/effect"});
  await exit();await tap("wolf");await tap("wolf",.5,.93);
  assert(await p.locator("[data-card=fear]").isVisible());
  await p.setViewportSize({width:360,height:670});await wait();
  await shot("-compact");await check({"glyph-201":"wolf/when","glyph-101":"wolf/1/target"});
  await p.close();console.log(phone?"触控通过":"鼠标通过");
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const phone of [false,true])await exercise(browser,phone)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
