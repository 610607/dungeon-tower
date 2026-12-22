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
  const drag=async(a,b,hold=false)=>{
    const [x,y]=await point(a),[u,v]=await point(b);
    if(phone)await touch("touchStart",x,y);
    else{await p.mouse.move(x,y);await p.mouse.down()}
    await wait(phone?(hold?650:260):40);
    if(hold&&phone)assert.equal(await p.evaluate(()=>desk.actions.state),"pressed");
    for(let i=1;i<=10;i++){
      const q=x+(u-x)*i/10,z=y+(v-y)*i/10;
      if(phone)await touch("touchMove",q,z);else await p.mouse.move(q,z);
    }
    await wait(150);
    console.log(a,b,await p.evaluate(()=>drag?.target?.type));
    if(phone)await touch("touchEnd");else await p.mouse.up();
    await wait(410);
    assert.equal(await p.evaluate(()=>desk.actions.state),"closed");
  };
  await p.goto((process.env.WAREHOUSE_URL||"http://127.0.0.1:8713/warehouse.html")+"?sample=1");
  await loc("#dock [data-entry]").waitFor();await require("./hand-open")(p);
  const count=()=>p.evaluate(()=>Object.keys(catalog).length);
  const initial=await count();
  const before=await p.evaluate(()=>game.state.floors.map((_,i)=>snapshotFloor(i)));
  const shot=async name=>{if(process.env.CARD_SHOTS)await p.screenshot({path:process.env.CARD_SHOTS+"/"+(phone?"phone":"desktop")+"-"+name+".png"})};
  const handAt=i=>'#dock > [data-entry="'+i+'"]';
  const entries=i=>p.evaluate(i=>planRef(hand.entries[i+4]).entries,i);
  const first=".spreadRow .tile:first-child",next=".spreadRow .tile:nth-child(2)";
  await tap("#grid [data-tool=new]");
  await drag(handAt(1),handAt(4),true);
  await drag(handAt(3),handAt(4));
  assert.equal((await entries(0)).length,2);
  await tap(handAt(4));await wait(350);
  await shot("open");
  const original=await entries(0);
  await drag(first,next);
  assert.deepEqual(await entries(0),original.slice().reverse());
  await tap(handAt(4));await wait(350);
  await drag(first,"#trail button:first-child");
  assert.deepEqual(await entries(0),original.slice(0,1));
  await tap("#grid [data-tool=new]");
  await drag(handAt(3),handAt(5));
  await tap("#grid [data-tool=new]");
  await drag(handAt(4),handAt(6));
  await drag(handAt(5),handAt(6));
  assert.equal((await entries(2)).length,2);
  await tap('#types [data-type=mob]');
  const wolves='#grid .pile[aria-label="雪狼"]';
  await drag(wolves,handAt(4));
  assert((await entries(0)).length>3);
  await tap(handAt(6));await wait(400);await shot("tower");
  await tap(first);await wait(450);
  assert.equal(await loc(first).getAttribute("data-key"),original[0]);
  await p.keyboard.press("Escape");await wait(400);
  await p.keyboard.press("Escape");await wait(400);
  await tap("#battleToggle");
  await drag(handAt(6),"#formation [data-kind=boss]");
  assert.match(await loc("#review p").innerText(),/候补/);
  await shot("review");
  await tap("#review button:first-child");
  assert.deepEqual(await p.evaluate(()=>game.state.floors.map((_,i)=>snapshotFloor(i))),before);
  await drag(handAt(6),"#formation [data-kind=boss]");
  await tap("#review .active");
  assert(await p.evaluate(()=>snapshotFloor(0).mobs[0]===catalog[hand.entries[1]].uid&&snapshotFloor(1).items[0]===catalog[hand.entries[3]].uid));
  await tap("#formation .floors button");
  await tap('#formation [data-tool="floor:1"]');
  assert.equal(await p.evaluate(()=>floorIndex),1);
  await tap("#battleToggle");
  await tap("#types button:first-child");
  await drag('#dock [data-entry="2"]','#grid [data-tool=scrap]');
  await tap("#review button:first-child");
  assert.equal(await count(),initial);
  await tap("#grid [data-tool=merge]");
  await tap("#grid .pile");
  await tap("#review .active");
  assert.equal(await count(),initial-2);
  await p.reload();await loc("#dock .tile").waitFor();await require("./hand-open")(p);
  assert.equal(await count(),initial-2);
  assert.equal((await entries(2)).length,2);
  await drag('#dock [data-entry="2"]','#grid [data-tool=scrap]');
  await tap("#review .active");
  assert.equal(await count(),initial-7);
  assert.equal(await p.evaluate(()=>hand.entries.length),6);
  assert.deepEqual(errors,[]);
  await p.close();if(p.video())console.log(await p.video().path());console.log(phone?"touch OK":"mouse OK");
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const phone of [true,false])await run(browser,phone)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
