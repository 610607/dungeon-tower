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
  for(const gl of [WebGLRenderingContext,WebGL2RenderingContext]){
    for(const key of ["texImage2D","texSubImage2D"]){
      wrap(gl.prototype,key,function(fn,args){
        const t=clock();
        try{return fn.apply(this,args)}
        finally{frame.upload+=clock()-t;frame.uploads++}
      });
    }
  }
  wrap(PIXI.WebGLRenderer.prototype,"render",function(fn,args){
    const start=frame.upload,t=clock();
    try{return fn.apply(this,args)}
    finally{frame.draw+=Math.max(0,clock()-t-(frame.upload-start));frame.draws++}
  });
  wrap(CanvasRenderingContext2D.prototype,"drawImage",function(fn,args){
    if(args[0]?.id!=="pixiCards")return fn.apply(this,args);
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
  function sample(t){
    if(begin!=null)timeline.push({...frame,dt:t-begin});
    reset();begin=t;
    frame.state=[desk.browse.state,desk.input.state,runeMotion.machine.state,desk.motion.state].join("/");
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
};
