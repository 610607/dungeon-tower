// 后期档实卡，逐像素验证状态弹出时的冷却、士气、血量和复活进度。
const fs=require("node:fs"),assert=require("node:assert/strict"),{chromium}=require("playwright");
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    const p=await b.newPage({viewport:{width:390,height:844}});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    const time=new Date("2026-12-24T04:00:00Z");
    await p.clock.install({time});await p.clock.pauseAt(new Date(+time+1000));
    const tick=n=>p.clock.runFor(n*16);
    await require("./open-table")(p,tick);await tick(6);
    const f=await (await p.$("#card-table")).contentFrame();
    assert(await p.evaluate(raw=>__import(raw,0),fs.readFileSync("web/preview/late.save","utf8")));
    await tick(42);
    assert.deepEqual(errors,[]);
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
    if(await f.evaluate(()=>!!parent.TowerStage?.active)){
      // 在同一浏览器比较原始底边与原生指令。覆盖封锁、空槽、镶嵌、脉冲和半透明交接。
      const source=fs.readFileSync("web/ui/card-kit/marks.js","utf8");
      const face=fs.readFileSync("web/ui/card-kit/face.js","utf8");
      const helpers=face.split("\n").find(l=>l.startsWith("const mixColor="));
      await f.addScriptTag({content:`window.testRim=stage=>{
        const CardPhysics={stage},clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
        const cardGeometry=(op,input)=>stage.solve(0,op,input);
        ${helpers}
        ${source}
        return ticks
      }`});
      const stamp=await f.evaluate(()=>{
        const rimReference=testRim(null),ticks=testRim(parent.TowerStage);
        const flat=document.createElement("canvas");
        flat.width=160;flat.height=96;
        const g=flat.getContext("2d",{willReadFrequently:true});
        const page=[{open:false},{open:true},{open:true,rune:{glow:"#68e0dd"}}];
        const draw=(paint,selection,step)=>{
          g.clearRect(0,0,160,96);
          g.save();g.translate(80,62);g.scale(2,2);g.globalAlpha=.65;
          paint(g,page,"#ffc247",selection,step===-1,step<0?null:{slot:1,step,color:"#ee5875"});
          g.restore();
          return g.getImageData(0,0,160,96).data;
        };
        let count=0;
        for(let selected=-1;selected<3;selected++)for(const step of [-2,-1,0,1,3,5,7,8,11,14]){
          const ref=draw(rimReference,selected,step),actual=draw(ticks,selected,step);
          if(ref.some((v,i)=>v!==actual[i]))throw Error("符文底边像素差异 "+selected+"/"+step);
          count++;
        }
        return count;
      });
      assert.equal(stamp,40);
      const skull=face.match(/const SKULL="([.#|]+)"/)[1].split("|");
      const actions=await f.evaluate(rows=>{
        const ctx=()=>{
          const c=document.createElement("canvas");
          c.width=144;c.height=32;
          return c.getContext("2d",{willReadFrequently:true});
        };
        const g=ctx(),ref=ctx();
        function same(label){
          const left=ref.getImageData(0,0,144,32).data,right=g.getImageData(0,0,144,32).data;
          const index=left.findIndex((v,i)=>v!==right[i]);
          if(index!==-1)throw Error(label+" 第 "+index+" 通道不一致");
          for(const c of [ref,g])c.clearRect(0,0,144,32);
        }
        function bar(x,y,w,h,color){
          ref.fillStyle=color;
          ref.fillRect(x+2,y,w-4,h);ref.fillRect(x,y+2,w,h-4);
        }
        let count=0;
        for(const ink of ["#ffd376","#a8dbfa"])for(let i=1;i<=40;i++){
          bar(10,14,124,7,"#0e0b1b");bar(12,15,Math.max(4,i*3),5,ink);
          if(!CardKit.present.skin("charge",g,14,i/40,ink))throw Error("行动条未走原生图集");
          same(ink+"/"+i);count++;
        }
        if(CardKit.present.skin("charge",g,14,0,"#ffd376")||
           CardKit.present.skin("charge",g,14,.511,"#ffd376"))throw Error("非离散进度被强制量化");
        ref.fillStyle="#cfc6e6";
        rows.forEach((row,j)=>[...row].forEach((ch,i)=>{if(ch==="#")ref.fillRect(12+i*2,8+j*2,2,2)}));
        if(!CardKit.present.skin("fallen",g,4))throw Error("倒下标记未走原生图集");
        same("倒下");return count+1;
      },skull);
      assert.equal(actions,81);
    }
    assert.deepEqual(errors,[]);
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
