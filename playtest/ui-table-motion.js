// 后期档，固定时钟。验证过渡中反向输入、取消和画布回收。
const fs=require("node:fs"),assert=require("node:assert/strict"),{chromium}=require("playwright");
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    const p=await b.newPage({viewport:{width:390,height:844}});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    await p.route("http://localhost/**",r=>r.fulfill({path:"dist/index.html",contentType:"text/html"}));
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
    const pile='#grid [data-key="mob:1924"]',key="mob:4366";
    const state=()=>f.evaluate(()=>({
      seats:[...formation.querySelectorAll("[data-kind=mob]")].map(n=>n.dataset.key),
      fly:document.querySelectorAll("canvas.flying").length,
      flights:[...tableFlights].map(([k,v])=>[k,v.machine.state]),
      aim:drag?.target?.type,browse:desk.browse.state,pileMotion:pileMotion.state,
      stack:[...document.querySelectorAll(".spreadRow>.tile")].map(n=>n.dataset.key)
    }));
    const seat=await pos(field(0)),next=await pos(field(1))
    const check=async()=>{
     const x=await state()
     assert.equal(x.seats[0],key)
     assert.equal(x.fly,0)
     assert.equal(x.flights.length,0)
     assert.equal(await f.locator('.taken,.arriving').count(),0)
    }
    const table=()=>f.evaluate(()=>[formation,grid,shelf].map(n=>{
      const r=n.getBoundingClientRect();
      return [r.y,r.height,n.scrollTop,getComputedStyle(n).visibility];
    }));
    const original=await table();
    await click(seat);await tick(40);
    assert.deepEqual(await table(),original);
    const title=await pos('#read .fullCard',.45,.09)
    await p.mouse.move(...title);await p.mouse.down();
    // 定稿版固定时钟，前三帧静止，第 4 步即 F6。命中时对方的纸张也必须开始移动。
    for(let step=1;step<=16;step++){
      await p.mouse.move(...title.map((v,i)=>v+(next[i]-v)*step/16));await tick(1);
      if(step===3||step===4){
        const ready=await f.evaluate(()=>drag?.target?.type==="deploy"&&drag.peer?.layers[0].pos.x<0);
        assert.equal(ready,step===4);
        if(ready){
          // 同帧命中也可能只走了不足一帧。用定稿版第一帧的让位角检查积分起点。
          const angle=await f.evaluate(()=>drag.peer.layers[0].pos.a);
          assert(Math.abs(angle+.00568007)<.00001);
        }
      }
    }
    await tick(6);
    assert.equal((await state()).aim,'deploy')
    await p.keyboard.press('Escape');await p.mouse.up();await tick(35)
    assert.equal((await state()).browse,'single');assert.equal((await state()).seats[0],key)
    await click('#detailNav button');await tick(4)
    assert.equal((await state()).flights[0][1],'returning')
    await p.mouse.move(...seat);await p.mouse.down();await p.mouse.move(...next,{steps:4});await tick(4)
    assert.equal((await state()).fly,1)
    await p.keyboard.press('Escape');await p.mouse.up();await tick(25)
    await check()
    await click(pile);await tick(4);await p.keyboard.press('Escape');await tick(3)
    assert.equal((await state()).pileMotion,'closing')
    await click(pile);await tick(30)
    assert.equal((await state()).stack.length,7)
    assert.equal((await state()).pileMotion,'open')
    await p.keyboard.press('Escape');await tick(25)
    await check()
    assert.deepEqual(errors,[]);
    console.log("table motion ok");
  }finally{await b.close()}
})();
