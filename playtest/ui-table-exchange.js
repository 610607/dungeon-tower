// 后期档，核对双牌在预览、取消、提交和回收期间的轨迹与归属。
const fs=require("node:fs"),assert=require("node:assert/strict"),{chromium}=require("playwright");
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    const p=await b.newPage({viewport:{width:390,height:844}});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    await p.route("http://localhost/**",r=>r.fulfill({path:process.env.TABLE_HTML||"dist/index.html",contentType:"text/html"}));
    const time=new Date("2026-12-24T04:00:00Z");
    await p.clock.install({time});await p.clock.pauseAt(new Date(+time+1000));
    const tick=n=>p.clock.runFor(n*16);
    await p.goto("http://localhost/");await tick(6);
    const f=await (await p.$("#card-table")).contentFrame();
    assert(await p.evaluate(raw=>__import(raw,0),fs.readFileSync("web/preview/late.save","utf8")));
    await tick(42);
    const pos=async(s,x=.5,y=.45)=>{
      const r=await f.locator(s).first().boundingBox();
      return [r.x+x*r.width,r.y+y*r.height];
    };
    const click=async s=>p.mouse.click(...(typeof s==="string"?await pos(s):s));
    const field=i=>'#formation [data-kind=mob][data-pos="'+i+'"]';
    const seats=()=>f.evaluate(()=>[...formation.querySelectorAll("[data-kind=mob]")].map(n=>n.dataset.key));
    const before=await seats(),a=await pos(field(0)),z=await pos(field(3));
    const carry=async(from,to)=>{
      await p.mouse.move(...from);await p.mouse.down();
      await p.mouse.move(...to,{steps:8});await tick(20);
    };
    const clean=async()=>{
      await tick(36);
      assert.equal(await f.locator("canvas.flying,.arriving,.taken").count(),0);
      assert.equal(await f.evaluate(()=>tableFlights.size),0);
    };
    const offset=i=>f.locator(field(i)).evaluate(n=>{
      const {pos}=n.motion.layers[0];
      return [pos?.x||0,pos?.y||0,pos?.a||0];
    });
    await carry(a,z);
    assert.deepEqual(await seats(),before);
    const [dx,dy,angle]=await offset(3);
    assert(Math.abs(dx-.23*(a[0]-z[0]))<1);
    assert(Math.abs(dy-.12*(a[0]-z[0]))<1);
    assert(Math.abs(angle+.055)<.005);
    await p.mouse.move(...await pos(field(1)));await tick(22);
    assert(Math.abs((await offset(3))[0])<1);
    assert((await offset(1))[0]<-5);
    await p.keyboard.press("Escape");await p.mouse.up();await clean();
    assert.deepEqual(await seats(),before);
    assert(Math.abs((await offset(1))[0])<1);
    await carry(a,z);await p.mouse.up();await tick(1);
    const flights=await f.evaluate(()=>[...tableFlights].map(([k,f])=>[k,f.stack.layers[0].pos]));
    assert.equal(flights.length,2);
    const back=flights.find(([k])=>k===before[3])[1];
    assert(back.x<z[0]+dx+1&&back.x>a[0]&&back.y<z[1]);
    await clean();
    assert.deepEqual(await seats(),[before[3],before[1],before[2],before[0]]);
    await f.evaluate(()=>add("mob:2728"));await tick(30);
    await p.mouse.move(192,823);await tick(34);
    const start=await pos("#dock>.tile",.45,.31);
    await carry(start,a);await p.mouse.up();await clean();
    assert.equal((await seats())[0],"mob:2728");
    assert.deepEqual(await f.evaluate(()=>hand.entries),[before[3]]);
    await f.evaluate(()=>add({name:"test",entries:["mob:1924","mob:3343"]}));
    await tick(32);await p.mouse.move(192,823);await tick(32);
    await click("#dock>.pile");await tick(28);
    await carry(await pos('.spreadRow [data-key="mob:1924"]'),z);
    await p.mouse.up();await clean();
    assert.equal((await seats())[3],"mob:1924");
    assert.deepEqual(await f.evaluate(()=>hand.entries.find(v=>v.entries)?.entries),[before[0],"mob:3343"]);
    await f.evaluate(()=>{mode="grid";kind="mob";refreshStore()});await tick(28);
    const first=()=>f.evaluate(()=>grid.querySelector(".tile").dataset.key);
    const key=await first(),home=await pos("#grid .tile");
    await carry(home,a);await p.mouse.up();await clean();
    assert.equal((await seats())[0],key);assert.equal(await first(),"mob:2728");
    await carry(a,home);await p.mouse.up();await clean();
    assert.equal((await seats())[0],"mob:2728");assert.equal(await first(),key);
    assert.deepEqual(errors,[]);
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
