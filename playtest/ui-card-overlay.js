const {chromium}=require("playwright");
const assert=require("node:assert/strict");
async function test(browser,phone){
  const mode=phone?"phone":"desktop",errors=[];
  const original=phone?{width:390,height:844}:{width:1280,height:800};
  const p=await browser.newPage({viewport:original,hasTouch:phone,isMobile:phone});
  p.on("pageerror",e=>{console.error(e.message);errors.push(e.message)});
  p.setDefaultTimeout(6500);
  await p.goto(process.env.WAREHOUSE_URL||"http://127.0.0.1:8713/warehouse.html?sample=1");
  await p.waitForSelector("#grid .tile");
  const c=await p.context().newCDPSession(p);
  const touch=(type,x,y)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y}]});
  const wait=ms=>p.waitForTimeout(ms);
  const tap=async sel=>{await p.locator(sel).first()[phone?"tap":"click"]();await wait(610)};
  const shot=async name=>{if(process.env.CARD_SHOTS)await p.screenshot({path:process.env.CARD_SHOTS+"/"+mode+"-"+name+".png"})};
  await wait(750);
  for(const size of [{width:980,height:670},{width:600,height:710},original]){
    await p.setViewportSize(size);await wait(480);
    assert(await p.evaluate(()=>[...grid.children,...dock.children].every(n=>!n.motion||n.motion.layers.every(l=>Math.abs((l.pos?.w??n.offsetWidth)-n.offsetWidth)<1))));
  }
  await shot("scale");
  const coords=()=>p.evaluate(()=>[...grid.children].map(n=>[n.offsetLeft,n.offsetTop,n.offsetWidth,n.offsetHeight]));
  const before=await coords(),pile='#grid .tile:has-text("火狐")';
  const row=".spreadRow:not(.folding)";
  const nth=i=>row+" .tile:nth-child("+i+")";
  async function checkCover(base){
    const cover=await p.locator(base).first().getAttribute("data-key");
    assert(await p.locator(row).evaluate((el,key)=>{
      const cards=[...el.children],z=n=>Number(getComputedStyle(n).zIndex);
      const front=cards.find(n=>n.dataset.key===key);
      return front&&cards.every(n=>n===front||(z(front)>z(n)&&front.offsetLeft>=n.offsetLeft));
    },cover));
  }
  // 两张小牌只需要覆盖周围牌，不应因倾斜或悬停多出一块局部滚动区。
  const bones='#grid .tile:has-text("骷髅兵")';
  await p.locator(bones).first().scrollIntoViewIfNeeded();
  await wait(250);await tap(bones);
  assert(await p.locator(row).evaluate(el=>{
    const style=getComputedStyle(el);
    return el.children.length===2&&!el.panX&&!el.panY&&style.overflow==="clip"&&
      style.scrollbarWidth==="none"&&[...el.children].every(n=>{
        const r=n.getBoundingClientRect();
        return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest(".tile")===n;
      });
  }));
  await shot("bones");
  await p.keyboard.press("Escape");await wait(450);
  await p.evaluate(()=>shelf.scrollTop=0);await wait(350);
  const handPile='#dock [data-entry="2"]';
  await tap(handPile);await checkCover(handPile);await shot("hand");
  await tap(pile);await checkCover(pile);await shot("spread");
  async function checkLevels(){
    assert(await p.locator(row).evaluate(el=>[...el.children].every(n=>{
      const r=n.getBoundingClientRect();
      return [.11,.29].every(u=>document.elementFromPoint(r.left+u*r.width,r.top+.125*r.height)?.closest(".tile")===n);
    })));
  }
  await checkLevels();
  await tap(nth(1));await shot("pin");
  await tap(nth(2));await shot("compare");
  await checkLevels();
  assert.deepEqual(await coords(),before);
  const both=async value=>assert(await p.evaluate(v=>focusCards.length===2&&focusCards.every(x=>!!x.node.slotRows===v),value));
  await tap("#read canvas");await wait(350);await shot("open");await both(true);
  const anchors=await p.evaluate(()=>focusCards.map(c=>c.key));
  const rail=await p.locator(row).evaluate(el=>{
    const cards=[...el.children],box=el.getBoundingClientRect();
    return {x:box.left+box.width/2,y:box.bottom-76,whole:cards.every(n=>{
      const r=n.getBoundingClientRect();
      return r.top>=document.querySelector("#read").getBoundingClientRect().bottom-2&&r.bottom<=box.bottom;
    })};
  });
  assert(rail.whole);
  if(phone){
    await touch("touchStart",rail.x,rail.y);await wait(260);
    for(let i=1;i<=6;i++)await touch("touchMove",rail.x+i*13,rail.y);
    await touch("touchEnd");
  }else{
    await p.mouse.move(rail.x,rail.y);await p.mouse.down();
    await p.mouse.move(rail.x+80,rail.y,{steps:7});await p.mouse.up();
  }
  await wait(900);await both(true);
  const switched=await p.evaluate(()=>focusCards.map(c=>c.key));
  assert.equal(anchors[0],switched[0]);assert.notEqual(anchors[1],switched[1]);
  await tap("#read canvas:last-child");await wait(350);await both(false);
  await tap("#trail button");
  await tap('#grid .tile:has-text("攻击")');await shot("many");
  assert.equal(await p.locator(row).evaluate(n=>new Set([...n.children].map(x=>x.offsetTop)).size),2);
  await p.setViewportSize(phone?{width:390,height:540}:{width:520,height:525});
  await wait(600);
  const size=await p.locator(row).evaluate(n=>[n.scrollWidth-n.clientWidth,n.scrollHeight-n.clientHeight]);
  assert(await p.locator(row).evaluate(n=>n.panX&&n.panY&&getComputedStyle(n).scrollbarWidth==="none"));
  console.log(mode,size);
  const r=await p.locator(row).boundingBox(),x=r.x+r.width*.36,y=r.y+r.height*.68;
  if(phone){
    await touch("touchStart",x,y);
    for(let i=1;i<=7;i++)await touch("touchMove",x+i*22,y-i*18);
    await touch("touchEnd");
  }else{await p.mouse.move(x,y);await p.mouse.wheel(-180,145)}
  await wait(490);await shot("pan");
  const moved=await p.locator(row).evaluate(n=>[n.scrollLeft,n.scrollTop]);
  console.log(mode,moved);
  assert(size[0]-moved[0]>5&&moved[1]>5);
  assert.deepEqual(errors,[]);await p.close();
}
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{for(const phone of [true,false])await test(b,phone)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
