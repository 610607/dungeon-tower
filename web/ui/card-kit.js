// 卡片组件公共入口。页面只传目标姿态、抓点、材质和纹理。
const CardKit=(()=>{
  // 只向后端提交本帧数据。命中、位姿与结算一直由原节点和状态机负责。
  const gpu=typeof cardGPU==="undefined"?null:cardGPU;
  const folios=new WeakMap();
  const render=Object.freeze({
    init:()=>gpu?.init(),
    skin:(...args)=>gpu?.skin?.(...args),
    runePixels:(...args)=>gpu?.rune?.(...args),
    batch:fn=>gpu?.batch?gpu.batch(fn):fn(),
    drain:()=>gpu?.drain?.(),
    get enabled(){return ["pixi","godot"].includes(gpu?.stats.mode)},
    foil:(node,phase)=>gpu?.foil(node,phase),
    after:fn=>frame(fn,effects),
    face(canvas,tex){
      canvas.width=tex.width;canvas.height=tex.height;
      const g=canvas.getContext("2d");
      if(!gpu?.surface(g,tex))g.drawImage(tex,0,0);
    },
    // 由城务状态机给出展开量与翻面交接点，按钮仍由各页面负责。
    folio(canvas,mini,big,f,blend=f,showMini=blend<1){
      // 只复用同一页的静止端点。重新画过文字、进度或翻面都要失效。
      const page=f===0?mini:f===1?big:null;
      if(gpu&&page&&page.cardRevision){
        const last=folios.get(canvas);
        if(last?.page===page&&last.revision===page.cardRevision)return;
        folios.set(canvas,{page,revision:page.cardRevision});
      }else folios.delete(canvas);
      canvas.width=f?320:144;canvas.height=f?426:195;
      const g=canvas.getContext("2d");
      g.imageSmoothingEnabled=false;
      if(showMini)g.drawImage(mini,0,0,canvas.width,canvas.height);
      if(blend){g.globalAlpha=blend;g.drawImage(big,0,0)}
      render.painted(canvas,"composite");
    },
    painted(canvas,mode){
      if(!gpu)return;
      canvas.cardRevision=(canvas.cardRevision||0)+1;
      if(mode==="open"||mode==="reference"||mode==="composite")gpu.surface(canvas.getContext("2d"),canvas);
    },
    pixels(g,rects){
      if(gpu?.pixels(g,rects))return;
      for(const [x,y,w,h,color] of rects){g.fillStyle=color;g.fillRect(x,y,w,h)}
    }
  });
  // 纸张、摊牌与详情共用一个时钟。同一回调每帧最多执行一次。
  // Godot 在宿主页发帧，输入和状态机时间戳属于牌桌。每拍按当前文档的时间原点换算。
  const stage=typeof CardPhysics!=="undefined"?CardPhysics.stage:null;
  function tableTime(now){
    return now+(window.parent.performance.timeOrigin-performance.timeOrigin);
  }
  const queue=new Set(),effects=new Set();
  let pending=false;
  function frame(fn,phase=queue){
    phase.add(fn);
    if(!pending){
      pending=true;
      const schedule=stage
        ?fn=>stage.request(now=>fn(tableTime(now)))
        :requestAnimationFrame;
      schedule(now=>{
        pending=false;
        const jobs=[...queue];queue.clear();
        for(const run of jobs){
          try{run(now)}catch(error){reportError(error)}
        }
        // 效果不驱动弹簧。读完本帧所有实体的终态后再合成。
        const paint=[...effects];effects.clear();
        for(const run of paint){
          try{run(now)}catch(error){reportError(error)}
        }
        gpu?.flush();
      });
    }
    return true;
  }
  const body=status=>new CardPhysics.Body(status||{});
  function advance(b,pos,vel,target,now,dt,{reduced=false,lift=0,u=.5,v=.5,curl=lift,held=false,widthRate=1,shape}={}){
    if(reduced){Object.assign(pos,target);return}
    if(b.stride&&Object.keys(pos).length===4&&["x","y","w","a"].every(k=>k in pos&&k in target))
      return b.stride(pos,vel,target,dt,widthRate,now,lift,u,v,curl,held,shape);
    const {x,y}=pos;
    b.resize(pos,vel,target,dt,widthRate);
    b.step(now,lift,u,v,pos.x-x,pos.y-y,curl,+held);
  }
function paperProfile(b,w){
  const scale=Math.min(1,w/152);
  const nodes=b.profile(w/scale);
  return nodes.map((p,i)=>({
    x:p.x*scale,
    y:p.y*scale-b.curl*19*scale*(i/(nodes.length-1)-b.u)**2
  }));
}

// 共享同一张纸的切片、斜率和接缝。右边多画 0.4 像素以避免弯曲时漏底。
function paperStrips(b,w){
  const points=paperProfile(b,w);
  return points.slice(1).map((end,i)=>{
    const start=points[i],span=end.x-start.x;
    return {x:start.x,y:start.y,w:span+.4,slope:(end.y-start.y)/span};
  });
}

function drawPaper(g,tex,b,pad,w,h,px,py,hide,density=2){
  const el=g.canvas;
  if(el.width!==px||el.height!==py){el.width=px;el.height=py}
  if(!hide&&gpu?.surface(g,tex,b,pad,w,h,density))return;
  g.setTransform(density,0,0,density,0,0);g.clearRect(0,0,px,py);g.imageSmoothingEnabled=false;
  if(!hide&&!b.deformed&&b.curl<.002){
    g.drawImage(tex,pad,pad,w,h);
  }else if(!hide){
    const strips=paperStrips(b,w),n=strips.length;
    g.translate(pad,pad);
    for(let i=0;i<n;i++){
      const strip=strips[i];
      g.save();g.transform(1,strip.slope,0,1,strip.x,strip.y);
      g.drawImage(tex,i*tex.width/n,0,tex.width/n,tex.height,0,0,strip.w,h);
      g.restore();
    }
  }
}

  function snap(at,rim,allowed){
    if(stage){
      const [x,y,w]=stage.solve(0,"socket",[at.x,at.y,at.w,+!!rim,+!!allowed]);
      return {x,y,w,h:w,a:0};
    }
    const size=rim?(allowed?26:38):at.w*1.12;
    return {x:at.x,y:at.y+(rim?size*.65+4:0),w:size,h:size,a:0};
  }
  const turns=new WeakMap();
  function turn(view,dt,reduced){
    if(reduced)view.turn=+view.back;
    else if(stage){
      let id=view.body?.actorId??turns.get(view);
      if(!id){id=stage.body(view);turns.set(view,id)}
      [view.turn,view.spin]=stage.solve(id,"turn",[view.turn,view.spin,+view.back,dt]);
    }else for(let n=0;n<6;n++){
      view.spin+=((+view.back-view.turn)*180-21*view.spin)*dt/6;
      view.turn+=view.spin*dt/6;
    }
    return Math.cos(Math.PI*view.turn);
  }
  function mix(cache,from,to,t){
    if(t<=0)return from;
    if(t>=1)return to;
    const plane=cache.mix??=document.createElement("canvas");
    plane.cardRevision=(plane.cardRevision||0)+1;
    plane.width=from.width;plane.height=from.height;
    const ctx=plane.getContext("2d");
    ctx.imageSmoothingEnabled=false;ctx.globalAlpha=1-t;
    ctx.drawImage(from,0,0,plane.width,plane.height);
    ctx.globalCompositeOperation="lighter";ctx.globalAlpha=t;
    ctx.drawImage(to,0,0,plane.width,plane.height);
    return plane;
  }
  // 只采样指针的真实位移。持续悬停保留命中和预览，停止施力后由纸张自己回平。
  function hoverMotion(){
    let x,y,last=-Infinity;
    return {
      sample(px,py,now=performance.now()){
        if(px===x&&py===y)return false;
        x=px;y=py;last=now;
        return true;
      },
      strength(now){return Math.max(0,Math.min(1,1-(now-last)/180))}
    };
  }
  let present;
  return Object.freeze({get present(){return present??=createCardPresentation(render,frame,turn,drawPaper,stage)},get segments(){return CardPhysics.segments},body,hoverMotion,advance,paperProfile,paperStrips,snap,mix});
})();
