// 从牌堆抽出、归堆、直接镶嵌及卸下。全程核对实例和物理对象。
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
async function run(browser,phone){
  const viewport=phone?{width:390,height:844}:{width:1280,height:800};
  const p=await browser.newPage({viewport,isMobile:phone,hasTouch:phone});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.goto(process.env.CARD_URL||pathToFileURL(path.resolve("dist/card-lab.html")).href);
  await p.waitForSelector("[data-card=wolf]",{timeout:5000});
  const wait=ms=>p.waitForTimeout(ms);
  const point=async (id,u=.5,v=.5)=>{
    const r=await p.locator('[data-card="'+id+'"]').boundingBox();
    assert(r,id);
    return [r.x+r.width*u,r.y+r.height*v];
  };
  const c=await p.context().newCDPSession(p);
  const touch=(type,x,y)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y}]});
  const mode=phone?"phone":"desktop";
  const shot=async name=>{
    if(process.env.CARD_SHOTS)await p.screenshot({path:path.join(process.env.CARD_SHOTS,mode+"-"+name+".png")});
  };
  const tap=async (id,u=.5)=>{
    const xy=await point(id,u);
    if(phone)await p.touchscreen.tap(...xy);else await p.mouse.click(...xy);
    await wait(660);
  };
  async function drag(start,end){
    if(phone)await touch("touchStart",...start);
    else{await p.mouse.move(...start);await p.mouse.down()}
    await wait(210);
    for(let i=1;i<=17;i++){
      const xy=start.map((a,k)=>a+(end[k]-a)*i/17);
      if(phone)await touch("touchMove",...xy);else await p.mouse.move(...xy);
      await wait(23);
    }
    await wait(510);
    if(phone)await touch("touchEnd");else await p.mouse.up();
    await wait(650);
  }
  await p.evaluate(()=>window.identities=new Map([...views].map(([id,v])=>[id,[v.body,v.paper,v.card]])));
  await wait(480);
  await shot("closed");
  await tap("glyph-101");
  assert.equal(await p.evaluate(()=>spread),"ice");
  await shot("fan");
  await tap("glyph-103",.32);
  assert.equal(await p.evaluate(()=>loose),"glyph-103");
  await shot("single");
  await drag(await point("glyph-103"),await point("glyph-101"));
  assert.equal(await p.evaluate(()=>loose),null);
  await tap("glyph-201");
  await shot("fire");
  const socket=await point("wolf",.5,.98);
  await drag(await point("glyph-204",.33),socket);
  assert.equal(await p.evaluate(()=>table.at("wolf/1/effect")),"glyph-204");
  await shot("set");
  await drag(socket,[viewport.width*.5,viewport.height*.82]);
  assert.equal(await p.evaluate(()=>table.places.get("glyph-204")),"hand");
  await tap("glyph-201");
  assert.equal(await p.evaluate(()=>views.get("glyph-204").pile.group.length),6);
  await shot("back");
  if(phone)await p.touchscreen.tap(18,80);else await p.mouse.click(18,80);
  await wait(620);
  assert.equal(await p.evaluate(()=>spread),null);
  assert(await p.evaluate(()=>[...identities].every(([id,[body,paper,card]])=>{
    const v=views.get(id);
    return v.body===body&&v.paper===paper&&v.card===card;
  })));
  assert.deepEqual(errors,[]);
  console.log(mode,"OK");
  await p.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const phone of [true,false])await run(browser,phone)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
