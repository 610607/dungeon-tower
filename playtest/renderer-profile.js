// 仅供 Playwright 注入。测同步调用耗时，不能据此推断异步 GPU 执行时长。
module.exports=function profile(){
  const timeline=[],clock=()=>performance.now();
  let kind="other",frame,begin;
  function reset(){
    frame={upload:0,draw:0,write:0,uploads:0,draws:0,writes:0,area:0,kinds:{}};
  }
  reset();
  function wrap(api,key,measure){
    const original=api[key];
    api[key]=function(...args){return measure.call(this,original,args)};
  }
  const stage=parent.TowerStage,owner=stage?parent:window;
  for(const gl of [owner.WebGLRenderingContext,owner.WebGL2RenderingContext]){
    for(const key of ["texImage2D","texSubImage2D"]){
      wrap(gl.prototype,key,function(fn,args){
        const t=clock();
        try{return fn.apply(this,args)}
        finally{frame.upload+=clock()-t;frame.uploads++}
      });
    }
  }
  if(stage){
    for(const name of ["solve","render"])wrap(stage,name,function(fn,args){
      const start=frame.upload,t=clock();
      try{return fn.apply(this,args)}
      finally{
        const ms=Math.max(0,clock()-t-(frame.upload-start));
        const calls=frame.calls??={};
        const entry=calls[args[1]]??={n:0,ms:0};
        entry.n++;entry.ms+=ms;
        if(name==="render"){frame.draw+=ms;if(args[1]!=="queue")frame.draws++}
      }
    });
    wrap(CanvasRenderingContext2D.prototype,"getImageData",function(fn,args){
      const t=clock();
      try{return fn.apply(this,args)}finally{frame.read=(frame.read||0)+clock()-t}
    });
  }else wrap(PIXI.WebGLRenderer.prototype,"render",function(fn,args){
    const start=frame.upload,t=clock();
    try{return fn.apply(this,args)}
    finally{frame.draw+=Math.max(0,clock()-t-(frame.upload-start));frame.draws++}
  });
  wrap(CanvasRenderingContext2D.prototype,"drawImage",function(fn,args){
    if(args[0]?.id!==(stage?"godot-stage":"pixiCards")&&!(stage&&args[0]?.id==="godot-batch"))return fn.apply(this,args);
    const t=clock();
    try{return fn.apply(this,args)}
    finally{frame.write+=clock()-t;frame.writes++;frame.area+=args[3]*args[4]}
  });
  for(const key of ["surface","pixels"]){
    wrap(cardGPU,key,function(fn,args){
      const [g,tex,b]=args;
      kind=key==="pixels"?"particles":args[7]>=0?"foil":tex===g.canvas?"self":
        b&&(b.deformed||b.curl>=.002)?"bend":"flat";
      const start=clock(),n=frame.draws;
      try{return fn.apply(this,args)}
      finally{
        if(kind==="flat"&&frame.draws>n){
          const id=[tex.width,tex.height,g.canvas.width,g.canvas.height,...args.slice(3,7).map(x=>+x.toFixed(2))].join("/");
          const sizes=frame.flatSizes??={};sizes[id]=(sizes[id]||0)+1;
        }
        const group=frame.kinds[kind]??={calls:0,draws:0,ms:0};
        group.ms+=clock()-start;group.calls++;group.draws+=frame.draws-n;
      }
    });
  }
  window.cardTrace=timeline;
  // 长动画帧由顶层文档发布，覆盖同源牌桌与外层规则更新。时间戳换算至牌桌时钟。
  // 只保留函数名和耗时。内嵌 URL 可含整份资源和存档，不能序列化原始条目。
  if(parent.PerformanceObserver.supportedEntryTypes.includes("long-animation-frame")){
    const origin=parent.performance.timeOrigin-performance.timeOrigin,from=performance.now();
    const slow=window.cardLongFrames=[];
    const observer=new parent.PerformanceObserver(list=>{
      for(const entry of list.getEntries()){
        if(entry.startTime+origin<from)continue;
        slow.push({start:entry.startTime+origin,duration:entry.duration,blocking:entry.blockingDuration,
          render:entry.renderStart?entry.startTime+entry.duration-entry.renderStart:0,
          style:entry.styleAndLayoutStart?entry.startTime+entry.duration-entry.styleAndLayoutStart:0,
          scripts:entry.scripts.map(s=>({scope:s.window===parent?"host":s.window===window?"table":"other",
            name:s.sourceFunctionName||s.invokerType,at:s.sourceCharPosition,ms:s.duration,layout:s.forcedStyleAndLayoutDuration}))});
      }
    });
    observer.observe({type:"long-animation-frame"});
  }
  function sample(t){
    if(begin!=null)timeline.push({...frame,at:begin,dt:t-begin});
    reset();begin=t;
    frame.state=[desk.browse.state,desk.input.state,runeMotion.machine.state,desk.motion.state].join("/");
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
};
