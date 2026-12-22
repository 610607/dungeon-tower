// End-to-end against the isolated Lab save, with real mouse / CDP touch events.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");

async function run(browser,phone){
  const p=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1280,height:800},
    isMobile:phone,hasTouch:phone,recordVideo:process.env.RECORD_DIR?{dir:process.env.RECORD_DIR,size:phone?{width:390,height:844}:{width:1280,height:800}}:undefined});
  p.setDefaultTimeout(6500);
  const errors=[];p.on("pageerror",e=>{errors.push(e.message);console.error(e)});
  const c=await p.context().newCDPSession(p);
  const wait=n=>p.waitForTimeout(n),loc=s=>p.locator(s).first();
  const tap=async s=>{await loc(s)[phone?"tap":"click"]();await wait(300)};
  const point=async s=>{
    const r=await loc(s).boundingBox();
    return [r.x+r.width*.5,r.y+r.height*.43];
  };
  const touch=(type,x,y)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:x==null?[]:[{x,y}]});
  const drag=async(a,b,hold=false,ratio=.5)=>{
    const [x,y]=await point(a),[u,v]=await point(b);
    const endX=u+(ratio-.5)*(await loc(b).boundingBox()).width;
    if(phone)await touch("touchStart",x,y);
    else{await p.mouse.move(x,y);await p.mouse.down()}
    await wait(phone?(hold?650:260):40);
    if(hold&&phone)assert.equal(await p.evaluate(()=>desk.actions.state),"pressed");
    for(let i=1;i<=10;i++){
      const q=x+(endX-x)*i/10,z=y+(v-y)*i/10;
      if(phone)await touch("touchMove",q,z);else await p.mouse.move(q,z);await wait(23);
    }
    await wait(210);console.log(a,b,await p.evaluate(()=>[drag?.target?.type,drag?.target?.at]));
    if(phone)await touch("touchEnd");else await p.mouse.up();
    await wait(410);
    assert.equal(await p.evaluate(()=>desk.actions.state),"closed");
  };
  await p.goto((process.env.WAREHOUSE_URL||"http://127.0.0.1:8713/warehouse.html")+"?sample=1");
  await loc("#dock [data-entry]").waitFor();await require("./hand-open")(p);
  const shot=async name=>{
    await wait(450);
    if(process.env.CARD_SHOTS)await p.screenshot({path:process.env.CARD_SHOTS+"/"+(phone?"phone":"desktop")+"-"+name+".png"});
  };
  const first="#trail button:first-child",plans="#trail button:nth-child(2)";
  const read=()=>p.evaluate(()=>hand.entries);
  const at=i=>'#dock > [data-entry="'+i+'"]';
  const choose=async s=>{
    if(phone){
      const [x,y]=await point(s);
      await touch("touchStart",x,y);await wait(670);await touch("touchEnd");await wait(300);
      await tap(".actStrip [data-id=multi]");
    }else await loc(s).click({modifiers:["Control"]});
    await wait(350);
  };
  await wait(660);
  const orig=await read();
  const state=()=>p.evaluate(()=>[desk.selection.state,multi.keys.length]);
  const spreadCard=".spreadRow:not(.folding) .tile:first-child";
  const wolf='#grid .pile[aria-label="雪狼"]',fox='#grid .pile[aria-label="火狐"]';
  await tap("#types button:nth-child(2)");
  await tap(wolf);await wait(500);
  await shot("wolves");
  const second=".spreadRow:not(.folding) .tile:nth-child(2)";
  const third=".spreadRow:not(.folding) .tile:nth-child(3)";
  const pair=()=>p.locator("#read .fullCard").evaluateAll(nodes=>nodes.map(n=>n.dataset.key));
  await tap(spreadCard);await wait(440);await tap(second);
  const [a,b]=await pair();
  assert(a&&b&&a!==b);
  await tap("#read .fullCard:last-child");
  const next=await loc(third).getAttribute("data-key");
  await tap(third);await wait(400);
  assert.deepEqual(await pair(),[next,b]);
  await shot("fixed");
  if(phone)await p.touchscreen.tap(5,55);else await p.mouse.click(5,55);
  await wait(500);
  assert.deepEqual(await pair(),[]);
  await choose(spreadCard);
  assert.deepEqual(await state(),["picking",1]);
  const back=()=>phone?p.touchscreen.tap(13,56):p.keyboard.press("Escape");
  await back();await wait(450);
  assert.deepEqual(await state(),["picking",1]);
  await tap(fox);await wait(470);
  await tap(spreadCard);
  assert.deepEqual(await state(),["picking",2]);
  await tap(plans);await tap("#plans [data-tool=live]");
  assert.deepEqual(await state(),["picking",3]);
  await tap(first);await wait(500);
  await shot("cross");
  await drag("#multi .tile","#grid [data-tool=scrap]");
  assert.deepEqual(await state(),["picking",3]);
  assert.equal(await p.locator("#review[open]").count(),0);
  await tap("#multi .tile");await wait(500);
  await shot("tray");
  await tap(spreadCard);await wait(500);
  await tap(".spreadRow:not(.folding) .tile:nth-child(2)");
  assert.equal(await p.locator("#read .fullCard").count(),2);
  await tap("#read .fullCard:last-child");
  assert(await p.locator("#read .fullCard:last-child").evaluate(n=>n.classList.contains("baseline")));
  await shot("compare");
  if(phone)await p.touchscreen.tap(5,55);else await p.mouse.click(5,55);
  await wait(350);
  assert.deepEqual(await state(),["picking",3]);
  assert.equal(await p.locator("#read .fullCard").count(),0);
  await drag(".spreadRow:not(.folding) .tile:nth-child(3)",first);
  assert.deepEqual(await state(),["picking",2]);
  await tap(plans);
  await drag("#multi .tile","#plans [data-tool=new]");
  assert.deepEqual(await state(),["reviewing",2]);
  await shot("review");
  await tap("#review button:first-child");
  assert.deepEqual(await state(),["picking",2]);
  await tap(first);
  const expected=new Set([...orig,...await p.evaluate(()=>multi.keys)]);
  await drag("#multi .tile",at(1),false,.9);
  assert.equal((await read()).length,expected.size);
  assert.deepEqual(await state(),["idle",0]);
  await shot("result");
  assert.deepEqual(errors,[]);
  await p.close();if(p.video())console.log(await p.video().path());console.log(phone?"touch OK":"mouse OK");
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const phone of [false,true])await run(browser,phone)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
