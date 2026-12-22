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
  await p.goto((process.env.WAREHOUSE_URL||"http://127.0.0.1:8713/warehouse.html")+"?sample=1&rescue=1");
  await loc("#dock [data-entry]").waitFor();await require("./hand-open")(p);
  const shot=async name=>{
    await wait(560);
    if(process.env.CARD_SHOTS)await p.screenshot({path:process.env.CARD_SHOTS+"/"+(phone?"phone":"desktop")+"-"+name+".png"});
  };
  for(const [id,kind] of [[1,"mob"],[2,"boss"]]){
    const visitor='#formation [data-person="'+id+'"]';
    const data=await p.evaluate(id=>game.state.visitors.find(v=>v.id===id),id);
    await shot(kind+"-arrival");
    await tap(visitor);
    await shot(kind+"-target");
    if(id===1){
      await tap("#review button:first-child");
      assert(await p.evaluate(()=>!game.state.watch&&!skirmish.running()));
      await tap(visitor);
    }
    await tap("#review .active");
    await p.waitForSelector(visitor+'[data-role=captive]');
    await shot(kind+"-captured");
    const fee=await p.evaluate(()=>game.recruitCost(game.state.jail[0].id));
    const magic=await p.evaluate(()=>game.state.magic);
    await tap(visitor);
    if(kind==="boss"){
      const paths="#review .paths canvas";
      await tap(paths+":first-child");
      assert.equal(await loc("#review .active").innerText(),"招募部下");
      await tap(paths+":last-child");
      assert.equal(await loc("#review .active").innerText(),"招募层主");
      assert(await loc("#review .paths").evaluate(n=>n.scrollWidth<=n.clientWidth));
    }
    await shot(kind+"-offer");
    await tap("#review .active");
    const unit=await p.evaluate(({id,kind})=>game.state[kind==="boss"?"bosses":"mobs"].find(m=>m.visitorId===id),{id,kind});
    assert(unit);assert.equal(unit.nm,data.nm);
    assert.equal(await p.evaluate(()=>game.state.magic),magic-fee);
    if(kind==="mob"){
      assert.equal(unit.persona,data.persona);
      assert.equal(unit.lines.length,data.lines.length);
    }
    const key=kind+":"+unit.uid;
    const slot='#formation [data-kind="'+kind+'"][data-pos="0"]';
    await shot(kind+"-hand");
    await drag('#dock [data-key="'+key+'"]',slot);
    assert.equal(await loc(slot).getAttribute("data-key"),key);
    await shot(kind+"-deployed");
  }
  await p.reload();
  await p.waitForSelector('#formation [data-kind=boss]');
  assert.deepEqual(await p.evaluate(()=>[game.state.mobs.find(m=>m.uid===activeLayout().mobs[0])?.visitorId,game.state.bosses.find(b=>b.uid===activeLayout().boss)?.visitorId]),[1,2]);
  assert.deepEqual(errors,[]);
  await p.close();if(p.video())console.log(await p.video().path());console.log(phone?"touch OK":"mouse OK");
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{await Promise.all([false,true].map(phone=>run(browser,phone)))}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
