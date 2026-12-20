// 在未加载、加载、卸载和重新挂载的收藏栏之间复用真实输入，不修改局面。
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs");
async function run(browser,phone){
  const mode=phone?"phone":"desktop",dir=process.env.RECORD_DIR&&process.env.RECORD_DIR+"/"+mode;
  const viewport=phone?{width:390,height:844}:{width:1280,height:800};
  const p=await browser.newPage({viewport,hasTouch:phone,isMobile:phone});
  p.setDefaultTimeout(7000);
  const errors=[];
  p.on("pageerror",e=>{console.error(e);errors.push(e.message)});
  const c=await p.context().newCDPSession(p);
  const wait=t=>p.waitForTimeout(t);
  const at=i=>'#dock [data-entry="'+i+'"]',fav=i=>'.favorites [data-favorite="'+i+'"]';
  const tap=async s=>{await p.locator(s).first()[phone?"tap":"click"]();await wait(580)};
  const touch=(type,x,y)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:x==null?[]:[{x,y}]});
  const point=async(s,ratio=.42)=>{
    const r=await p.locator(s).first().boundingBox();
    return [r.x+r.width*.5,r.y+(ratio===1?r.height-4:r.height*ratio)];
  };
  const move=async(s,t,expected,ratio,cancel=false)=>{
    const [x,y]=await point(s),[u,v]=Array.isArray(t)?t:await point(t,ratio);
    if(phone)await touch("touchStart",x,y);
    else{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y-12)}
    await wait(270);
    for(let i=1;i<=18;i++){
      const a=x+(u-x)*i/18,b=y+(v-y)*i/18;
      if(phone)await touch("touchMove",a,b);else await p.mouse.move(a,b);
      await wait(dir?27:10);
    }
    await wait(240);
    const result=await p.evaluate(()=>[drag?.target?.type,desk.input.state,desk.target.state]);
    console.log(mode,s,t,result);
    if(result[0]!==expected)console.log(await p.evaluate(()=>[drag?.x,drag?.pointerY,drag?.entry,document.elementFromPoint(drag.x,drag.pointerY)?.outerHTML.slice(0,180),dock.children[3].getBoundingClientRect().toJSON(),displayCard(hand.entries[3]).pages.length]));
    assert.deepEqual(result,[expected,"held","ready"]);
    if(phone)await touch(cancel?"touchCancel":"touchEnd");
    else{if(cancel)await p.keyboard.press("Escape");await p.mouse.up()}
    await wait(770);
    assert.deepEqual(await p.evaluate(()=>[desk.input.state,desk.target.state,desk.trade.state]),["idle","none","idle"]);
    assert.equal(await p.locator(".taken,.flying,.arriving").count(),0);
  };
  const url=process.env.WAREHOUSE_URL||"http://127.0.0.1:8713/warehouse.html?sample=1";
  const owner=()=>p.evaluate(()=>catalog[hand.entries[0]].owner);
  const open=async suffix=>{await p.goto(url+suffix);await p.waitForSelector(at(3));await wait(600)};
  await open("&noTray");
  assert.equal(await p.locator(".traySwitch").count(),0);
  await move(at(0),at(1),"socket",1,true);
  assert.equal(await owner(),null);
  await open("");
  const original=await p.evaluate(()=>hand.entries);
  const frames=[];
  if(dir){
    fs.mkdirSync(dir,{recursive:true});
    c.on("Page.screencastFrame",({data,metadata,sessionId})=>{
      c.send("Page.screencastFrameAck",{sessionId}).catch(()=>{});
      frames.push(metadata.timestamp);
      fs.writeFileSync(dir+"/"+frames.length+".jpg",Buffer.from(data,"base64"));
    });
    await p.evaluate(()=>{
      const dot=document.createElement("div");document.body.append(dot);
      dot.style.cssText="position:fixed;z-index:1000;pointer-events:none;transform:translate(-50%,-50%);border:2px solid #fff9d7aa;background:#fce7a61c;box-shadow:0 0 3px #0b081a;border-radius:50%;display:none";
      for(const n of ["pointerdown","pointermove","pointerup"])window.addEventListener(n,e=>{
        const size=e.pointerType==="touch"?34:12;
        Object.assign(dot.style,{display:n==="pointerup"?"none":"block",width:size+"px",height:size+"px",left:e.clientX+"px",top:e.clientY+"px"});
      },{capture:true});
    });
    await c.send("Page.startScreencast",{format:"jpeg",quality:93});await wait(450);
  }
  await tap(".traySwitch");
  await move(at(1),".favorites","favorite");
  await move(at(2),".favorites","favorite");
  assert.equal(await p.locator(".favorites>.tile").count(),2);
  assert.deepEqual(await p.evaluate(()=>hand.entries),original);
  await move(at(0),fav(0),"socket",1);
  assert.deepEqual(await owner(),[+original[1].split(":")[1],3]);
  await tap(fav(0));await tap(at(3));await tap("#read canvas");
  assert.deepEqual(await p.evaluate(()=>[desk.browse.state,foldGroup.expanded]),["pair",true]);
  if(!dir){
    await p.setViewportSize({width:viewport.width-35,height:viewport.height-58});await wait(430);
    assert.deepEqual(await p.evaluate(()=>[desk.layout.state,desk.browse.state,foldGroup.expanded]),["stable","pair",true]);
    await p.setViewportSize(viewport);await wait(450);
  }
  await tap("#trail button:first-child");
  await tap(".traySwitch");
  assert.equal(await p.locator(".favorites").count(),0);
  await move(at(0),at(3),"socket",1);
  assert.equal((await owner())[0],+original[3].split(":")[1]);
  await tap(".traySwitch");
  await move(fav(1),"#trail button:first-child","unfavorite");
  assert.equal(await p.locator(".favorites>.tile").count(),1);
  await tap(".traySwitch");
  await move(at(1),"#trail button:first-child","remove");
  assert.deepEqual(await p.evaluate(()=>hand.entries),original.filter((_,i)=>i!==1));
  if(dir){
    await c.send("Page.stopScreencast");
    fs.writeFileSync(dir+"/frames",frames.map((t,i)=>"file '"+(i+1)+".jpg'\nduration "+((frames[i+1]||t+.55)-t)).join("\n"));
  }
  assert.deepEqual(errors,[]);console.log(mode,"OK");await p.close();
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const phone of (process.argv[2]?[process.argv[2]==="phone"]:[true,false]))await run(b,phone)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
