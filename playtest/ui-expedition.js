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
    await wait(560);
    if(process.env.CARD_SHOTS)await p.screenshot({path:process.env.CARD_SHOTS+"/"+(phone?"phone":"desktop")+"-"+name+".png"});
  };
  await tap("#battleToggle");
  const watch='#formation [data-tool=watch]',pack='#formation [data-tool=pack]';
  await tap(watch);
  await p.waitForFunction(()=>game.state.visitors.length>0);
  await shot("battle");
  await p.waitForFunction(()=>game.state.packs.length>0,null,{timeout:50000});
  await tap(watch);
  assert(await p.evaluate(()=>!skirmish.running()));
  await tap(pack);
  await shot("loot");
  // 战利品摊在桌上：点一张看详情，候选里先是这一批，再点一张就是比较。
  const first=".lootTray .lootSlot:first-child>.tile",second=".spreadRow .tile:not(.selected)";
  await wait(900);await tap(first);await wait(450);await tap(second);
  assert.equal(await p.locator("#read .fullCard").count(),2);
  await tap("#read .fullCard:last-child");await shot("loot-compare");
  assert(await p.locator("#read .fullCard:last-child").evaluate(n=>n.classList.contains("baseline")));
  if(phone)await p.touchscreen.tap(4,64);else await p.mouse.click(4,64);
  await wait(440);
  assert.equal(await p.locator("#read .fullCard").count(),0);
  const slot='#formation [data-kind=item][data-pos="0"]';
  const key=await loc(first).getAttribute('data-key');
  await drag(first,slot);
  assert.equal(await loc(slot).getAttribute("data-key"),key);
  await shot("deployed");
  assert.deepEqual(errors,[]);
  await p.close();if(p.video())console.log(await p.video().path());console.log(phone?"touch OK":"mouse OK");
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{await Promise.all([false,true].map(phone=>run(browser,phone)))}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
