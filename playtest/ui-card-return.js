// 按来源路径检查往返，布局中的可见副本不能改变归属。
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
async function test(browser,phone){
  const p=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1280,height:800},hasTouch:phone,isMobile:phone});
  const errors=[];
  p.on("pageerror",e=>{console.error(e);errors.push(e.message)});
  const c=await p.context().newCDPSession(p);
  const wait=t=>p.waitForTimeout(t),tap=s=>p.locator(s).first()[phone?"tap":"click"]();
  const at=i=>'#dock [data-entry="'+i+'"]';
  const entries=()=>p.evaluate(()=>hand.entries);
  const touch=(type,x,y)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:x==null?[]:[{x,y}]});
  const point=async s=>{
    const r=await p.locator(s).first().boundingBox();
    return [r.x+r.width*.49,r.y+r.height*.4];
  };
  const move=async(s,t,cancel=false)=>{
    const [x,y]=await point(s),[u,v]=typeof t==="string"?await point(t):t;
    if(phone)await touch("touchStart",x,y);
    else{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y-12)}
    await wait(300);
    for(let i=1;i<=10;i++){
      const a=x+(u-x)*i/10,b=y+(v-y)*i/10;
      if(phone)await touch("touchMove",a,b);else await p.mouse.move(a,b);
    }
    await wait(100);
    const target=await p.evaluate(()=>drag?.target?.type);
    if(phone)await touch(cancel?"touchCancel":"touchEnd");
    else{if(cancel)await p.keyboard.press("Escape");await p.mouse.up()}
    await wait(540);
    assert.equal(await p.locator(".taken,.flying,.arriving").count(),0);
    return target;
  };
  await p.goto(process.env.WAREHOUSE_URL||"http://127.0.0.1:8713/warehouse.html?sample=1");
  await p.waitForSelector(at(3));await wait(700);
  const original=await entries(),total=await p.evaluate(()=>trail[0].node.keys.length);
  const bag=await p.locator("#shelf").boundingBox(),free=[bag.x+3,bag.y+18];
  await move(at(1),free,true);assert.deepEqual(await entries(),original);
  const other='#grid .tile:has-text("攻击")';
  assert.equal(await move(at(1),other),"remove");
  assert.deepEqual(await entries(),original.filter((_,i)=>i!==1));
  await p.keyboard.press("Control+z");await wait(550);assert.deepEqual(await entries(),original);
  await tap(at(2));await wait(600);
  assert.equal(await move(".spreadRow:not(.folding) .tile",free),"remove");
  assert.deepEqual((await entries())[2].entries,original[2].entries.slice(1));
  assert.equal(await move(at(2),free),"remove");
  await tap('#types [data-type="item"]');await wait(500);
  assert.equal(await move(at(0),free),"remove");
  assert.deepEqual(await entries(),[original[1],original[3]]);
  await p.reload();await p.waitForSelector(at(1));
  assert.deepEqual(await entries(),[original[1],original[3]]);
  await tap("#trail button");await wait(520);
  assert.equal(await p.evaluate(()=>trail[0].node.keys.length),total);
  assert.deepEqual(errors,[]);console.log(phone?"touch":"desktop","return OK");await p.close();
}
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{for(const phone of [true,false])await test(b,phone)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
