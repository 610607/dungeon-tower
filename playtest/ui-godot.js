// 同一输入，直接比较原版纸张和 Web 运行中的 Godot 求解结果。
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
    await require('./open-table')(p);
    const f=await (await p.waitForSelector('#card-table')).contentFrame();
    await f.waitForSelector('#grid>*');
    await f.addScriptTag({content:'window.Reference=(()=>{const godotPaper=undefined;'+fs.readFileSync('web/ui/card-physics.js','utf8')+';return CardPhysics.Body})();'});
    const moves=await f.evaluate(()=>{
      const root=document.createElement("div"),trace=[];
      const view=createCardViewport({host:root,root,mount(){},protectedView:()=>false});
      const insert=root.insertBefore.bind(root);
      root.insertBefore=(node,at)=>{trace.push(node.textContent);return insert(node,at)};
      const apply=text=>{
        trace.length=0;
        view.reconcile([...text].map(id=>({id})),row=>{
          const node=document.createElement("span");node.textContent=row.id;root.append(node);return node;
        },()=>{});
        if(root.textContent!==text)throw Error("排列错误 "+text);
        return trace.slice();
      };
      apply("ABBCD");
      const first=root.children[1],second=root.children[2];
      const remove=apply("BBCD"),rotate=apply("DBBC"),same=apply("DBBC");
      const retained=root.children[1]===first&&root.children[2]===second;
      const insertOne=apply("DBEBC");
      apply("");
      return {remove,rotate,same,retained,insertOne};
    });
    assert.deepEqual(moves,{remove:[],rotate:["D"],same:[],retained:true,insertOne:["E"]});
    const result=await f.evaluate(()=>{
      let samples=0,worst=0,cost=0;
      const check=(a,b)=>{
        if(!Number.isFinite(a)||!Number.isFinite(b))throw Error('姿态不是数值');
        worst=Math.max(worst,Math.abs(a-b));
      };
      for(const fps of [30,60,120])for(const ice of [0,4]){
        const opts={st:{ice}},body=CardKit.body(opts),ref=new window.Reference(opts,body.time);
        const start=body.time;
        const pair=[ref,body].map(b=>({b,p:{x:0,y:0,w:44},v:{x:0,y:0,w:0}}));
        for(const {b} of pair){
          b.attack(start,120,0,-1,12);b.hit(start+510,1,0);b.life(true,start+480);
        }
        for(let i=1;i<=2*fps;i++){
          const t=i/fps,goal=t<.4?{x:108,y:-66,w:144}:{x:0,y:0,w:44};
          for(const {b,p,v} of pair){
            if(i===fps){b.life(false,start+1000);b.load({});b.inertia(20,60,.15,.5)}
            const now=performance.now();
            b.resize(p,v,goal,1/fps,.71);
            b.step(start+1000*t,+(t<.6),.25,.6,Math.sin(t*13),-3,.3,1);
            if(b===body)cost+=performance.now()-now;
          }
          samples++;
          for(const k of Object.keys(goal))check(pair[0].p[k],pair[1].p[k]);
          for(const k of ['tilt','lift','grip','curl','zoom'])check(body[k],ref[k]);
          for(const k of ['x','y','shock','drive','sink','wake'])check(body.motion[k],ref.motion[k]);
          const a=body.profile(68),b=ref.profile(68);
          for(let j=0;j<a.length;j++){check(a[j].x,b[j].x);check(a[j].y,b[j].y)}
        }
      }
      const both=[CardKit.body({}),new window.Reference({},0)];
      const startAt=both[0].time;
      both[1].time=startAt;
      const poses=both.map(b=>({b,p:{x:44,y:70,w:110,a:0},v:{x:0,y:0,w:0,a:0}}));
      for(const {b} of poses)b.hit(startAt+32,1,-1);
      for(let i=1;i<=36;i++){
        const goal={x:83,y:i<18?200:16,w:44,a:.07};
        for(const {b,p,v} of poses)CardKit.advance(b,p,v,goal,startAt+16*i,.016,{widthRate:.72,u:.25,v:.75,lift:1});
        for(const key in goal)check(poses[0].p[key],poses[1].p[key]);
        check(both[0].tilt,both[1].tilt);
        check(both[0].motion.shock,both[1].motion.shock);
      }
      if(!parent.TowerStage.counts.stride)throw Error("未合并提牌求解");
      // 原版布局公式独立于 GDScript，检查窄屏、短横屏、空隙和滚动边界。
      const stage=parent.TowerStage;
      for(const [w,h] of [[320,568],[390,844],[844,390],[1024,768],[1440,900]]){
        const [x,y,width,height]=stage.solve(0,"focus",[w,h]);
        const target=Math.min(304,w*.72,(h-110)*320/426);
        check(x,w/2);check(y,h/2);check(width,target);check(height,target*426/320);
        for(const info of [0,66]){
          const ratio=1.7,bottom=h-60;
          const side=w>=560&&h<=510,room=Math.max(110,bottom-6),min=side?3:42;
          const stats=!info||side?0:Math.max(w<530?56:42,info);
          const cw=Math.max(36,Math.min(side?w/2-142:w*.46,298,(room-min-stats-38)/ratio));
          const expected=[+side,room,stats,cw,Math.max(min,(room-stats-38-cw*ratio)/2)];
          const actual=stage.solve(0,"pair",[w,h,bottom,+!info,info,ratio]);
          expected.forEach((v,i)=>check(actual[i],v));
        }
        for(const centers of [[83],[-30,40,110,w+5],[10,125,240]]){
          const poses=stage.solve(0,"hand",[w,106,...centers]);
          const left=Math.max(0,centers[0]),right=Math.min(w,centers.at(-1));
          const mid=(left+right)/2,half=Math.max(1,(right-left)/2),drop=Math.min(106*.14,half*.063);
          centers.forEach((pos,i)=>{
            const x=Math.max(-1,Math.min(1,(pos-mid)/half));
            check(poses[2*i],drop*(x*x-.38));check(poses[2*i+1],Math.atan(2*drop*x/half));
          });
        }
      }
      for(const rim of [true,false])for(const valid of [true,false]){
        const target=CardKit.snap({x:42,y:15,w:64},rim,valid);
        const size=rim?(valid?26:38):64*1.12;
        check(target.x,42);check(target.y,15+(rim?size*.65+4:0));
        check(target.w,size);check(target.h,size);
      }
      // 真正读取 GPU 输出，检测透明像素、纹理版本与闪光蒙版。
      const canvas=document.createElement("canvas"),tex=document.createElement("canvas");
      canvas.width=canvas.height=48;tex.width=tex.height=32;
      const g=canvas.getContext("2d"),src=tex.getContext("2d");
      const pixel=(x,y)=>[...g.getImageData(x,y,1,1).data];
      const paint=(color,phase=-1)=>{
        src.fillStyle=color;src.fillRect(0,0,32,32);
        CardKit.present.painted(tex,"texture");
        if(!cardGPU.surface(g,tex,null,8,32,32,1,phase))throw Error(cardGPU.stats.reason);
        return pixel(16,16);
      };
      const red=paint("#ff0000"),clear=pixel(0,0),blue=paint("#0000ff");
      const light=paint("#0000ff",.305);
      g.clearRect(0,0,48,48);
      CardKit.present.pixels(g,[[3,4,5,6,"#00ff00"]]);
      const green=pixel(4,5);
      const moving=CardKit.body({});
      moving.step(moving.time+16,1,.15,.2,21,5,1,1);
      cardGPU.surface(g,tex,moving,8,32,32);
      const neighbor=document.createElement("canvas"),other=document.createElement("canvas");
      neighbor.width=neighbor.height=48;other.width=other.height=32;
      const h=neighbor.getContext("2d"),ink=other.getContext("2d");
      ink.fillStyle="#ff0000";ink.fillRect(0,0,32,32);
      const second=CardKit.body({});
      second.step(second.time+16,1,.8,.2,-21,5,1,1);
      const calls=parent.TowerStage.counts;
      const start=calls.flush||0;
      CardKit.present.batch(()=>{
        cardGPU.surface(g,tex,moving,8,32,32);
        cardGPU.surface(h,other,second,8,32,32);
      });
      if(calls.flush-start!==1||pixel(16,16)[2]!==255||h.getImageData(16,16,1,1).data[0]!==255)
        throw Error("同帧相邻牌出现串色或重复绘制");
      // 两倍密度下的折页宽于初始绘制面。分块后右侧不能裁掉，也不能污染下一张小牌。
      const large=document.createElement("canvas");
      large.width=656;large.height=328;
      const big=large.getContext("2d");
      if(!cardGPU.surface(big,other,second,12,304,140,2)||big.getImageData(590,160,1,1).data[0]!==255)
        throw Error("高密度折页被裁切或跳过原生绘制");
      const seam=big.getImageData(380,160,8,1).data;
      if(!calls.tiled||seam.some((v,i)=>v!==(i%4===0||i%4===3?255:0)))throw Error("分块接缝或颜色异常");
      if(!cardGPU.surface(g,tex,moving,8,32,32)||pixel(16,16)[2]!==255)
        throw Error("分块后小牌未归位");
      const view={turn:0,spin:0,back:true};
      for(let i=0;i<45;i++)CardKit.present.turn(view,.016,false);
      return {samples,worst,msPerCard:cost/samples,...parent.TowerStage.counts,
        red,clear,blue,light,green,flipped:view.turn,stats:cardGPU.stats};
    });
    const timing=await f.evaluate(async()=>{
      const view=document.createElement("div");
      document.body.append(view);
      const {timeline,cue}=CardKit.present;
      const native=parent.TowerStage.counts.nativeTween||0;
      const fallback=parent.TowerStage.counts.hostTween||0;
      // 比较 Web 合成后的实际样式。正文的阴影不能因隐式终点而提前消失。
      const ref=document.body.appendChild(document.createElement("div"));
      const keys=[{opacity:0,transform:"translateY(-7px) scaleX(.015)",filter:"brightness(1.9)"},
        {opacity:1,transform:"translateY(-9px) scale(1.065)",filter:"brightness(1.18)",offset:.58},
        {opacity:1,transform:"none"}];
      const opts={duration:250,delay:80,fill:"both",easing:"cubic-bezier(.22,.72,.26,1)"};
      view.style.filter=ref.style.filter="drop-shadow(0 0 4px gold)";
      const oracle=ref.animate(keys,opts),sample=view.animate(keys,opts);
      oracle.pause();
      timeline.step(0);
      timeline.track(sample);
      for(const t of [0,79,80,96,128,192,288,329,330]){
        timeline.step(t);oracle.currentTime=t;
        for(const property of ["opacity","transform","filter"]){
          const a=getComputedStyle(ref)[property],b=getComputedStyle(view)[property];
          if(a!==b)throw Error([t,property,a,b].join(" / "));
        }
      }
      ref.remove();sample.cancel();
      timeline.step(1000);
      const first=cue(view,"land");
      timeline.step(1000);
      timeline.step(1050);
      const elapsed=first.currentTime;
      const second=cue(view,"reject");
      const stopped=first.playState;
      timeline.step(1050);
      timeline.step(1330);
      await second.finished;
      const third=cue(view,"change");
      view.remove();
      timeline.step(1400);
      timeline.resume();
      const tally=parent.TowerStage.counts;
      return [elapsed,stopped,second.playState,third.playState,tally.nativeTween-native,(tally.hostTween||0)-fallback];
    });
    assert.deepEqual(timing,[50,"idle","finished","idle",4,0]);
    console.log(result);
    assert(result.frames>0&&result.step>=result.samples&&result.resize>=result.samples);
    assert(result.worst<1e-6);
    assert.equal(result.stats.mode,"godot");
    assert(result.turn>=45&&Math.abs(result.flipped-1)<.01);
    assert(result.stats.bends>0&&result.stats.particles>0);
    assert.deepEqual(result.red,[255,0,0,255]);
    assert.deepEqual(result.blue,[0,0,255,255]);
    assert.deepEqual(result.green,[0,255,0,255]);
    assert.equal(result.clear[3],0);
    assert(result.light[0]>0&&result.light[3]>0);
    await f.evaluate(()=>{if(!host.paused)skirmish.activate("watch")});
    await f.waitForFunction(()=>desk.gauges.state==="frozen");
    assert(await p.evaluate(raw=>__import(raw,0),fs.readFileSync("web/preview/late.save","utf8")));
    await f.waitForFunction(()=>{
      const nodes=[...formation.querySelectorAll("[data-kind][data-key]")];
      return nodes.length===9&&nodes.every(n=>campaign.meters.has(n.dataset.key));
    },null,{timeout:6000});
    const clock=await p.evaluate(()=>__T.state.time);
    await p.waitForTimeout(250);
    assert.equal(await p.evaluate(()=>__T.state.time),clock);
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
