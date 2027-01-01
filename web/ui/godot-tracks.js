// 保留原始端点，浏览器可继续使用准确的字体光栅、矩阵分解与隐式底色。
// Godot 输出每段合成权重，DOM 不再自行选择曲线、时钟或播放进度。
function compileTableTracks(effect){
  const linear=[0,0,1,1];
  const curves={linear,ease:[.25,.1,.25,1],"ease-out":[0,0,.58,1],"ease-in":[.42,0,1,1],"ease-in-out":[.42,0,.58,1]};
  function curve(s){
    if(curves[s])return curves[s];
    if(!/^cubic-bezier\([0-9., \-]+\)$/.test(s))return;
    const a=s.slice(13,-1).split(",").map(Number);
    if(a.length===4&&a.every(Number.isFinite))return a;
  }
  const timing=effect.getTiming(),ease=curve(timing.easing);
  if(!ease||timing.iterations!==1||timing.direction!=="normal"||timing.endDelay||timing.iterationStart)return;
  const frames=effect.getKeyframes();
  if(frames.length<2||frames[0].computedOffset!==0||frames.at(-1).computedOffset!==1)return;
  const header=[timing.delay,1,...ease,1,frames.length];
  let prev=-1,flatten=false;
  for(const f of frames){
    const segment=curve(f.easing);
    if(!segment||f.computedOffset<=prev)return;
    prev=f.computedOffset;
    header.push(prev,...segment,prev);
    flatten||=f.easing!=="linear";
  }
  if(flatten)effect.setKeyframes(frames.map(f=>({...f,easing:"linear"})));
  return {header};
}
