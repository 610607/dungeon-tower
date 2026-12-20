// Run against the two preview documents with phone or desktop as argument.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
async function run(browser,phone){
  const viewport=phone?{width:390,height:844}:{width:1440,height:900};
  const page=await browser.newPage({viewport,isMobile:phone,hasTouch:phone});
  const errors=[];
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.stack.slice(0,420))});
  page.setDefaultTimeout(8500);
  const client=await page.context().newCDPSession(page);
  const wait=ms=>page.waitForTimeout(ms);
  const url=process.env.TABLE_URL||"http://127.0.0.1:3000/";
  let frame;
  async function start(path,selector){
    await page.goto(url+path);
    frame=await (await page.waitForSelector("#card-table")).contentFrame();
    await frame.waitForSelector(selector);
    await wait(700);
  }
  const find=s=>frame.locator(s).first();
  async function tap(s,ms=650){await find(s)[phone?"tap":"click"]();await wait(ms)}
  const shot=async name=>{
    if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+"/"+(phone?"mobile":"desktop")+name+".png"});
  };
  async function drag(from,to,cancel){
    const r=await find(from).boundingBox(),d=await find(to).boundingBox();
    const x=r.x+r.width*.5,y=r.y+r.height*.43;
    const touch=(type,x,y)=>client.send("Input.dispatchTouchEvent",{type:"touch"+type,touchPoints:x==null?[]:[{x,y}]});
    if(phone)await touch("Start",x,y);
    else{await page.mouse.move(x,y);await page.mouse.down()}
    await wait(265);
    for(let i=1;i<=10;i++){
      const a=x+(d.x+d.width/2-x)*i/10,b=y+(d.y+d.height/2-y)*i/10;
      if(phone)await touch("Move",a,b);else await page.mouse.move(a,b);
      await wait(16);
    }
    await wait(240);
    console.log(from,await frame.evaluate(()=>[desk.carry.state,drag?.target?.type,desk.pile.state]));
    assert(await frame.evaluate(()=>drag?.held));
    if(phone)await touch(cancel?"Cancel":"End");
    else{if(cancel)await page.keyboard.press("Escape");await page.mouse.up()}
    await wait(750);
    assert(await frame.evaluate(()=>!drag&&!session.active&&desk.input.state==="idle"&&desk.carry.state==="idle"));
  }
  await start("city.html","#plans .tile");
  await shot("hall");
  await tap('#plans [data-tool="city:skills"]',1050);
  await shot("skills");
  const slot='[data-leaf-slot="0"]';
  await drag(".wing.left .tile",slot,true);
  assert.equal(await find(slot+" canvas").count(),0);
  await drag(".wing.left .tile",slot,false);
  assert.equal(await find(slot+" canvas").count(),1);
  await shot("equipped");
  await tap(".wing.right .tile",950);
  await tap(".leafActions button",400);
  await shot("replace");
  await tap(".deckTop button",950);
  assert.equal(await find(".deckHero:not([inert])").getAttribute("data-id"),"civic:skills");
  await tap(slot);
  assert.equal(await find(slot+" canvas").count(),0);
  await tap(".deckTop button",900);
  await tap('#plans [data-tool="city:chain"]',950);
  await tap(".wing.left .tile",1000);
  await tap(".leafActions button");
  await tap(".leafActions button",900);
  await shot("chain");
  assert(await frame.evaluate(()=>document.querySelector(".deckHero:not([inert])").dataset.id==="civic:chain/1"));
  assert.deepEqual(errors,[]);
  console.log("city OK");
  await start("","#dock .tile");
  await tap('#formation [data-tool="watch"]');
  await tap('#formation [data-kind="mob"][data-key]');
  await drag(".spreadRow .tile","#dock",true);
  assert(await frame.evaluate(()=>desk.pile.state==="projected"&&focusCards.length===1&&spread.active));
  await shot("restored");
  await page.keyboard.press("Escape");await wait(450);
  assert(await frame.evaluate(()=>desk.pile.state==="closed"&&!spread.active));
  await tap("#grid .pile");
  await drag(".spreadRow .tile","#dock",true);
  assert(await frame.evaluate(()=>desk.pile.state==="open"&&spread.active));
  await page.keyboard.press("Escape");await wait(500);
  const id=await frame.evaluate(()=>{
    const plan=makePlan(slotKeys(game.state.floors[0]));
    savePlans();return plan.id;
  });
  await tap("#trail button:nth-child(3)");
  await tap('#plans [data-tool="'+id+'"]');
  await tap(".spreadRow .tile");
  assert(await frame.evaluate(()=>desk.pile.state==="borrowed"));
  await page.keyboard.press("Escape");await wait(500);
  assert(await frame.evaluate(()=>desk.pile.state==="open"&&spread.active&&!focusCards.length));
  await shot("plan");
  assert.deepEqual(errors,[]);
  console.log("return OK");
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{await run(browser,process.argv[2]==="phone")}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
