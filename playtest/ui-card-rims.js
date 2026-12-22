// 逐格检查部下牌底边的鼠标和触屏预览，确认预览没有改变镶嵌状态。
const {chromium}=require("playwright");
const {pathToFileURL}=require("node:url");
const path=require("node:path");
const assert=require("node:assert/strict");
async function run(browser,phone){
  const viewport=phone?{width:390,height:844}:{width:1280,height:800};
  const p=await browser.newPage({viewport,isMobile:phone,hasTouch:phone});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.goto(process.env.CARD_URL||pathToFileURL(path.resolve("dist/card-lab.html")).href);
  p.setDefaultTimeout(5000);
  const wait=()=>p.waitForTimeout(560);
  async function click(selector,u=.5,v=.5){
    const el=p.locator(selector);
    await el.waitFor();
    const r=await el.boundingBox(),x=r.x+r.width*u,y=r.y+r.height*v;
    if(phone)await p.touchscreen.tap(x,y);
    else {await p.mouse.click(x,y);await p.mouse.move(3,3)}
    await wait();
  }
  async function capture(suffix){
    if(!process.env.CARD_SHOTS)return;
    const name=(phone?"phone":"desktop")+"-"+suffix+".png";
    await p.screenshot({path:path.join(process.env.CARD_SHOTS,name)});
  }
  const wolf="[data-card=wolf]";
  await click(wolf);await click(wolf,.5,.93);
  for(const [id,y] of [["glyph-201",300],["poison",491]]){
    await click(wolf,.58,y/544);
    await click("[data-card="+id+"]");
  }
  await click(".exit");
  const expected=await p.evaluate(()=>Object.fromEntries(table.places));
  assert.equal(expected["glyph-301"],"wolf/when");
  assert.equal(expected["glyph-201"],"wolf/1/effect");
  assert.equal(expected.poison,"wolf/2/target");
  await capture("set");
  const touch=await p.context().newCDPSession(p);
  async function scan(id,open){
    const el=p.locator("[data-card="+id+"]"),r=await el.boundingBox();
    const px=i=>r.x+r.width*(.5+((Math.floor(i/3)-1)*36+(i%3-1)*9)/(open?160:144));
    const y=r.y+r.height-(open?8:4);
    const input=(type,i)=>touch.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x:px(0)+25*i,y}]});
    for(const i of [0,1,2,3,4,5,6,7,8]){
      if(phone)await input(i?"touchMove":"touchStart",i);
      else await p.mouse.move(px(i),y);
      await p.waitForTimeout(i===0?400:75);
      assert.equal(await p.evaluate(()=>peek?.index),i,id+" #"+i);
      if([0,4,8].includes(i)){
        await p.waitForTimeout(170);await capture(id+"-"+(open?"open":"board")+"-"+i);
      }
    }
    if(phone)await input("touchEnd",0);
    else await p.mouse.move(2,2);
    await wait();
    assert.equal(await p.locator(".peek").isVisible(),false);
    assert.deepEqual(await p.evaluate(()=>Object.fromEntries(table.places)),expected);
  }
  await scan("wolf",false);
  await scan("fox",false);
  await click(wolf);await capture("front");
  await scan("wolf",true);
  await click(wolf,.5,.93);await capture("drawn");
  await click(".exit");
  await click("[data-rim=compare]");await capture("ranks");
  assert.equal(await p.locator("dialog figure").count(),6);
  await click("[data-rim=return]");
  async function position(id,index){
    if(id==="hand")return [viewport.width/2,viewport.height*.81];
    const r=await p.locator("[data-card="+id+"]").boundingBox();
    if(index==null)return [r.x+r.width/2,r.y+r.height/2];
    const center=id==="brazier"?0:1;
    const x=(Math.floor(index/3)-center)*36+(index%3-1)*9;
    return [r.x+r.width*(.5+x/144),r.y+r.height-4];
  }
  async function drop(from,to,id,place,other){
    const start=await position(...from),end=await position(...to);
    const send=(type,[x,y])=>touch.send("Input.dispatchTouchEvent",{
      type,touchPoints:type==="touchEnd"?[]:[{x,y}]});
    if(phone){await send("touchStart",start);await p.waitForTimeout(260)}
    else {await p.mouse.move(...start);await p.mouse.down()}
    const before=await p.evaluate(()=>Object.fromEntries(table.places));
    for(let step=1;step<=12;step++){
      const point=start.map((v,i)=>v+(end[i]-v)*step/12);
      if(phone)await send("touchMove",point);else await p.mouse.move(...point);
    }
    await p.waitForTimeout(290);
    if(phone&&to[0]==="wolf"){
      for(const [dx,index] of [[8,4],[-9,4],[24,5],[0,4]]){
        await send("touchMove",[end[0]+dx,end[1]+3]);
        await p.waitForTimeout(65);
        assert.equal(await p.evaluate(()=>peek?.index),index);
      }
    }
    assert.deepEqual(await p.evaluate(()=>Object.fromEntries(table.places)),before);
    assert.deepEqual(await p.evaluate(()=>[grab.v.card.id,grab.plan?.to,peek?.index,focused]),
      [id,place,to[1],false]);
    if(phone)await send("touchEnd",end);else await p.mouse.up();
    await wait();
    if(other)before[other]=before[id];
    if(place)before[id]=place;
    assert.deepEqual(await p.evaluate(()=>Object.fromEntries(table.places)),before);
  }
  await drop(["glyph-101"],["brazier",0],"glyph-101",undefined);
  await drop(["glyph-101"],["brazier",1],"glyph-101","brazier/effect");
  await drop(["brazier",1],["wolf",4],"glyph-101","wolf/1/effect","glyph-201");
  await drop(["wolf",4],["fox",1],"glyph-101","fox/effect");
  await drop(["brazier",1],["hand"],"glyph-201","hand");
  await drop(["fear"],["fox",1],"fear","fox/effect","glyph-101");
  assert.deepEqual(errors,[]);
  await p.close();console.log(phone?"触控通过":"鼠标通过");
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const phone of [false,true])await run(b,phone)}
  finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
