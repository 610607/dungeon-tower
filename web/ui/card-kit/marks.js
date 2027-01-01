const unlockOrder=["effect","target","when"];
const groupGap=36,markGap=9;
function rimX(group,count,slot){
  return (group-(count-1)/2)*groupGap+(slot-1)*markGap;
}
// 从框内向外切一像素的台阶，保留包边最外层暗线。
function ticks(g,page,ink,selected=-1,ready=false,pulse=null){
  if(CardPhysics.stage){
    // 原生结果由槽状态和颜色确定，缩放、旋转与透明度沿用本张牌。
    const rgb=color=>parseInt(color.slice(1),16);
    const marks=cardGeometry("rim",[rgb(ink),selected,+!!ready,pulse?.slot??-1,pulse?.step??0,
      pulse?rgb(pulse.color):0,...page.map(line=>!line.open?-2:line.rune?.glow?rgb(line.rune.glow):-1)]);
    const color=n=>"#"+n.toString(16).padStart(6,"0");
    for(let i=0;i<marks.length;i+=8){
      const blur=marks[i+6];
      if(blur){
        g.save();g.shadowColor=color(marks[i+5]);g.shadowBlur=blur;
        if(marks[i+7]>=0)g.globalAlpha=marks[i+7];
      }
      g.fillStyle=color(marks[i+4]);g.fillRect(marks[i],marks[i+1],marks[i+2],marks[i+3]);
      if(blur)g.restore();
    }
    return;
  }
  const light=mixColor(ink,"#fff6d8",.55),dark="#100e20";
  const stripe=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
  for(const [i,line] of page.entries()){
    const x=(i-1)*markGap-3,gem=line.rune?.glow;
    const color=gem||ink;
    const lit=selected===i;
    if(!line.open){
      stripe(x,-4,7,2,mixColor(ink,"#281b31",.64));
      stripe(x+1,-3,5,1,ink);
    }else if(gem){
      const shade=mixColor(gem,dark,.55),glint=mixColor(gem,"#ffffff",.58);
      g.save();
      g.shadowColor=gem;g.shadowBlur=5;
      stripe(x,-7,7,5,shade);
      stripe(x+1,-7,5,4,gem);
      g.restore();
      stripe(x+1,-8,5,1,shade);
      stripe(x+2,-8,3,1,glint);
      stripe(x,-6,1,2,gem);
      stripe(x+1,-7,2,2,glint);
      stripe(x+2,-7,1,1,"#ffffff");
      stripe(x+5,-6,1,2,shade);
      stripe(x+4,-4,1,1,shade);
      stripe(x+2,-3,3,1,glint);
    }else{
      stripe(x,-5,7,3,ink);
      stripe(x+1,-6,5,1,light);
      stripe(x,-3,7,1,light);
      stripe(x+1,-5,5,2,dark);
    }
    const wave=pulse?clamp(1-Math.abs(pulse.step-Math.abs(i-pulse.slot)*3-5)/5,0,1):0;
    if(line.open&&(ready||lit||wave)){
      g.save();
      const shine=wave?pulse.color:color;
      g.globalAlpha=lit?.9:Math.max(wave,ready?.7:0);
      g.shadowColor=shine;g.shadowBlur=lit||wave?8:4;
      stripe(x,-6,7,1,shine);
      stripe(x+2,-8,3,1,shine);
      stripe(x+1,-7,5,1,light);
      if(wave){
        stripe(x+2,-7-Math.round(4*wave),3,1,"#fff7cf");
        stripe(x,-5,7,3,mixColor(shine,"#ffffff",wave));
      }
      g.restore();
    }
    if(lit&&line.open){
      stripe(x,-7,7,5,"#fff7cf");
      stripe(x+1,-10,5,1,light);stripe(x+2,-9,3,1,light);stripe(x+3,-8,1,1,light);
    }
  }
}
// 与定稿牌桌共用折叠进度。交接期间底边和词条均不能接收输入。
function runePresentation(t){
  const icon=clamp((t-.018)/.095,0,1);
  return {phase:t<=.018?"rim":t<.94?"transfer":"leaf",rim:1-icon,icon};
}
// 折页中的全部符文使用同一个时间戳，共用一次原生求解。
function gemPositions(t,geo,view,state){
  const icons=[],params=[];
  for(const [k,page] of state.pages.entries())for(const [j,line] of page.entries()){
    const icon=line.rune;
    if(!icon||state.visual?.hidden(icon.uid))continue;
    const seal=view.stack[k].texture.seals?.[j],leaf=geo.leaves[k];
    const record={icon,k,j};
    if(CardPhysics.stage)params.push(t,k,j,geo.leaves.length,geo.base??H,geo.step,
      leaf.bend,leaf.a,leaf.y,seal?.x??43,seal?.y||0,seal?.side??34,seal?(state.flow??0):0);
    else record.at=gemFlight(t,geo,k,j,seal,state.flow);
    icons.push(record);
  }
  if(params.length){
    const out=CardPhysics.stage.solve(0,"gem",params);
    let i=0;
    for(const item of icons)item.at={x:out[i++],y:out[i++],size:out[i++],a:out[i++]};
  }
  return icons;
}
function gemFlight(t,geo,k,j,seal,flow=0){
  const leaf=geo.leaves[k],a=leaf.a;
  const f=clamp((t-.025-.045*k)/.84,0,1),u=f*f*(3-2*f);
  const x=W/2+2*rimX(k,geo.leaves.length,j),y=(geo.base??H)-9;
  const blend=seal?flow*flow*(3-2*flow):0;
  const dx=43-W/2+((seal?.x??43)-43)*blend;
  const dy=(j-1)*geo.step*(1-blend)+(seal?.y||0)*blend+leaf.bend;
  const endX=W/2+dx*Math.cos(a)-dy*Math.sin(a);
  const endY=leaf.y+dx*Math.sin(a)+dy*Math.cos(a);
  return {x:x+(endX-x)*u,y:y+(endY-y)*u-22*Math.sin(Math.PI*u),size:12+(22+((seal?.side??34)-34)*blend)*u,a:a*u};
}
function paintRim(g,c,state,width,height,geo){
  if(!c.slots)return;
  if(assets.rail&&geo){
    const {rim:alpha,phase}=geo.reveal??runePresentation(state.unfold);
    if(!alpha)return;
    g.save();g.globalAlpha*=alpha;
    for(const [i,page] of state.pages.entries()){
      g.save();g.translate(width/2+2*rimX(i,state.pages.length,1),height);g.scale(2,2);
      ticks(g,page,c.ink,phase==="rim"?state.peek-3*i:-1,phase==="rim"&&state.ready);g.restore();
    }
    g.restore();return;
  }
  const full=width===144?1:2;
  const cap=geo?.cover??height;
  for(const [i,page] of state.pages.entries()){
    const leaf=geo?.leaves[i];
    const home=rimX(i,state.pages.length,1)*full;
    const lower=leaf?leaf.y+geo.lh/2:cap;
    const t=clamp((lower-cap)/90,0,1),f=t*t*(3-2*t);
    const scale=full+(1-full)*f;
    const x=home*(1-f),a=(leaf?.a||0)*f;
    g.save();
    g.translate(Math.round(width/2+x),Math.round(Math.max(cap,lower)+x*Math.sin(a)));
    g.rotate(a);g.scale(scale,scale);
    ticks(g,page,c.ink,state.peek==null?-1:state.peek-3*i,state.ready,state.pulse?.group===i?state.pulse:null);
    g.restore();
  }
}
