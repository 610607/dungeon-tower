// End-to-end against the isolated Lab save, with real mouse / CDP touch events.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");

async function run(browser,phone){
  const p=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1280,height:800},
    isMobile:phone,hasTouch:phone});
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
      if(phone)await touch("touchMove",q,z);else await p.mouse.move(q,z);
    }
    await wait(210);console.log(a,b,await p.evaluate(()=>[drag?.target?.type,drag?.target?.at]));
    if(phone)await touch("touchEnd");else await p.mouse.up();
    await wait(410);
    assert.equal(await p.evaluate(()=>desk.actions.state),"closed");
  };
  await p.goto((process.env.WAREHOUSE_URL||"http://127.0.0.1:8713/warehouse.html")+"?sample=1");
  await loc("#dock [data-entry]").waitFor();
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
  await tap(plans);await shot("presets");
  assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll("#plans .tile")].slice(0,5).map(n=>n.dataset.tool)),["live","floor:0","floor:1","floor:2","new"]);
  await drag("#plans [data-tool=new]",at(1),false,.93);
  await shot("insert");
  assert.equal((await read())[2],"ref:new");
  assert.equal(await p.evaluate(()=>book.plans.length),0);
  await drag(at(2),at(0),false,.08);
  await shot("reorder");
  assert.equal((await read())[0],"ref:new");
  await drag(at(0),at(2));
  await shot("pair");
  assert.deepEqual((await read())[1].entries,[orig[1],"ref:new"]);
  await tap(at(1));await shot("spread");
  await drag('.spreadRow:not(.folding) [data-tool=new]',first);
  assert.deepEqual(await read(),orig);
  await tap(first);
  await choose("#grid [data-tool=merge]");
  await tap("#grid [data-tool=scrap]");
  await shot("multi");
  await drag("#grid [data-tool=merge]",at(1),false,.9);
  await shot("batch");
  assert.deepEqual((await read()).slice(2,4),["ref:merge","ref:scrap"]);
  await choose("#dock [data-tool=merge]");
  await tap("#dock [data-tool=scrap]");
  await tap("#multi button:text-is('组堆')");
  await shot("bundle");
  assert.deepEqual((await read()).at(-1).entries,["ref:merge","ref:scrap"]);
  await p.reload();await loc('#dock [data-entry="4"]').waitFor();await wait(600);
  await loc(at(4)).scrollIntoViewIfNeeded();await wait(400);
  await drag(at(4),first);
  assert.deepEqual(await read(),orig);
  await choose(at(0));await tap(at(1));await tap("#multi .pickCancel");
  assert.deepEqual(await read(),orig);
  await choose(at(0));await tap(at(1));
  await drag(at(0),first);
  assert.deepEqual(await read(),orig.slice(2));
  await tap(plans);
  await drag('#plans [data-tool="floor:0"]','#plans [data-tool=new]');
  await tap("#review .active");
  await shot("saved");
  assert.equal(await p.evaluate(()=>book.plans.length),1);
  assert.deepEqual(errors,[]);
  await p.close();console.log(phone?"touch OK":"mouse OK");
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const phone of [false,true])await run(browser,phone)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
