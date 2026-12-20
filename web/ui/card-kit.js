// 卡片组件公共入口。页面只传目标姿态、抓点、材质和纹理。
const CardKit=(()=>{
  // 纸张、摊牌与详情共用一个时钟。同一回调每帧最多执行一次。
  const queue=new Set();
  let pending=false;
  function frame(fn){
    queue.add(fn);
    if(!pending){
      pending=true;
      requestAnimationFrame(now=>{
        pending=false;
        const jobs=[...queue];queue.clear();
        for(const run of jobs){
          try{run(now)}catch(error){reportError(error)}
        }
      });
    }
    return true;
  }
  const body=status=>new CardPhysics.Body(status||{});
  function advance(b,pos,vel,target,now,dt,{reduced=false,lift=0,u=.5,v=.5,curl=lift,held=false}={}){
    if(reduced){Object.assign(pos,target);return}
    const {x,y}=pos;
    b.resize(pos,vel,target,dt);
    b.step(now,lift,u,v,pos.x-x,pos.y-y,curl,+held);
  }
function drawPaper(g,tex,b,pad,w,h,px,py,hide,density=2){
  const el=g.canvas;
  if(el.width!==px||el.height!==py){el.width=px;el.height=py}
  g.setTransform(density,0,0,density,0,0);g.clearRect(0,0,px,py);g.imageSmoothingEnabled=false;
  if(!hide&&!b.deformed&&b.curl<.002){
    g.drawImage(tex,pad,pad,w,h);
  }else if(!hide){
    const scale=Math.min(1,w/152);
    const nodes=b.profile(w/scale).map(p=>({x:p.x*scale,y:p.y*scale}));
    g.translate(pad,pad);
    // 相邻切片共享端点。弯曲、悬停与翻转作用在整张纸上。
    const n=nodes.length-1;
    for(let i=0;i<n;i++){
      const a=nodes[i],q=nodes[i+1];
      const curl=u=>b.curl*19*scale*(u-b.u)**2;
      const dy=a.y-curl(i/n),slope=(q.y-curl((i+1)/n)-dy)/(q.x-a.x);
      g.save();g.transform(1,slope,0,1,a.x,dy);
      g.drawImage(tex,i*tex.width/n,0,tex.width/n,tex.height,0,0,q.x-a.x+.4,h);
      g.restore();
    }
  }
}

  function snap(at,rim,allowed){
    const size=rim?(allowed?26:38):at.w*1.12;
    return {x:at.x,y:at.y+(rim?size*.65+4:0),w:size,h:size,a:0};
  }
  function turn(view,dt,reduced){
    if(reduced)view.turn=+view.back;
    else for(let n=0;n<6;n++){
      view.spin+=((+view.back-view.turn)*180-21*view.spin)*dt/6;
      view.turn+=view.spin*dt/6;
    }
    return Math.cos(Math.PI*view.turn);
  }
  function mix(cache,from,to,t){
    if(t<=0)return from;
    if(t>=1)return to;
    const plane=cache.mix??=document.createElement("canvas");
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
  return Object.freeze({frame,body,hoverMotion,advance,draw:drawPaper,snap,turn,mix});
})();
