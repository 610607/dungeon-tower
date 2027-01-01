// 程序动画和 CSS 过渡共用 Godot 的表现拍。
// 旧目标被取消时直接退场，不回调 finish，不补发任何业务意图。
function createGodotTimeline(stage,frame){
  const active=new Map(),roots=new WeakSet();
  let queued=false,manual=false;
  // 逐帧调试时同样调用原生采样器。只能由一个时钟推进，避免在截图前兑现下一段。
  function step(now,animations=[]){
    manual=true;
    for(const a of animations)if(a.animationName||a.transitionProperty)track(a);
    const driven=new Set(active.keys());
    sample(now);
    return driven;
  }
  function resume(){manual=false;schedule()}
  function schedule(){
    if(!manual&&!queued&&active.size){queued=true;frame(tick)}
  }
  function track(animation){
    if(active.has(animation)||animation.playState!=="running")return;
    const end=animation.effect?.getComputedTiming().endTime;
    if(!end||!Number.isFinite(end)||animation.playbackRate!==1)return;
    const offset=Number(animation.currentTime)||0;
    animation.pause();
    const plan=compileTableTracks(animation.effect);
    const stat=plan?"nativeTween":"hostTween";
    stage.counts[stat]=(stage.counts[stat]||0)+1;
    active.set(animation,{end,offset,plan});
    const forget=()=>active.delete(animation);
    animation.finished.then(forget,forget);
    schedule();
  }
  function tick(now){
    queued=false;
    if(!manual)sample(now);
  }
  function sample(now){
    const input=[now],jobs=[];
    for(const [animation,item] of active){
      if(animation.playState==="finished"||animation.playState==="idle"){
        active.delete(animation);continue;
      }
      if(!animation.effect?.target?.isConnected){
        active.delete(animation);animation.cancel();continue;
      }
      item.start??=now;
      input.push(item.start,item.end,item.offset,...(item.plan?.header??[0,0,0,0,1,1]));
      jobs.push(animation);
    }
    if(!jobs.length)return;
    const values=stage.solve(0,"tween",input);
    let cursor=0;
    jobs.forEach(animation=>{
      const item=active.get(animation);
      if(!item)return;
      const elapsed=values[cursor++];
      if(item.plan){
        const progress=values[cursor++];
        if(item.last!==progress)animation.effect.updateTiming({easing:"linear("+progress+", "+progress+")"});
        item.last=progress;
      }
      if(elapsed>=item.end){
        active.delete(animation);
        animation.finish();
      }else animation.currentTime=elapsed;
    });
    schedule();
  }
  function watch(root){
    if(roots.has(root))return;
    roots.add(root);
    const collect=e=>{
      for(const a of e.target.getAnimations()){
        if(a.animationName||a.transitionProperty)track(a);
      }
    };
    root.addEventListener("animationstart",collect,true);
    root.addEventListener("transitionrun",collect,true);
  }
  watch(document);
  return {watch,track,step,resume,get size(){return active.size}};
}
