// Run after web/build.py with TABLE_URL pointing at the game.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");

async function exercise(browser,m){
  const viewport=m?{width:390,height:844}:{width:1600,height:960};
  const p=await browser.newPage({viewport,isMobile:m,hasTouch:m});
  const err=[];
  p.setDefaultTimeout(9000);
  p.on("pageerror",e=>err.push(e.message));
  const wait=n=>p.waitForTimeout(n);
  const shot=async name=>{
    await wait(450);
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+"/"+(m?"mobile":"desktop")+name+".png"});
  };
  await p.goto(process.env.TABLE_URL||"http://127.0.0.1:3000/");
  const f=await (await p.waitForSelector("#card-table")).contentFrame();
  await f.waitForSelector("#dock .tile,#grid .tile");
  const tap=async s=>{
    await f.locator(s).first()[m?"tap":"click"]();
    await wait(800);
  };
  const client=await p.context().newCDPSession(p);
  const geometry=()=>f.evaluate(()=>{
   const rect=n=>n.getBoundingClientRect(),first=rect(grid.firstElementChild),last=rect(grid.lastElementChild)
   return {start:first.top,end:last.bottom,battle:rect(formation).bottom,hand:rect(dock).top,
   offset:shelfRange.position,y:shelf.scrollTop,max:shelf.scrollHeight-shelf.clientHeight}
  })
  async function pan(direction){
   const g=await geometry(),x=m?13:650,span=Math.floor(g.hand-g.battle-50)
   if(!m){await p.mouse.move(x,g.battle+90);await p.mouse.wheel(0,direction*3600)}
   else{
    let y=direction<0?g.battle+25:g.hand-25
    const touch=type=>client.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:type==='End'?[]:[{x,y}]})
    await touch('Start')
    for(let i=0;i<12;i++){y-=direction*span/12;await touch('Move');await wait(14)}
    await touch('End')
   }
   await wait(450)
  }
  await tap('#formation [data-tool=watch]')
  await wait(450)
  await tap('#battleToggle')
  await tap('#battleToggle')
  await pan(1)
  console.log('short',await geometry())
  for(let i=0;i<8&&(await geometry()).y>0;i++)await pan(-1)
  const short=await geometry()
  console.log(short)
  assert(short.start>short.battle)
  await shot('short')
  const background=async()=>{
   const g=await geometry()
   const y=g.hand-68
   await (m?p.touchscreen.tap(32,y):p.mouse.click(32,y))
   await wait(650)
  }
  // Open the field card directly, without opening a warehouse pile.
  await tap('#formation [data-kind=mob][data-key]')
  assert(await f.evaluate(()=>focusCards.length===1&&desk.pile.state==="projected"&&spread.active))
  await background()
  assert(await f.evaluate(()=>!focusCards.length&&desk.pile.state==="closed"&&!spread.active&&!document.querySelector('.spreadRow,.spreadBase,.unpacked')&&getComputedStyle(formation).visibility==='visible'))
  assert.equal((await geometry()).start,short.start)
  await shot('returned')
  await tap('#formation [data-kind=mob][data-key]')
  await tap('.spreadRow .tile:not(.selected)')
  assert(await f.evaluate(()=>focusCards.length===2&&desk.pile.state==="projected"))
  await shot('compare')
  await background()
  assert(await f.evaluate(()=>!focusCards.length&&!spread.active))
  await tap('#trail button:nth-child(3)')
  await tap('#trail button:first-child')
  assert.equal((await geometry()).start,short.start)
  // A manually opened pile must survive detail dismissal.
  await tap('#grid .pile')
  await wait(450)
  assert(await f.evaluate(()=>getComputedStyle(formation).visibility==='visible'&&document.querySelector('.spreadRow .tile').getBoundingClientRect().top>formation.getBoundingClientRect().bottom))
  await shot('pile')
  await tap('.spreadRow .tile')
  await background()
  assert(await f.evaluate(()=>!focusCards.length&&desk.pile.state==="open"&&spread.active))
  // Tap the exposed margin above the stack, away from its members.
  if(m)await p.touchscreen.tap(2,short.battle+12);
  else await p.mouse.click(5,short.battle+12);
  await wait(650);
  assert(await f.evaluate(()=>!spread.active))
  // Exercise both scroll limits on the late-game inventory.
  await p.evaluate(raw=>__import(raw,0),require('fs').readFileSync('web/preview/late.save','utf8'))
  await wait(1300)
  await tap('#formation [data-tool=watch]')
  await wait(550)
  await pan(1);console.log('large',await geometry())
  for(let i=0;i<8&&(await geometry()).y>0;i++)await pan(-1)
  const top=await geometry()
  console.log(top)
  await shot('first')
  assert(top.y===0&&top.start>top.battle)
  for(let i=0;i<24;i++){
   const g=await geometry()
   if(g.max-g.y<2)break
   await pan(1)
  }
  const bottom=await geometry()
  console.log(bottom)
  await shot('last')
  assert(bottom.end<=bottom.hand-50)
  await tap('#battleToggle')
  await tap('#battleToggle')
  assert.equal((await geometry()).end,bottom.end)
  assert.deepEqual(err,[])
  await p.close();
  console.log(m?"touch ok":"desktop ok");
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    for(const phone of [false,true])await exercise(browser,phone);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
