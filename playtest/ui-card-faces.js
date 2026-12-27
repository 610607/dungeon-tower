// 后期档实卡，逐像素验证状态弹出时的冷却、士气、血量和复活进度。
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
    const samples=await f.evaluate(()=>{
      const visitor=document.querySelector("[data-role=visitor]");
      const person=encounters.face("person:"+visitor.dataset.person).recipe.c;
      const result=[];
      for(const c of [person,displayCard("mob:4366").card,displayCard("boss:5").card,displayCard("item:3163").card]){
        const cv=document.createElement("canvas"),battle=c!==person;
        const height=battle?fieldHeight:195,paint=painter(cv);
        const read=y=>Array.from(cv.getContext("2d").getImageData(18,y,1,1).data).slice(0,3);
        for(const fall of battle&&c.kind!=="item"?[false,true]:[false]){
          const meter={p:fall?0:.6,ink:"#ffd376",fall,revive:fall?.58:null,st:[["ice",2]],pop:"ice"};
          paint({...c,sp:battle?null:.8,condition:c.kind==="item"?null:{ratio:.32}},"station",false,
            {height,battle,formation:battle,pages:[],meter});
          result.push([cv.width,cv.height,read(height-36),read(height-27),read(height-18)]);
        }
      }
      return result;
    });
    const hp=[118,215,142],sp=[145,180,255],cd=[255,211,118],revive=[171,160,204];
    assert.deepEqual(samples[0],[144,195,cd,sp,hp]);
    assert.equal(samples.length,6);
    for(const [i,[w,h,,life,action]] of samples.entries()){
      if(!i)continue;
      assert.deepEqual([w,h],[144,196]);
      if(i===2||i===4)assert.deepEqual(life,revive);
      else{
        if(i!==5)assert.deepEqual(life,hp);
        assert.deepEqual(action,cd);
      }
    }
    assert.deepEqual(errors,[]);
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
