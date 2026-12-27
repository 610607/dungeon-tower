// 名册、专精、衣橱和演武必须用同一套真实输入检查焦点、占位和返回。
const assert=require("node:assert/strict"),fs=require("node:fs");
module.exports=async function reader(browser,phone){
  const width=phone?390:1280;
  const p=await browser.newPage({viewport:{width,height:844},isMobile:phone,hasTouch:phone,
    reducedMotion:phone?"no-preference":"reduce"});
  const errors=[];
  p.setDefaultTimeout(15000);
  p.on("pageerror",e=>{errors.push(e.message);console.error(e.stack.slice(0,310))});
  await p.route("http://localhost/**",r=>r.fulfill({path:process.env.TABLE_HTML||"dist/index.html",contentType:"text/html"}));
  await p.goto("http://localhost/");
  const f=await(await p.waitForSelector("#card-table")).contentFrame();
  await f.waitForSelector("#grid>*");
  assert(await p.evaluate(raw=>__import(raw,0),fs.readFileSync("web/preview/late.save","utf8")));
  await f.evaluate(()=>host.pause(true));
  const loc=s=>f.locator("#court "+s).first();
  const hit=l=>l[phone?"tap":"click"]();
  const tap=s=>hit(loc(s));
  const open=k=>hit(f.locator('#plans [data-tool="city:'+k+'"]'));
  const wait=(id=null,phase=id?"详情":"浏览")=>f.waitForFunction(([id,phase])=>court.state?.[0]===phase&&court.state[1]===id,[id,phase]);
  const focus=async id=>{
    await tap('[data-id="'+id+'"] .face');await wait(id);
    assert.equal(await f.locator('#court [data-id="'+id+'"]').count(),1);
    assert(await loc(".flying .copy").isVisible());
    assert(await loc("section").evaluate(n=>n.inert));
  };
  const outside=async x=>{
    if(phone)await p.touchscreen.tap(x,420);else await p.mouse.click(x,420);
    await wait();
    assert.equal(await f.locator("#court .flying").count(),0);
    assert(await f.evaluate(()=>city&&court.active));
  };
  const swipe=async(distance=120)=>{
    const x=width/2+60,y=365;
    if(phone){
      const c=await p.context().newCDPSession(p);
      const touch=(type,x)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:x?[{x,y}]:[]});
      await touch("touchStart",x);await touch("touchMove",x-distance/2);await touch("touchMove",x-distance);await touch("touchEnd");
      await c.detach();
    }else{
      await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x-distance,y,{steps:5});await p.mouse.up();
    }
  };
  return {p,f,width,errors,loc,hit,tap,open,wait,focus,outside,swipe};
};
